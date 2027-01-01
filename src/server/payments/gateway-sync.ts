import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type * as schema from "~/server/db/schema";
import { subscriptionPlans } from "~/server/db/schema";
import { isDodoConfigured } from "./dodo-client";
import {
	deletePlanFromDodo,
	syncPlansWithDodo,
	syncPlanToDodo,
} from "./dodo-plan-sync";
import { isRazorpayConfigured } from "./razorpay-client";
import {
	removePlanFromRazorpayMapping,
	syncPlansWithRazorpay,
	syncPlanToRazorpay,
} from "./razorpay-plan-sync";

const AUTO_SYNC_TTL_MS = 30_000;
let lastGatewaySyncAt = 0;
let inFlightGatewaySync: Promise<void> | null = null;

/**
 * Pushes a plan change from SuperAdmin to BOTH Dodo Payments and Razorpay.
 */
export async function syncPlanToAllGateways(
	db: PostgresJsDatabase<typeof schema>,
	plan: {
		id: string;
		name: string;
		code: string;
		description?: string | null;
		priceMonthly: number;
		priceYearly: number;
		isActive?: boolean;
		[key: string]: unknown;
	},
) {
	const normalizedPlan = {
		...plan,
		description: plan.description ?? null,
	};
	const [dodoResult, razorpayResult] = await Promise.allSettled([
		syncPlanToDodo(db, normalizedPlan),
		syncPlanToRazorpay(db, normalizedPlan),
	]);
	return {
		dodo: dodoResult.status === "fulfilled" ? dodoResult.value : null,
		razorpay:
			razorpayResult.status === "fulfilled" ? razorpayResult.value : null,
	};
}

/**
 * Removes/archives a deleted plan from BOTH Dodo Payments and Razorpay mappings.
 */
export async function deletePlanFromAllGateways(
	db: PostgresJsDatabase<typeof schema>,
	planId: string,
) {
	await Promise.allSettled([
		deletePlanFromDodo(db, planId),
		removePlanFromRazorpayMapping(db, planId),
	]);
}

/**
 * Bidirectional sync across Software <-> Dodo Payments <-> Razorpay:
 * 1. Pulls updates from Dodo into PostgreSQL, then pushes any new/updated plans to Razorpay.
 * 2. Pulls updates from Razorpay into PostgreSQL, then pushes any new/updated plans to Dodo.
 * 3. Pushes any active local plans missing in either gateway to both gateways.
 */
export async function syncAllGatewaysBidirectional(
	db: PostgresJsDatabase<typeof schema>,
) {
	const dodoRes = isDodoConfigured()
		? await syncPlansWithDodo(db).catch((err) => {
				console.warn("[GatewaySync] Dodo sync warning:", err);
				return { importedCount: 0, pushedCount: 0, totalDodoProducts: 0 };
			})
		: { importedCount: 0, pushedCount: 0, totalDodoProducts: 0 };

	const razorpayRes = isRazorpayConfigured()
		? await syncPlansWithRazorpay(db).catch((err) => {
				console.warn("[GatewaySync] Razorpay sync warning:", err);
				return { importedPlans: [], pushedCount: 0, totalRazorpayPlans: 0 };
			})
		: { importedPlans: [], pushedCount: 0, totalRazorpayPlans: 0 };

	// Cross-propagate any plans imported from Razorpay to Dodo
	for (const imported of razorpayRes.importedPlans) {
		await syncPlanToDodo(db, imported).catch(() => null);
	}

	// Ensure all active paid plans in PostgreSQL exist in both gateways
	const allPlans = await db.query.subscriptionPlans.findMany();
	for (const plan of allPlans) {
		if (!plan.isActive) continue;
		if (plan.priceMonthly <= 0 && plan.priceYearly <= 0) continue;
		await syncPlanToAllGateways(db, plan);
	}

	lastGatewaySyncAt = Date.now();

	return {
		importedCount: dodoRes.importedCount + razorpayRes.importedPlans.length,
		pushedCount: dodoRes.pushedCount + razorpayRes.pushedCount,
		totalDodoProducts: dodoRes.totalDodoProducts,
		totalRazorpayPlans: razorpayRes.totalRazorpayPlans,
	};
}

/**
 * Throttled background sync across all configured gateways (30s TTL).
 * Safe no-op in tests or when no gateways are configured.
 */
export async function autoSyncPlansAcrossGateways(
	db: PostgresJsDatabase<typeof schema>,
	options?: { force?: boolean },
): Promise<void> {
	if (
		process.env.NODE_ENV === "test" ||
		(!isDodoConfigured() && !isRazorpayConfigured())
	) {
		return;
	}
	const now = Date.now();
	if (!options?.force && now - lastGatewaySyncAt < AUTO_SYNC_TTL_MS) {
		return;
	}
	if (inFlightGatewaySync) {
		await inFlightGatewaySync;
		return;
	}
	inFlightGatewaySync = (async () => {
		try {
			await syncAllGatewaysBidirectional(db);
		} catch (err) {
			console.warn("[GatewayAutoSync] Background sync skipped:", err);
		} finally {
			inFlightGatewaySync = null;
		}
	})();
	await inFlightGatewaySync;
}
