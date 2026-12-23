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

		const flags: Partial<Record<RuntimeFeatureKey, boolean>> = {};
		for (const key of FEATURE_KEYS) {
			const resolved = await resolveFeatureFlag(ctx.db, key, {
				organizationId,
				planCode,
			});
			flags[key] = resolved.enabled;
		}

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
