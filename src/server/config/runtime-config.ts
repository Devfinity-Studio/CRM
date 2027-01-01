import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { CANONICAL_FEATURES, type RuntimeFeatureKey } from "~/config/features";
import { evaluateFeatureFlagWithDetails } from "~/lib/flags/configcat";
import { getRedisClient } from "~/lib/redis";
import {
	type globalSettings,
	systemConfig,
	tenantOverrides,
} from "~/server/db/schema";

const SYSTEM_CONFIG_TTL_SECONDS = 60;
const devConfigCache = new Map<string, { value: unknown; expiresAt: number }>();

/**
 * Deterministic 0–99 rollout bucket derived from SHA-256(key:organizationId).
 */
export function computeRolloutBucket(
	key: string,
	organizationId: string,
): number {
	const digest = crypto
		.createHash("sha256")
		.update(`${key}:${organizationId}`)
		.digest();
	const num = digest.readUInt32BE(0);
	return num % 100;
}

export interface FeatureResolutionContext {
	organizationId: string;
	planCode?: string | null;
	planEntitlements?: Partial<Record<RuntimeFeatureKey, boolean>> | null;
	dodoEntitlements?: string[] | null;
	preloadedSettings?: typeof globalSettings.$inferSelect | null;
	preloadedOverride?: typeof tenantOverrides.$inferSelect | null;
}

export interface FeatureResolutionResult {
	enabled: boolean;
	layer:
		| "GLOBAL_KILL_SWITCH"
		| "TENANT_OVERRIDE"
		| "PLAN_ENTITLEMENT"
		| "PERCENTAGE_ROLLOUT"
		| "CONFIGCAT"
		| "STATIC_DEFAULT";
}

/**
 * 5-layer feature flag resolution:
 * 1. Global kill switch (globalSettings.featureFlags[key] === false)
 * 2. Per-tenant override (tenantOverrides.featureOverrides[key])
 * 3. Subscription plan entitlement (planEntitlements[key] or targetPlans)
 * 4. Deterministic percentage rollout / plan targeting (rolloutConfig[key])
 * 5. Static default in src/config/features.ts
 */
export async function resolveFeatureFlag(
	db: any,
	key: RuntimeFeatureKey,
	ctx: FeatureResolutionContext,
): Promise<FeatureResolutionResult> {
	const canonical = CANONICAL_FEATURES[key];
	const planCode = (ctx.planCode || "FREE").toUpperCase();

	// Load global settings (use preloaded when provided to avoid N+1 DB queries)
	const settings =
		ctx.preloadedSettings !== undefined
			? ctx.preloadedSettings
			: db?.query?.globalSettings?.findFirst
				? await db.query.globalSettings.findFirst()
				: null;

	let globalFlags: Record<string, boolean> = {};
	if (settings?.featureFlags) {
		try {
			globalFlags = JSON.parse(settings.featureFlags);
		} catch {
			globalFlags = {};
		}
	}

	// Layer 1: Global kill switch
	if (globalFlags[key] === false) {
		return { enabled: false, layer: "GLOBAL_KILL_SWITCH" };
	}

	// Layer 2: Per-tenant override
	if (ctx.organizationId) {
		const overrideRow =
			ctx.preloadedOverride !== undefined
				? ctx.preloadedOverride
				: db?.query?.tenantOverrides?.findFirst
					? await db.query.tenantOverrides.findFirst({
							where: eq(tenantOverrides.organizationId, ctx.organizationId),
						})
					: null;
		if (overrideRow?.featureOverrides) {
			try {
				const overrides = JSON.parse(overrideRow.featureOverrides) as Record<
					string,
					boolean
				>;
				if (typeof overrides[key] === "boolean") {
					return { enabled: overrides[key], layer: "TENANT_OVERRIDE" };
				}
			} catch {
				// Ignore malformed override JSON
			}
		}
	}

	// Layer 3: Subscription plan entitlement (explicit plan entitlement boolean)
	if (ctx.planEntitlements && typeof ctx.planEntitlements[key] === "boolean") {
		if (!ctx.planEntitlements[key]) {
			return { enabled: false, layer: "PLAN_ENTITLEMENT" };
		}
	}

	// Layer 4: Deterministic percentage rollout / plan targeting
	const rolloutCfg = (
		settings?.rolloutConfig as Record<
			string,
			{ rolloutPercentage?: number; targetPlans?: string[] }
		> | null
	)?.[key];

	if (rolloutCfg) {
		const targetPlans = (rolloutCfg.targetPlans ?? canonical.targetPlans).map(
			(p) => p.toUpperCase(),
		);
		if (
			targetPlans.length > 0 &&
			!targetPlans.includes(planCode) &&
			ctx.planEntitlements?.[key] !== true
		) {
			return { enabled: false, layer: "PLAN_ENTITLEMENT" };
		}
		if (typeof rolloutCfg.rolloutPercentage === "number") {
			const bucket = computeRolloutBucket(key, ctx.organizationId);
			const isInRollout = bucket < rolloutCfg.rolloutPercentage;
			return { enabled: isInRollout, layer: "PERCENTAGE_ROLLOUT" };
		}
	}

	// Plan targeting fallback from canonical feature definition
	const canonicalPlans = canonical.targetPlans.map((p) => p.toUpperCase());
	if (
		canonicalPlans.length > 0 &&
		!canonicalPlans.includes(planCode) &&
		ctx.planEntitlements?.[key] !== true
	) {
		return { enabled: false, layer: "PLAN_ENTITLEMENT" };
	}

	// Layer 5: ConfigCat remote flag (feature_<key>_enabled) falling back to Static Default
	const ccEval = await evaluateFeatureFlagWithDetails(
		`feature_${key}_enabled`,
		canonical.defaultEnabled,
		ctx.organizationId
			? {
					organizationId: ctx.organizationId,
					planCode,
					dodoEntitlements: ctx.dodoEntitlements ?? undefined,
				}
			: undefined,
	);
	if (ccEval.source === "CONFIGCAT") {
		return { enabled: ccEval.value, layer: "CONFIGCAT" };
	}

	return { enabled: canonical.defaultEnabled, layer: "STATIC_DEFAULT" };
}

/**
 * Reads a dynamic system_config key backed by Upstash Redis (60s TTL)
 * with in-memory fallback in non-production environments.
 */
export async function getSystemConfig<T = unknown>(
	db: any,
	key: string,
	fallback: T,
): Promise<T> {
	const cacheKey = `devcrm:sys_config:${key}`;
	const redis = getRedisClient();

	if (redis) {
		try {
			const cached = await redis.get<T>(cacheKey);
			if (cached !== null && cached !== undefined) {
				return cached;
			}
		} catch (err) {
			console.warn("[RuntimeConfig] Redis read error:", err);
		}
	} else if (process.env.NODE_ENV !== "production") {
		const entry = devConfigCache.get(cacheKey);
		if (entry && entry.expiresAt > Date.now()) {
			return entry.value as T;
		}
	}

	let resolved: T = fallback;
	if (db?.query?.systemConfig?.findFirst) {
		const row = await db.query.systemConfig.findFirst({
			where: eq(systemConfig.key, key),
		});
		if (row && row.value !== undefined && row.value !== null) {
			resolved = row.value as T;
		}
	}

	if (redis) {
		try {
			await redis.set(cacheKey, resolved, { ex: SYSTEM_CONFIG_TTL_SECONDS });
		} catch {
			// Non-fatal
		}
	} else if (process.env.NODE_ENV !== "production") {
		devConfigCache.set(cacheKey, {
			value: resolved,
			expiresAt: Date.now() + SYSTEM_CONFIG_TTL_SECONDS * 1000,
		});
	}

	return resolved;
}

export async function invalidateSystemConfigCache(
	keys?: string[],
): Promise<void> {
	const redis = getRedisClient();
	const targetKeys = keys?.map((k) => `devcrm:sys_config:${k}`) ?? [];

	if (redis && targetKeys.length > 0) {
		try {
			await Promise.all(targetKeys.map((k) => redis.del(k)));
		} catch (err) {
			console.warn("[RuntimeConfig] Redis invalidation error:", err);
		}
	}

	if (targetKeys.length === 0) {
		devConfigCache.clear();
	} else {
		for (const k of targetKeys) {
			devConfigCache.delete(k);
		}
	}
}
