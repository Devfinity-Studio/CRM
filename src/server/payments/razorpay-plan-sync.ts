import { eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { PAYMENT_CONFIG_KEYS } from "~/config/payments";
import {
	getSystemConfig,
	invalidateSystemConfigCache,
} from "~/server/config/runtime-config";
import type * as schema from "~/server/db/schema";
import { subscriptionPlans, systemConfig } from "~/server/db/schema";
import {
	createRazorpayPlan,
	isRazorpayConfigured,
	listRazorpayPlans,
} from "./razorpay-client";

export type RazorpayPlanMap = Record<
	string,
	{
		planName?: string;
		monthlyPlanId?: string;
		yearlyPlanId?: string;
		monthlyAmountSubunits?: number;
		yearlyAmountSubunits?: number;
	}
>;

const RAZORPAY_PLAN_MAP_KEY = "billing.razorpay_plan_map";

async function saveRazorpayPlanMap(
	db: PostgresJsDatabase<typeof schema>,
	map: RazorpayPlanMap,
) {
	const existing = await db.query.systemConfig.findFirst({
		where: eq(systemConfig.key, RAZORPAY_PLAN_MAP_KEY),
	});
	if (existing) {
		await db
			.update(systemConfig)
			.set({ value: map })
			.where(eq(systemConfig.key, RAZORPAY_PLAN_MAP_KEY));
	} else {
		await db.insert(systemConfig).values({
			key: RAZORPAY_PLAN_MAP_KEY,
			value: map,
			valueType: "json",
			category: "billing",
			description: "Mapping of CRM subscriptionPlan IDs to Razorpay Plan IDs",
		});
	}
	await invalidateSystemConfigCache([RAZORPAY_PLAN_MAP_KEY]);
}

/**
 * Pushes a CRM subscription plan to Razorpay Plans API (monthly & yearly).
 * Since Razorpay plans are immutable once created, a new Razorpay plan ID is
 * created whenever missing or when the price changes.
 */
export async function syncPlanToRazorpay(
	db: PostgresJsDatabase<typeof schema>,
	plan: {
		id: string;
		name: string;
		code: string;
		description?: string | null;
		priceMonthly: number;
		priceYearly: number;
		isActive?: boolean;
	},
): Promise<{ synced: boolean; monthlyPlanId?: string; yearlyPlanId?: string }> {
	if (!isRazorpayConfigured()) {
		return { synced: false };
	}
	if (plan.isActive === false) {
		await removePlanFromRazorpayMapping(db, plan.id);
		return { synced: false };
	}
	if (plan.priceMonthly <= 0 && plan.priceYearly <= 0) {
		return { synced: false };
	}

	const currency = (
		await getSystemConfig<string>(
			db,
			PAYMENT_CONFIG_KEYS.DEFAULT_PLATFORM_CURRENCY,
			"INR",
		)
	).toUpperCase();

	const map = await getSystemConfig<RazorpayPlanMap>(
		db,
		RAZORPAY_PLAN_MAP_KEY,
		{},
	);
	const entry = { ...(map[plan.id] || {}) };
	let changed = false;

	const nameChanged =
		entry.planName !== undefined && entry.planName !== plan.name;

	const monthlySubunits = Math.round(plan.priceMonthly * 100);
	if (
		plan.priceMonthly > 0 &&
		(!entry.monthlyPlanId ||
			entry.monthlyAmountSubunits !== monthlySubunits ||
			nameChanged)
	) {
		const created = await createRazorpayPlan({
			period: "monthly",
			name: `${plan.name} (Monthly)`,
			description: plan.description || `${plan.name} monthly subscription`,
			amountSubunits: monthlySubunits,
			currency,
			notes: {
				crmPlanId: plan.id,
				crmPlanCode: plan.code,
				billingCycle: "monthly",
			},
		});
		entry.monthlyPlanId = created.id;
		entry.monthlyAmountSubunits = monthlySubunits;
		entry.planName = plan.name;
		changed = true;
	}

	const yearlySubunits = Math.round(plan.priceYearly * 100);
	if (
		plan.priceYearly > 0 &&
		(!entry.yearlyPlanId ||
			entry.yearlyAmountSubunits !== yearlySubunits ||
			nameChanged)
	) {
		const created = await createRazorpayPlan({
			period: "yearly",
			name: `${plan.name} (Yearly)`,
			description: plan.description || `${plan.name} yearly subscription`,
			amountSubunits: yearlySubunits,
			currency,
			notes: {
				crmPlanId: plan.id,
				crmPlanCode: plan.code,
				billingCycle: "yearly",
			},
		});
		entry.yearlyPlanId = created.id;
		entry.yearlyAmountSubunits = yearlySubunits;
		entry.planName = plan.name;
		changed = true;
	}

	if (changed) {
		map[plan.id] = entry;
		await saveRazorpayPlanMap(db, map);
	}

	return {
		synced: true,
		monthlyPlanId: entry.monthlyPlanId,
		yearlyPlanId: entry.yearlyPlanId,
	};
}

/**
 * Removes a deleted/archived plan from the Razorpay plan mapping.
 */
export async function removePlanFromRazorpayMapping(
	db: PostgresJsDatabase<typeof schema>,
	planId: string,
): Promise<void> {
	const map = await getSystemConfig<RazorpayPlanMap>(
		db,
		RAZORPAY_PLAN_MAP_KEY,
		{},
	);
	if (map[planId]) {
		delete map[planId];
		await saveRazorpayPlanMap(db, map);
	}
}

/**
 * Two-way sync between local `subscriptionPlans` and Razorpay Plans API.
 * Returns any newly imported or updated plans so the caller can propagate them
 * to Dodo Payments as well.
 */
export async function syncPlansWithRazorpay(
	db: PostgresJsDatabase<typeof schema>,
): Promise<{
	importedPlans: Array<typeof subscriptionPlans.$inferSelect>;
	pushedCount: number;
	totalRazorpayPlans: number;
}> {
	if (!isRazorpayConfigured()) {
		return { importedPlans: [], pushedCount: 0, totalRazorpayPlans: 0 };
	}

	const rzpPlans = await listRazorpayPlans(100);
	const map = await getSystemConfig<RazorpayPlanMap>(
		db,
		RAZORPAY_PLAN_MAP_KEY,
		{},
	);
	const existingPlans = await db.query.subscriptionPlans.findMany();

	const mappedIds = new Set<string>();
	for (const entry of Object.values(map)) {
		if (entry.monthlyPlanId) mappedIds.add(entry.monthlyPlanId);
		if (entry.yearlyPlanId) mappedIds.add(entry.yearlyPlanId);
	}

	const importedPlans: Array<typeof subscriptionPlans.$inferSelect> = [];
	let mapDirty = false;

	for (const rp of rzpPlans) {
		if (!rp.item?.active) continue;
		if (mappedIds.has(rp.id)) continue;

		const notes = rp.notes ?? {};
		const crmPlanId = notes.crmPlanId;
		const cleanName = rp.item.name
			.replace(/\s*\((Monthly|Yearly)\)\s*$/i, "")
			.trim();
		const code =
			notes.crmPlanCode ||
			cleanName
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, "_")
				.replace(/^_|_$/g, "") ||
			`rzp_${rp.id.slice(-8)}`;

		let matched = existingPlans.find(
			(p) =>
				p.id === crmPlanId ||
				p.code.toLowerCase() === code.toLowerCase() ||
				p.name.toLowerCase() === cleanName.toLowerCase(),
		);

		const amountMain =
			notes.isFreeTier === "true" ? 0 : Math.round((rp.item.amount || 0) / 100);
		const isYearly = rp.period === "yearly";

		if (!matched) {
			const [created] = await db
				.insert(subscriptionPlans)
				.values({
					name: cleanName || rp.item.name,
					code,
					description: rp.item.description || undefined,
					priceMonthly: isYearly
						? Math.max(0, Math.round(amountMain / 10))
						: amountMain,
					priceYearly: isYearly ? amountMain : amountMain * 10,
					maxUsers: 10,
					maxContacts: 5000,
					isActive: true,
				})
				.returning();
			if (created) {
				matched = created;
				existingPlans.push(created);
				importedPlans.push(created);
			}
		} else {
			const nextName = cleanName || matched.name;
			const nextMonthly = isYearly ? matched.priceMonthly : amountMain;
			const nextYearly = isYearly ? amountMain : matched.priceYearly;
			if (
				matched.name !== nextName ||
				matched.priceMonthly !== nextMonthly ||
				matched.priceYearly !== nextYearly
			) {
				const [updated] = await db
					.update(subscriptionPlans)
					.set({
						name: nextName,
						priceMonthly: nextMonthly,
						priceYearly: nextYearly,
					})
					.where(eq(subscriptionPlans.id, matched.id))
					.returning();
				if (updated) {
					matched = updated;
					importedPlans.push(updated);
				}
			}
		}

		if (matched) {
			const entry = { ...(map[matched.id] || {}), planName: matched.name };
			if (isYearly) {
				entry.yearlyPlanId = rp.id;
				entry.yearlyAmountSubunits = rp.item.amount;
			} else {
				entry.monthlyPlanId = rp.id;
				entry.monthlyAmountSubunits = rp.item.amount;
			}
			map[matched.id] = entry;
			mapDirty = true;
		}
	}

	if (mapDirty) {
		await saveRazorpayPlanMap(db, map);
	}

	let pushedCount = 0;
	for (const plan of existingPlans) {
		if (!plan.isActive) continue;
		if (plan.priceMonthly <= 0 && plan.priceYearly <= 0) continue;
		const entry = map[plan.id];
		const needsMonthly = plan.priceMonthly > 0 && !entry?.monthlyPlanId;
		const needsYearly = plan.priceYearly > 0 && !entry?.yearlyPlanId;
		if (needsMonthly || needsYearly) {
			const res = await syncPlanToRazorpay(db, plan).catch(() => ({
				synced: false,
			}));
			if (res.synced) pushedCount++;
		}
	}

	return {
		importedPlans,
		pushedCount,
		totalRazorpayPlans: rzpPlans.length,
	};
}
