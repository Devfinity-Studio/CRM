import { eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { getSystemConfig } from "~/server/config/runtime-config";
import type * as schema from "~/server/db/schema";
import { subscriptionPlans } from "~/server/db/schema";
import { getDodoClient, isDodoConfigured } from "./dodo-client";
import {
	deletePlanFromDodo,
	syncPlansWithDodo,
	syncPlanToDodo,
} from "./dodo-plan-sync";
import { isRazorpayConfigured, listRazorpayPlans } from "./razorpay-client";
import {
	type RazorpayPlanMap,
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

export type SyncSide = "superadmin" | "dodo" | "razorpay";

export interface GatewaySyncDiffRow {
	key: string;
	name: string;
	code: string;
	superadmin: {
		id: string;
		name: string;
		priceMonthly: number;
		priceYearly: number;
		isActive: boolean;
	} | null;
	dodo: {
		monthlyProductId?: string;
		yearlyProductId?: string;
		name: string;
		priceMonthly: number;
		priceYearly: number;
	} | null;
	razorpay: {
		monthlyPlanId?: string;
		yearlyPlanId?: string;
		name: string;
		priceMonthly: number;
		priceYearly: number;
	} | null;
	inSync: boolean;
}

export interface GatewaySyncPreview {
	gatewayStatus: {
		superadmin: { connected: boolean; count: number };
		dodo: { connected: boolean; count: number; error?: string };
		razorpay: { connected: boolean; count: number; error?: string };
	};
	rows: GatewaySyncDiffRow[];
}

/**
 * Builds a 3-way diff snapshot across SuperAdmin (PostgreSQL), Dodo Payments,
 * and Razorpay so the SuperAdmin can choose which source to keep and which targets to overwrite.
 */
export async function previewGatewaySyncDiff(
	db: PostgresJsDatabase<typeof schema>,
): Promise<GatewaySyncPreview> {
	const [plans, dodoMap, rzpMap] = await Promise.all([
		db.query.subscriptionPlans.findMany(),
		getSystemConfig<
			Record<string, { monthlyProductId?: string; yearlyProductId?: string }>
		>(db, "billing.dodo_product_map", {}),
		getSystemConfig<RazorpayPlanMap>(db, "billing.razorpay_plan_map", {}),
	]);

	let dodoError: string | undefined;
	const dodoById = new Map<
		string,
		{
			productId: string;
			name: string;
			price: number;
			isYearly: boolean;
			planId?: string;
			code?: string;
		}
	>();
	if (isDodoConfigured()) {
		try {
			const client = getDodoClient();
			for await (const prod of client.products.list({ archived: false })) {
				const p = prod as unknown as Record<string, any>;
				const pid = String(p.product_id ?? "");
				if (!pid) continue;
				const rawName = String(p.name ?? "");
				const cleanName = rawName
					.replace(/\s*\((Monthly|Yearly)\)\s*$/i, "")
					.trim();
				const rawPrice =
					typeof p.price === "number"
						? p.price
						: typeof p.price_detail?.price === "number"
							? p.price_detail.price
							: 0;
				const isYearly =
					p.metadata?.billingCycle === "yearly" ||
					p.price_detail?.payment_frequency_interval?.toLowerCase() ===
						"year" ||
					/\(yearly\)/i.test(rawName);
				dodoById.set(pid, {
					productId: pid,
					name: cleanName || rawName,
					price: Math.max(0, Math.round(rawPrice / 100)),
					isYearly,
					planId: p.metadata?.planId,
					code: p.metadata?.planCode,
				});
			}
		} catch (err) {
			dodoError = err instanceof Error ? err.message : "Failed to reach Dodo";
		}
	}

	let rzpError: string | undefined;
	const rzpById = new Map<
		string,
		{
			planId: string;
			name: string;
			price: number;
			isYearly: boolean;
			crmPlanId?: string;
			crmPlanCode?: string;
			isFreeTier?: boolean;
		}
	>();
	if (isRazorpayConfigured()) {
		try {
			const rzpList = await listRazorpayPlans(100);
			for (const rp of rzpList) {
				if (!rp.item?.active) continue;
				const cleanName = rp.item.name
					.replace(/\s*\((Monthly|Yearly)\)\s*$/i, "")
					.trim();
				const isFreeTier = rp.notes?.isFreeTier === "true";
				rzpById.set(rp.id, {
					planId: rp.id,
					name: cleanName || rp.item.name,
					price: isFreeTier ? 0 : Math.round((rp.item.amount || 0) / 100),
					isYearly: rp.period === "yearly",
					crmPlanId: rp.notes?.crmPlanId,
					crmPlanCode: rp.notes?.crmPlanCode,
					isFreeTier,
				});
			}
		} catch (err) {
			rzpError =
				err instanceof Error ? err.message : "Failed to reach Razorpay";
		}
	}

	const usedDodoIds = new Set<string>();
	const usedRzpIds = new Set<string>();
	const rows: GatewaySyncDiffRow[] = [];

	for (const plan of plans) {
		const dMap = dodoMap[plan.id];
		const rMap = rzpMap[plan.id];

		const dMonthly = dMap?.monthlyProductId
			? dodoById.get(dMap.monthlyProductId)
			: undefined;
		const dYearly = dMap?.yearlyProductId
			? dodoById.get(dMap.yearlyProductId)
			: undefined;
		if (dMonthly) usedDodoIds.add(dMonthly.productId);
		if (dYearly) usedDodoIds.add(dYearly.productId);

		const extraDodo = Array.from(dodoById.values()).filter(
			(d) =>
				!usedDodoIds.has(d.productId) &&
				(d.planId === plan.id ||
					d.code?.toLowerCase() === plan.code.toLowerCase() ||
					d.name.toLowerCase() === plan.name.toLowerCase()),
		);
		for (const ed of extraDodo) usedDodoIds.add(ed.productId);

		const dM = dMonthly ?? extraDodo.find((x) => !x.isYearly);
		const dY = dYearly ?? extraDodo.find((x) => x.isYearly);
		const dodoEntry =
			dM || dY
				? {
						monthlyProductId: dM?.productId,
						yearlyProductId: dY?.productId,
						name: dM?.name || dY?.name || plan.name,
						priceMonthly: dM ? dM.price : 0,
						priceYearly: dY ? dY.price : 0,
					}
				: null;

		const rMonthly = rMap?.monthlyPlanId
			? rzpById.get(rMap.monthlyPlanId)
			: undefined;
		const rYearly = rMap?.yearlyPlanId
			? rzpById.get(rMap.yearlyPlanId)
			: undefined;
		if (rMonthly) usedRzpIds.add(rMonthly.planId);
		if (rYearly) usedRzpIds.add(rYearly.planId);

		const extraRzp = Array.from(rzpById.values()).filter(
			(r) =>
				!usedRzpIds.has(r.planId) &&
				(r.crmPlanId === plan.id ||
					r.crmPlanCode?.toLowerCase() === plan.code.toLowerCase() ||
					r.name.toLowerCase() === plan.name.toLowerCase()),
		);
		for (const er of extraRzp) usedRzpIds.add(er.planId);

		const rM = rMonthly ?? extraRzp.find((x) => !x.isYearly);
		const rY = rYearly ?? extraRzp.find((x) => x.isYearly);
		const razorpayEntry =
			rM || rY
				? {
						monthlyPlanId: rM?.planId,
						yearlyPlanId: rY?.planId,
						name: rM?.name || rY?.name || plan.name,
						priceMonthly: rM ? rM.price : 0,
						priceYearly: rY ? rY.price : 0,
					}
				: null;

		const inSync = Boolean(
			dodoEntry &&
				razorpayEntry &&
				dodoEntry.name === plan.name &&
				razorpayEntry.name === plan.name &&
				dodoEntry.priceMonthly === plan.priceMonthly &&
				razorpayEntry.priceMonthly === plan.priceMonthly,
		);

		rows.push({
			key: plan.id,
			name: plan.name,
			code: plan.code,
			superadmin: {
				id: plan.id,
				name: plan.name,
				priceMonthly: plan.priceMonthly,
				priceYearly: plan.priceYearly,
				isActive: plan.isActive,
			},
			dodo: dodoEntry,
			razorpay: razorpayEntry,
			inSync,
		});
	}

	for (const d of dodoById.values()) {
		if (usedDodoIds.has(d.productId)) continue;
		rows.push({
			key: `dodo:${d.productId}`,
			name: d.name,
			code: d.code || d.name.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
			superadmin: null,
			dodo: {
				monthlyProductId: d.isYearly ? undefined : d.productId,
				yearlyProductId: d.isYearly ? d.productId : undefined,
				name: d.name,
				priceMonthly: d.isYearly ? 0 : d.price,
				priceYearly: d.isYearly ? d.price : 0,
			},
			razorpay: null,
			inSync: false,
		});
	}

	for (const r of rzpById.values()) {
		if (usedRzpIds.has(r.planId)) continue;
		rows.push({
			key: `razorpay:${r.planId}`,
			name: r.name,
			code: r.crmPlanCode || r.name.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
			superadmin: null,
			dodo: null,
			razorpay: {
				monthlyPlanId: r.isYearly ? undefined : r.planId,
				yearlyPlanId: r.isYearly ? r.planId : undefined,
				name: r.name,
				priceMonthly: r.isYearly ? 0 : r.price,
				priceYearly: r.isYearly ? r.price : 0,
			},
			inSync: false,
		});
	}

	return {
		gatewayStatus: {
			superadmin: { connected: true, count: plans.length },
			dodo: {
				connected: isDodoConfigured() && !dodoError,
				count: dodoById.size,
				...(dodoError ? { error: dodoError } : {}),
			},
			razorpay: {
				connected: isRazorpayConfigured() && !rzpError,
				count: rzpById.size,
				...(rzpError ? { error: rzpError } : {}),
			},
		},
		rows,
	};
}

/**
 * Applies selective Git-style 3-way sync decisions: for each plan row, keeps
 * the chosen source ("superadmin" | "dodo" | "razorpay") and overwrites only
 * the selected target systems.
 */
export async function applySelectiveGatewaySync(
	db: PostgresJsDatabase<typeof schema>,
	decisions: Array<{
		key: string;
		source: SyncSide | "skip";
		targets: SyncSide[];
	}>,
): Promise<{ appliedCount: number }> {
	const preview = await previewGatewaySyncDiff(db);
	const rowMap = new Map(preview.rows.map((r) => [r.key, r]));
	let appliedCount = 0;

	for (const dec of decisions) {
		if (dec.source === "skip" || dec.targets.length === 0) continue;
		const row = rowMap.get(dec.key);
		if (!row) continue;

		const sourceData =
			dec.source === "superadmin"
				? row.superadmin
				: dec.source === "dodo"
					? row.dodo
					: row.razorpay;
		if (!sourceData) continue;

		let planRecord = row.superadmin
			? await db.query.subscriptionPlans.findFirst({
					where: eq(subscriptionPlans.id, row.superadmin.id),
				})
			: undefined;

		if (
			dec.targets.includes("superadmin") ||
			(!planRecord &&
				(dec.targets.includes("dodo") || dec.targets.includes("razorpay")))
		) {
			if (planRecord) {
				const [updated] = await db
					.update(subscriptionPlans)
					.set({
						name: sourceData.name,
						priceMonthly: sourceData.priceMonthly,
						priceYearly: sourceData.priceYearly,
					})
					.where(eq(subscriptionPlans.id, planRecord.id))
					.returning();
				if (updated) planRecord = updated;
			} else {
				const [created] = await db
					.insert(subscriptionPlans)
					.values({
						name: sourceData.name,
						code: row.code,
						priceMonthly: sourceData.priceMonthly,
						priceYearly: sourceData.priceYearly,
						isActive: true,
					})
					.returning();
				if (created) planRecord = created;
			}
		}

		if (!planRecord) continue;

		const effectivePlan = {
			...planRecord,
			name: sourceData.name,
			priceMonthly: sourceData.priceMonthly,
			priceYearly: sourceData.priceYearly,
			description: planRecord.description ?? null,
		};

		if (dec.targets.includes("dodo")) {
			await syncPlanToDodo(db, effectivePlan);
		}
		if (dec.targets.includes("razorpay")) {
			await syncPlanToRazorpay(db, effectivePlan);
		}

		appliedCount++;
	}

	lastGatewaySyncAt = Date.now();
	return { appliedCount };
}
