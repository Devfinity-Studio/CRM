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
		if (organizationId && ctx.db?.query?.subscriptions?.findFirst) {
			const sub = await ctx.db.query.subscriptions.findFirst({
				where: and(
					eq(subscriptions.organizationId, organizationId),
					eq(subscriptions.status, "ACTIVE"),
				),
			});
			if (sub?.planId) {
				const plan = await ctx.db.query.subscriptionPlans.findFirst({
					where: eq(subscriptionPlans.id, sub.planId),
				});
				if (plan?.code) planCode = plan.code;
			} else {
				const org = await ctx.db.query.organizations.findFirst({
					where: eq(organizations.id, organizationId),
				});
				if (org?.planId) planCode = org.planId;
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
