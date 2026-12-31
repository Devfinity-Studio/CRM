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

/**
 * Pushes a DevCRM subscription plan to Dodo Payments (creating or updating
 * monthly & yearly recurring products) and persists the mapping.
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
		const platformCurrency = (
			await getSystemConfig<string>(
				db,
				PAYMENT_CONFIG_KEYS.DEFAULT_PLATFORM_CURRENCY,
				"INR",
			)
		).toUpperCase() as Currency;

		if (plan.priceMonthly > 0) {
			const monthlyPayload = {
				name: `${plan.name} (Monthly)`,
				description: plan.description ?? `${plan.name} monthly subscription`,
				tax_category: "saas" as const,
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
 * Two-way sync between Dodo Payments products and DevCRM subscriptionPlans:
 * 1. Imports any products created in the Dodo Payments portal into subscriptionPlans.
 * 2. Pushes any local paid plans that don't yet have Dodo product IDs up to Dodo.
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

	// 1. Pull products from Dodo Payments
	for await (const prod of client.products.list()) {
		totalDodoProducts++;
		const prodAny = prod as unknown as Record<string, unknown>;
		const productId = String(prodAny.product_id ?? "");
		if (!productId) continue;

		const meta = (prodAny.metadata as Record<string, string> | undefined) ?? {};
		const rawName = String(prodAny.name ?? "Dodo Plan");
		const cleanName = rawName
			.replace(/\s*\((Monthly|Yearly)\)\s*$/i, "")
			.trim();
		const code = (
			meta.planCode || cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-")
		).slice(0, 90);

		const priceObj = prodAny.price as
			| {
					price?: number;
					currency?: string;
					type?: string;
					payment_frequency_interval?: string;
			  }
			| undefined;
		const prodCurrency = (priceObj?.currency ?? platformCurrency).toUpperCase();
		let unitPrice = Math.max(0, Math.round(Number(priceObj?.price ?? 0) / 100));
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
			priceObj?.payment_frequency_interval?.toLowerCase() === "year" ||
			/\(yearly\)/i.test(rawName);

		// Check if already mapped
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
					description: prodAny.description ? String(prodAny.description) : null,
					priceMonthly: isYearly ? Math.round(unitPrice / 10) : unitPrice,
					priceYearly: isYearly ? unitPrice : unitPrice * 10,
					isActive: true,
				})
				.returning();
			if (created) {
				matchedPlan = created;
				existingPlans.push(created);
				importedCount++;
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

	await saveDodoProductMap(db, map);

	// 2. Push any local paid plans missing a Dodo product ID
	for (const plan of existingPlans) {
		if (plan.priceMonthly <= 0 && plan.priceYearly <= 0) continue;
		const entry = map[plan.id];
		const needsMonthly = plan.priceMonthly > 0 && !entry?.monthlyProductId;
		const needsYearly = plan.priceYearly > 0 && !entry?.yearlyProductId;
		if (needsMonthly || needsYearly) {
			const res = await syncPlanToDodo(db, plan);
			if (res.synced) pushedCount++;
		}
	}

	return { importedCount, pushedCount, totalDodoProducts };
}
