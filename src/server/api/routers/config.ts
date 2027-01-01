import { and, eq } from "drizzle-orm";
import { FEATURE_KEYS, type RuntimeFeatureKey } from "~/config/features";
import {
	createTRPCRouter,
	protectedProcedure,
	resolveTenantContext,
} from "~/server/api/trpc";
import {
	getSystemConfig,
	resolveFeatureFlag,
} from "~/server/config/runtime-config";
import {
	organizations,
	subscriptionPlans,
	subscriptions,
	tenantOverrides,
} from "~/server/db/schema";

export const configRouter = createTRPCRouter({
	getClientFlags: protectedProcedure.query(async ({ ctx }) => {
		let organizationId = ctx.session.user.organizationId || "";
		try {
			const tenant = await resolveTenantContext(ctx);
			organizationId = tenant.organizationId;
		} catch {
			// User may not have completed onboarding yet
		}

		let planCode = "FREE";
		const dodoEntitlements: string[] = [];
		if (organizationId && ctx.db?.query?.subscriptions?.findFirst) {
			const sub = await ctx.db.query.subscriptions.findFirst({
				where: and(
					eq(subscriptions.organizationId, organizationId),
					eq(subscriptions.status, "ACTIVE"),
				),
			});
			let matchedPlan: typeof subscriptionPlans.$inferSelect | undefined;
			if (sub?.planId) {
				matchedPlan = await ctx.db.query.subscriptionPlans.findFirst({
					where: eq(subscriptionPlans.id, sub.planId),
				});
				if (matchedPlan?.code) planCode = matchedPlan.code;
			} else {
				const org = await ctx.db.query.organizations.findFirst({
					where: eq(organizations.id, organizationId),
				});
				if (org?.planId) {
					matchedPlan = await ctx.db.query.subscriptionPlans.findFirst({
						where: eq(subscriptionPlans.id, org.planId),
					});
					planCode = matchedPlan?.code || org.planId;
				}
			}

			if (matchedPlan) {
				const planAny = matchedPlan as Record<string, unknown>;
				const planFeatureMap = await getSystemConfig<
					Record<string, Record<string, boolean>>
				>(ctx.db, "billing.plan_feature_flags", {});
				const savedFlags = planFeatureMap[matchedPlan.id] ?? {};
				const hasFeat = (field: string, fallback = false) =>
					typeof savedFlags[field] === "boolean"
						? savedFlags[field]
						: typeof planAny[field] === "boolean"
							? (planAny[field] as boolean)
							: fallback;

				if (hasFeat("hasInventory", true))
					dodoEntitlements.push("has_inventory");
				if (hasFeat("hasSubscriptions", true))
					dodoEntitlements.push("has_subscriptions");
				if (hasFeat("hasAutomations", true))
					dodoEntitlements.push("has_automations");
				if (hasFeat("hasCustomDomains", false))
					dodoEntitlements.push("has_custom_domains");
				if (hasFeat("hasWebhooks", false))
					dodoEntitlements.push("has_webhooks");
				if (hasFeat("hasApiKeys", true)) dodoEntitlements.push("has_api_keys");
			}
		}

		const [preloadedSettings, preloadedOverride] = await Promise.all([
			ctx.db?.query?.globalSettings?.findFirst
				? ctx.db.query.globalSettings.findFirst()
				: Promise.resolve(null),
			organizationId && ctx.db?.query?.tenantOverrides?.findFirst
				? ctx.db.query.tenantOverrides.findFirst({
						where: eq(tenantOverrides.organizationId, organizationId),
					})
				: Promise.resolve(null),
		]);

		const entries = await Promise.all(
			FEATURE_KEYS.map(async (key) => {
				const resolved = await resolveFeatureFlag(ctx.db, key, {
					organizationId,
					planCode,
					dodoEntitlements,
					preloadedSettings,
					preloadedOverride,
				});
				return [key, resolved.enabled] as const;
			}),
		);
		const flags = Object.fromEntries(entries) as Partial<
			Record<RuntimeFeatureKey, boolean>
		>;

		const announcementBanner = await getSystemConfig<{
			enabled?: boolean;
			message?: string;
			variant?: "info" | "warning" | "promo";
		} | null>(ctx.db, "announcement_banner", null);

		const maintenanceMessage = await getSystemConfig<string | null>(
			ctx.db,
			"maintenance_message",
			null,
		);

		return {
			flags,
			announcementBanner:
				announcementBanner?.enabled && announcementBanner?.message
					? announcementBanner
					: null,
			maintenanceMessage,
		};
	}),
});
