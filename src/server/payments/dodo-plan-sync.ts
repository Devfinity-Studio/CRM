import type { Currency } from "dodopayments/resources/misc";
import { eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { PAYMENT_CONFIG_KEYS } from "~/config/payments";
import {
	getSystemConfig,
	invalidateSystemConfigCache,
} from "~/server/config/runtime-config";
import type * as schema from "~/server/db/schema";
import { subscriptionPlans, systemConfig } from "~/server/db/schema";
import { getExchangeRate } from "~/server/finance/fx-engine";
import { getDodoClient, isDodoConfigured } from "./dodo-client";

export const DODO_PRODUCT_MAP_KEY = "billing.dodo_product_map";

export type DodoProductMap = Record<
	string,
	{
		monthlyProductId?: string;
		yearlyProductId?: string;
	}
>;

const AUTO_SYNC_TTL_MS = 30_000;
let lastAutoSyncAt = 0;
let inFlightAutoSync: Promise<void> | null = null;

async function loadDodoProductMap(
	db: PostgresJsDatabase<typeof schema>,
): Promise<DodoProductMap> {
	const row = await db.query.systemConfig.findFirst({
		where: eq(systemConfig.key, DODO_PRODUCT_MAP_KEY),
	});
	if (row?.value && typeof row.value === "object") {
		return row.value as DodoProductMap;
	}
	return {};
}

async function saveDodoProductMap(
	db: PostgresJsDatabase<typeof schema>,
	map: DodoProductMap,
): Promise<void> {
	const existing = await db.query.systemConfig.findFirst({
		where: eq(systemConfig.key, DODO_PRODUCT_MAP_KEY),
	});
	if (existing) {
		await db
			.update(systemConfig)
			.set({ value: map, updatedAt: new Date() })
			.where(eq(systemConfig.key, DODO_PRODUCT_MAP_KEY));
	} else {
		await db.insert(systemConfig).values({
			key: DODO_PRODUCT_MAP_KEY,
			value: map,
			valueType: "json",
			category: "billing",
			description:
				"Mapping of DevCRM subscription plans to Dodo Payments product IDs",
		});
	}
	await invalidateSystemConfigCache([DODO_PRODUCT_MAP_KEY]);
}

const PLAN_FEATURE_ENTITLEMENTS = [
	{
		planField: "hasDeals",
		featureId: "has_deals",
		name: "Deals & Sales Pipeline",
	},
	{
		planField: "hasTasks",
		featureId: "has_tasks",
		name: "Tasks & Follow-ups",
	},
	{
		planField: "hasInventory",
		featureId: "has_inventory",
		name: "Inventory & Stock Ledger",
	},
	{
		planField: "hasSubscriptions",
		featureId: "has_subscriptions",
		name: "Recurring Subscriptions",
	},
	{
		planField: "hasAutomations",
		featureId: "has_automations",
		name: "Workflow Automations",
	},
	{
		planField: "hasCustomDomains",
		featureId: "has_custom_domains",
		name: "Custom Tenant Domains & Brand Mark",
	},
	{
		planField: "hasDataExport",
		featureId: "has_data_export",
		name: "Data Export & Portability",
	},
	{
		planField: "hasWebhooks",
		featureId: "has_webhooks",
		name: "Outbound Webhooks (Svix)",
	},
	{
		planField: "hasApiKeys",
		featureId: "has_api_keys",
		name: "Developer API Keys",
	},
	{
		planField: "hasQuotes",
		featureId: "has_quotes",
		name: "Quotations & E-Sign",
	},
] as const;

type PlanFeatureField = (typeof PLAN_FEATURE_ENTITLEMENTS)[number]["planField"];

/**
 * Ensures Dodo Payments feature_flag entitlements exist for DevCRM plan features
 * and returns lookup maps between feature_id and Dodo entitlement_id.
 */
async function ensureDodoFeatureEntitlements(
	client: ReturnType<typeof getDodoClient>,
): Promise<{
	byFeatureId: Record<string, string>;
	byEntitlementId: Record<string, string>;
}> {
	const byFeatureId: Record<string, string> = {};
	const byEntitlementId: Record<string, string> = {};

	try {
		for await (const ent of client.entitlements.list()) {
			if (
				ent.integration_type === "feature_flag" &&
				"feature_id" in ent.integration_config
			) {
				const fid = ent.integration_config.feature_id;
				byFeatureId[fid] = ent.id;
				byEntitlementId[ent.id] = fid;
			}
		}

		for (const def of PLAN_FEATURE_ENTITLEMENTS) {
			if (!byFeatureId[def.featureId]) {
				const created = await client.entitlements.create({
					name: def.name,
					integration_type: "feature_flag",
					integration_config: {
						feature_id: def.featureId,
						feature_type: "boolean",
					},
				});
				byFeatureId[def.featureId] = created.id;
				byEntitlementId[created.id] = def.featureId;
			}
		}
	} catch (err) {
		console.warn(
			"[DodoPlanSync] Could not sync feature_flag entitlements (continuing with plan metadata):",
			err,
		);
	}

	return { byFeatureId, byEntitlementId };
}

/**
 * Pushes a DevCRM subscription plan to Dodo Payments (creating, updating,
 * or archiving monthly & yearly recurring products) and persists the mapping.
 */
export async function syncPlanToDodo(
	db: PostgresJsDatabase<typeof schema>,
	plan: {
		id: string;
		name: string;
		code: string;
		description: string | null;
		priceMonthly: number;
		priceYearly: number;
		isActive?: boolean;
		hasDeals?: boolean;
		hasTasks?: boolean;
		hasInventory?: boolean;
		hasSubscriptions?: boolean;
		hasAutomations?: boolean;
		hasCustomDomains?: boolean;
		hasDataExport?: boolean;
		hasWebhooks?: boolean;
		hasApiKeys?: boolean;
		hasQuotes?: boolean;
	},
): Promise<{
	synced: boolean;
	monthlyProductId?: string;
	yearlyProductId?: string;
	error?: string;
}> {
	if (!isDodoConfigured()) {
		return { synced: false, error: "DODO_PAYMENTS_API_KEY is not configured." };
	}

	try {
		const client = getDodoClient();
		const map = await loadDodoProductMap(db);
		const entry = { ...(map[plan.id] ?? {}) };

		if (plan.isActive === false) {
			if (entry.monthlyProductId) {
				await client.products.archive(entry.monthlyProductId).catch(() => null);
			}
			if (entry.yearlyProductId) {
				await client.products.archive(entry.yearlyProductId).catch(() => null);
			}
			return {
				synced: true,
				monthlyProductId: entry.monthlyProductId,
				yearlyProductId: entry.yearlyProductId,
			};
		}

		const platformCurrency = (
			await getSystemConfig<string>(
				db,
				PAYMENT_CONFIG_KEYS.DEFAULT_PLATFORM_CURRENCY,
				"INR",
			)
		).toUpperCase() as Currency;

		const { byFeatureId } = await ensureDodoFeatureEntitlements(client);
		const attachedEntitlements = PLAN_FEATURE_ENTITLEMENTS.filter(
			(def) => plan[def.planField] === true && byFeatureId[def.featureId],
		).map((def) => ({ entitlement_id: byFeatureId[def.featureId]! }));

		if (plan.priceMonthly > 0) {
			const monthlyPayload = {
				name: `${plan.name} (Monthly)`,
				description: plan.description ?? `${plan.name} monthly subscription`,
				tax_category: "saas" as const,
				...(attachedEntitlements.length > 0
					? { entitlements: attachedEntitlements }
					: {}),
				price: {
					type: "recurring_price" as const,
					currency: platformCurrency,
					price: Math.round(plan.priceMonthly * 100),
					payment_frequency_count: 1,
					payment_frequency_interval: "Month" as const,
					subscription_period_count: 1,
					subscription_period_interval: "Month" as const,
					purchasing_power_parity: false,
				},
				metadata: {
					planId: plan.id,
					planCode: plan.code,
					billingCycle: "monthly",
				},
			};

			if (entry.monthlyProductId) {
				await client.products
					.unarchive(entry.monthlyProductId)
					.catch(() => null);
				await client.products.update(entry.monthlyProductId, monthlyPayload);
			} else {
				const created = await client.products.create(monthlyPayload);
				entry.monthlyProductId = created.product_id;
			}
		}

		if (plan.priceYearly > 0) {
			const yearlyPayload = {
				name: `${plan.name} (Yearly)`,
				description: plan.description ?? `${plan.name} annual subscription`,
				tax_category: "saas" as const,
				...(attachedEntitlements.length > 0
					? { entitlements: attachedEntitlements }
					: {}),
				price: {
					type: "recurring_price" as const,
					currency: platformCurrency,
					price: Math.round(plan.priceYearly * 100),
					payment_frequency_count: 1,
					payment_frequency_interval: "Year" as const,
					subscription_period_count: 1,
					subscription_period_interval: "Year" as const,
					purchasing_power_parity: false,
				},
				metadata: {
					planId: plan.id,
					planCode: plan.code,
					billingCycle: "yearly",
				},
			};

			if (entry.yearlyProductId) {
				await client.products
					.unarchive(entry.yearlyProductId)
					.catch(() => null);
				await client.products.update(entry.yearlyProductId, yearlyPayload);
			} else {
				const created = await client.products.create(yearlyPayload);
				entry.yearlyProductId = created.product_id;
			}
		}

		map[plan.id] = entry;
		await saveDodoProductMap(db, map);

		return {
			synced: true,
			monthlyProductId: entry.monthlyProductId,
			yearlyProductId: entry.yearlyProductId,
		};
	} catch (err) {
		console.error("[DodoPlanSync] Failed to push plan to Dodo:", err);
		return {
			synced: false,
			error: err instanceof Error ? err.message : "Dodo sync failed",
		};
	}
}

/**
 * Archives mapped Dodo products when a plan is deleted in SuperAdmin
 * and removes the mapping entry.
 */
export async function deletePlanFromDodo(
	db: PostgresJsDatabase<typeof schema>,
	planId: string,
): Promise<void> {
	const map = await loadDodoProductMap(db);
	const entry = map[planId];
	if (!entry) return;

	if (isDodoConfigured()) {
		const client = getDodoClient();
		if (entry.monthlyProductId) {
			await client.products.archive(entry.monthlyProductId).catch(() => null);
		}
		if (entry.yearlyProductId) {
			await client.products.archive(entry.yearlyProductId).catch(() => null);
		}
	}

	delete map[planId];
	await saveDodoProductMap(db, map);
}

/**
 * Two-way sync between Dodo Payments products and DevCRM subscriptionPlans:
 * 1. Imports/updates active products from Dodo into subscriptionPlans.
 * 2. Hides local plans whose mapped Dodo products were archived in Dodo.
 * 3. Pushes any active local paid plans missing Dodo product IDs up to Dodo.
 */
export async function syncPlansWithDodo(
	db: PostgresJsDatabase<typeof schema>,
): Promise<{
	importedCount: number;
	pushedCount: number;
	totalDodoProducts: number;
}> {
	if (!isDodoConfigured()) {
		throw new Error("DODO_PAYMENTS_API_KEY is not configured.");
	}

	const client = getDodoClient();
	const map = await loadDodoProductMap(db);
	const existingPlans = await db.query.subscriptionPlans.findMany();
	const { byEntitlementId } = await ensureDodoFeatureEntitlements(client);
	const planFeatureMap = await getSystemConfig<
		Record<string, Record<string, boolean>>
	>(db, "billing.plan_feature_flags", {});
	let planFeatureMapDirty = false;
	const platformCurrency = (
		await getSystemConfig<string>(
			db,
			PAYMENT_CONFIG_KEYS.DEFAULT_PLATFORM_CURRENCY,
			"INR",
		)
	).toUpperCase();

	let importedCount = 0;
	let pushedCount = 0;
	let totalDodoProducts = 0;

	const activeProductIds = new Set<string>();
	const archivedProductIds = new Set<string>();

	// 1. Pull active products from Dodo Payments
	for await (const prod of client.products.list({ archived: false })) {
		totalDodoProducts++;
		const prodAny = prod as unknown as Record<string, unknown>;
		const productId = String(prodAny.product_id ?? "");
		if (!productId) continue;
		activeProductIds.add(productId);

		const meta = (prodAny.metadata as Record<string, string> | undefined) ?? {};
		const rawName = String(prodAny.name ?? "Dodo Plan");
		const cleanName = rawName
			.replace(/\s*\((Monthly|Yearly)\)\s*$/i, "")
			.trim();
		const code = (
			meta.planCode || cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-")
		).slice(0, 90);

		const priceDetail = prodAny.price_detail as
			| {
					price?: number;
					currency?: string;
					type?: string;
					payment_frequency_interval?: string;
			  }
			| undefined
			| null;
		const rawPriceSubunits =
			typeof prodAny.price === "number"
				? prodAny.price
				: typeof priceDetail?.price === "number"
					? priceDetail.price
					: null;
		const prodCurrency = String(
			prodAny.currency ?? priceDetail?.currency ?? platformCurrency,
		).toUpperCase();
		let unitPrice =
			rawPriceSubunits !== null
				? Math.max(0, Math.round(rawPriceSubunits / 100))
				: 0;
		if (unitPrice > 0 && prodCurrency !== platformCurrency) {
			try {
				const fx = await getExchangeRate(
					db as never,
					prodCurrency,
					platformCurrency,
				);
				if (fx.rate > 0) {
					unitPrice = Math.round(unitPrice * fx.rate);
				}
			} catch {
				// Keep raw unitPrice if FX rate is unavailable
			}
		}

		const isYearly =
			meta.billingCycle === "yearly" ||
			priceDetail?.payment_frequency_interval?.toLowerCase() === "year" ||
			/\(yearly\)/i.test(rawName);
		const description = prodAny.description
			? String(prodAny.description)
			: null;

		// Extract Dodo feature_flag entitlements attached to this product
		const rawEntitlements = Array.isArray(prodAny.entitlements)
			? (prodAny.entitlements as Array<{
					id?: string;
					entitlement_id?: string;
					integration_type?: string;
					feature_id?: string;
				}>)
			: [];
		const productFeatureIds = new Set<string>();
		for (const ent of rawEntitlements) {
			const eid = ent.id ?? ent.entitlement_id;
			const fid = ent.feature_id ?? (eid ? byEntitlementId[eid] : undefined);
			if (fid) productFeatureIds.add(fid);
		}
		const hasSyncedEntitlements = productFeatureIds.size > 0;
		const entitlementUpdates: Partial<Record<PlanFeatureField, boolean>> =
			hasSyncedEntitlements
				? {
						hasDeals: productFeatureIds.has("has_deals"),
						hasTasks: productFeatureIds.has("has_tasks"),
						hasInventory: productFeatureIds.has("has_inventory"),
						hasSubscriptions: productFeatureIds.has("has_subscriptions"),
						hasAutomations: productFeatureIds.has("has_automations"),
						hasCustomDomains: productFeatureIds.has("has_custom_domains"),
						hasDataExport: productFeatureIds.has("has_data_export"),
						hasWebhooks: productFeatureIds.has("has_webhooks"),
						hasApiKeys: productFeatureIds.has("has_api_keys"),
						hasQuotes: productFeatureIds.has("has_quotes"),
					}
				: {};

		let matchedPlan = existingPlans.find(
			(p) =>
				p.id === meta.planId ||
				map[p.id]?.monthlyProductId === productId ||
				map[p.id]?.yearlyProductId === productId ||
				p.code === code,
		);

		if (!matchedPlan) {
			const [created] = await db
				.insert(subscriptionPlans)
				.values({
					name: cleanName || rawName,
					code,
					description,
					priceMonthly: isYearly ? Math.round(unitPrice / 10) : unitPrice,
					priceYearly: isYearly ? unitPrice : unitPrice * 10,
					isActive: true,
				})
				.returning();
			if (created) {
				matchedPlan = created;
				existingPlans.push(created);
				importedCount++;
				if (hasSyncedEntitlements) {
					planFeatureMap[created.id] = {
						...(entitlementUpdates as Record<string, boolean>),
					};
					planFeatureMapDirty = true;
				}
			}
		} else {
			// Propagate edits & feature entitlements from Dodo back to DevCRM
			const nextName = cleanName || rawName;
			const nextPriceMonthly =
				!isYearly && rawPriceSubunits !== null
					? unitPrice
					: matchedPlan.priceMonthly;
			const nextPriceYearly =
				isYearly && rawPriceSubunits !== null
					? unitPrice
					: matchedPlan.priceYearly;
			const currentSavedFlags = planFeatureMap[matchedPlan.id] ?? {};
			const entitlementsChanged =
				hasSyncedEntitlements &&
				PLAN_FEATURE_ENTITLEMENTS.some(
					(def) =>
						currentSavedFlags[def.planField] !==
						entitlementUpdates[def.planField],
				);
			const needsUpdate =
				matchedPlan.name !== nextName ||
				(description !== null && matchedPlan.description !== description) ||
				matchedPlan.priceMonthly !== nextPriceMonthly ||
				matchedPlan.priceYearly !== nextPriceYearly ||
				!matchedPlan.isActive;

			if (entitlementsChanged) {
				planFeatureMap[matchedPlan.id] = {
					...currentSavedFlags,
					...(entitlementUpdates as Record<string, boolean>),
				};
				planFeatureMapDirty = true;
			}

			if (needsUpdate) {
				const [updated] = await db
					.update(subscriptionPlans)
					.set({
						name: nextName,
						description: description ?? matchedPlan.description,
						priceMonthly: nextPriceMonthly,
						priceYearly: nextPriceYearly,
						isActive: true,
					})
					.where(eq(subscriptionPlans.id, matchedPlan.id))
					.returning();
				if (updated) {
					const idx = existingPlans.findIndex((p) => p.id === updated.id);
					if (idx >= 0) existingPlans[idx] = updated;
					matchedPlan = updated;
				}
			}
		}

		if (matchedPlan) {
			const entry = { ...(map[matchedPlan.id] ?? {}) };
			if (isYearly) {
				entry.yearlyProductId = productId;
			} else {
				entry.monthlyProductId = productId;
			}
			map[matchedPlan.id] = entry;
		}
	}

	// 2. Check archived Dodo products so archiving in Dodo hides the local plan
	for await (const prod of client.products.list({ archived: true })) {
		const prodAny = prod as unknown as Record<string, unknown>;
		const productId = String(prodAny.product_id ?? "");
		if (productId) archivedProductIds.add(productId);
	}

	for (const plan of existingPlans) {
		const entry = map[plan.id];
		if (!entry) continue;
		const mappedIds = [entry.monthlyProductId, entry.yearlyProductId].filter(
			Boolean,
		) as string[];
		if (mappedIds.length === 0) continue;

		const hasActiveInDodo = mappedIds.some((id) => activeProductIds.has(id));
		const allArchivedOrMissing = mappedIds.every(
			(id) => archivedProductIds.has(id) || !activeProductIds.has(id),
		);
		if (!hasActiveInDodo && allArchivedOrMissing && plan.isActive) {
			await db
				.update(subscriptionPlans)
				.set({ isActive: false })
				.where(eq(subscriptionPlans.id, plan.id));
			plan.isActive = false;
		}
	}

	await saveDodoProductMap(db, map);

	if (planFeatureMapDirty) {
		const existingCfg = await db.query.systemConfig.findFirst({
			where: eq(systemConfig.key, "billing.plan_feature_flags"),
		});
		if (existingCfg) {
			await db
				.update(systemConfig)
				.set({ value: planFeatureMap, updatedAt: new Date() })
				.where(eq(systemConfig.key, "billing.plan_feature_flags"));
		} else {
			await db.insert(systemConfig).values({
				key: "billing.plan_feature_flags",
				value: planFeatureMap,
				valueType: "json",
				category: "billing",
				description: "Per-plan feature flags synced with Dodo entitlements",
			});
		}
		await invalidateSystemConfigCache(["billing.plan_feature_flags"]);
	}

	// 3. Push any active local paid plans missing a Dodo product ID
	for (const plan of existingPlans) {
		if (!plan.isActive) continue;
		if (plan.priceMonthly <= 0 && plan.priceYearly <= 0) continue;
		const entry = map[plan.id];
		const needsMonthly = plan.priceMonthly > 0 && !entry?.monthlyProductId;
		const needsYearly = plan.priceYearly > 0 && !entry?.yearlyProductId;
		if (needsMonthly || needsYearly) {
			const res = await syncPlanToDodo(db, plan);
			if (res.synced) pushedCount++;
		}
	}

	lastAutoSyncAt = Date.now();
	return { importedCount, pushedCount, totalDodoProducts };
}

/**
 * Automatically runs two-way Dodo sync if stale (30s TTL) and Dodo is configured.
 * Safe to call on read paths; deduplicates concurrent callers and swallows errors.
 */
export async function autoSyncPlansFromDodo(
	db: PostgresJsDatabase<typeof schema>,
	options?: { force?: boolean },
): Promise<void> {
	if (process.env.NODE_ENV === "test" || !isDodoConfigured()) {
		return;
	}
	const now = Date.now();
	if (!options?.force && now - lastAutoSyncAt < AUTO_SYNC_TTL_MS) {
		return;
	}
	if (inFlightAutoSync) {
		await inFlightAutoSync;
		return;
	}
	inFlightAutoSync = (async () => {
		try {
			await syncPlansWithDodo(db);
		} catch (err) {
			console.warn("[DodoAutoSync] Background sync skipped:", err);
		} finally {
			inFlightAutoSync = null;
		}
	})();
	await inFlightAutoSync;
}
