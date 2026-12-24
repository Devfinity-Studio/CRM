import { and, eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { getRedisClient } from "~/lib/redis";
import type * as schema from "~/server/db/schema";
import { exchangeRates } from "~/server/db/schema";

export const SUPPORTED_CURRENCIES = [
	{ code: "INR", label: "INR — Indian Rupee" },
	{ code: "USD", label: "USD — US Dollar" },
	{ code: "EUR", label: "EUR — Euro" },
	{ code: "GBP", label: "GBP — British Pound" },
	{ code: "AUD", label: "AUD — Australian Dollar" },
	{ code: "CAD", label: "CAD — Canadian Dollar" },
	{ code: "SGD", label: "SGD — Singapore Dollar" },
	{ code: "AED", label: "AED — UAE Dirham" },
	{ code: "JPY", label: "JPY — Japanese Yen" },
] as const;

const FX_CACHE_TTL_SECONDS = 6 * 60 * 60; // 6 hours
const devFxCache = new Map<
	string,
	{ rate: number; provider: string; expiresAt: number }
>();

export interface FxRateResult {
	baseCurrency: string;
	quoteCurrency: string;
	rate: number;
	provider: string;
	fetchedAt: Date;
	fromCache: boolean;
}

export function formatMoney(
	amount: number,
	currency = "INR",
	isCents = true,
): string {
	const value = isCents ? amount / 100 : amount;
	try {
		return new Intl.NumberFormat("en-US", {
			style: "currency",
			currency: (currency || "INR").toUpperCase(),
		}).format(value);
	} catch {
		return `${(currency || "INR").toUpperCase()} ${value.toFixed(2)}`;
	}
}

export function formatExchangeRate(rate: number): string {
	if (!Number.isFinite(rate) || rate <= 0) {
		return "1.000000";
	}
	return rate.toFixed(6);
}

/**
 * Computes baseCurrencyTotal in major units (2 decimals) from minor-unit amount (cents/paise)
 * and a locked exchangeRate (1 unit of quote/document currency = exchangeRate units of baseCurrency).
 */
export function computeBaseCurrencyTotal(
	amountCents: number,
	exchangeRate: number,
): string {
	const safeRate =
		Number.isFinite(exchangeRate) && exchangeRate > 0 ? exchangeRate : 1;
	const major = amountCents / 100;
	return (major * safeRate).toFixed(2);
}

function getCacheKey(from: string, to: string): string {
	return `fx:rate:${from}:${to}`;
}

/**
 * Fetches FX rate from `fromCurrency` (document currency) to `toCurrency` (org baseCurrency)
 * using Frankfurter v2 API (`https://api.frankfurter.dev/v2/rate/{from}/{to}`),
 * cached in Upstash Redis (6h TTL) and persisted in PostgreSQL `exchange_rates` as fallback.
 */
export async function getExchangeRate(
	db: PostgresJsDatabase<typeof schema>,
	fromCurrency: string,
	toCurrency: string,
	fetcher: typeof fetch = fetch,
): Promise<FxRateResult> {
	const from = fromCurrency.trim().toUpperCase();
	const to = toCurrency.trim().toUpperCase();

	if (from === to) {
		return {
			baseCurrency: from,
			quoteCurrency: to,
			rate: 1,
			provider: "IDENTITY",
			fetchedAt: new Date(),
			fromCache: true,
		};
	}

	const cacheKey = getCacheKey(from, to);

	// 1. Check Upstash Redis (or dev memory cache)
	const redis = getRedisClient();
	if (redis) {
		try {
			const cached = await redis.get<{
				rate: number;
				provider: string;
				fetchedAt: string;
			}>(cacheKey);
			if (cached && Number.isFinite(cached.rate) && cached.rate > 0) {
				return {
					baseCurrency: from,
					quoteCurrency: to,
					rate: cached.rate,
					provider: cached.provider || "REDIS_CACHE",
					fetchedAt: new Date(cached.fetchedAt),
					fromCache: true,
				};
			}
		} catch (err) {
			console.warn("[FX] Redis cache read failed:", err);
		}
	} else {
		const mem = devFxCache.get(cacheKey);
		if (mem && mem.expiresAt > Date.now()) {
			return {
				baseCurrency: from,
				quoteCurrency: to,
				rate: mem.rate,
				provider: mem.provider,
				fetchedAt: new Date(),
				fromCache: true,
			};
		}
	}

	// 2. Fetch from Frankfurter v2 API
	try {
		const url = `https://api.frankfurter.dev/v2/rate/${encodeURIComponent(from)}/${encodeURIComponent(to)}`;
		const res = await fetcher(url, {
			signal: AbortSignal.timeout(5000),
		});

		if (res.ok) {
			const data = (await res.json()) as {
				rate?: number;
				rates?: Record<string, number>;
			};
			const rateVal = Number(data.rate ?? data.rates?.[to]);
			if (Number.isFinite(rateVal) && rateVal > 0) {
				const now = new Date();
				// Persist to Redis (6h TTL)
				if (redis) {
					await redis
						.set(
							cacheKey,
							{
								rate: rateVal,
								provider: "FRANKFURTER_V2",
								fetchedAt: now.toISOString(),
							},
							{ ex: FX_CACHE_TTL_SECONDS },
						)
						.catch(() => {});
				} else {
					devFxCache.set(cacheKey, {
						rate: rateVal,
						provider: "FRANKFURTER_V2",
						expiresAt: Date.now() + FX_CACHE_TTL_SECONDS * 1000,
					});
				}

				// Persist to PostgreSQL as resilient fallback
				if (db?.insert) {
					await db
						.insert(exchangeRates)
						.values({
							baseCurrency: from,
							quoteCurrency: to,
							rate: formatExchangeRate(rateVal),
							provider: "FRANKFURTER_V2",
							fetchedAt: now,
						})
						.onConflictDoUpdate({
							target: [exchangeRates.baseCurrency, exchangeRates.quoteCurrency],
							set: {
								rate: formatExchangeRate(rateVal),
								provider: "FRANKFURTER_V2",
								fetchedAt: now,
							},
						})
						.catch((dbErr) =>
							console.warn("[FX] Failed to persist exchange rate:", dbErr),
						);
				}

				return {
					baseCurrency: from,
					quoteCurrency: to,
					rate: rateVal,
					provider: "FRANKFURTER_V2",
					fetchedAt: now,
					fromCache: false,
				};
			}
		}
	} catch (err) {
		console.warn(`[FX] Frankfurter API unreachable for ${from}->${to}:`, err);
	}

	// 3. Fallback to PostgreSQL persisted exchange_rates
	const stored = await db.query.exchangeRates.findFirst({
		where: and(
			eq(exchangeRates.baseCurrency, from),
			eq(exchangeRates.quoteCurrency, to),
		),
	});

	if (stored) {
		const rateNum = Number(stored.rate);
		if (Number.isFinite(rateNum) && rateNum > 0) {
			return {
				baseCurrency: from,
				quoteCurrency: to,
				rate: rateNum,
				provider: `${stored.provider}_DB_FALLBACK`,
				fetchedAt: stored.fetchedAt,
				fromCache: true,
			};
		}
	}

	throw new Error(
		`Unable to resolve exchange rate for ${from} -> ${to} from Frankfurter API or DB fallback.`,
	);
}

/**
 * Fetches all available rates for a base currency from Frankfurter v2 (`/v2/rates?base={base}`).
 */
export async function getExchangeRatesForBase(
	db: PostgresJsDatabase<typeof schema>,
	baseCurrency: string,
	fetcher: typeof fetch = fetch,
): Promise<Record<string, number>> {
	const base = baseCurrency.trim().toUpperCase();
	try {
		const res = await fetcher(
			`https://api.frankfurter.dev/v2/rates?base=${encodeURIComponent(base)}`,
			{ signal: AbortSignal.timeout(5000) },
		);
		if (res.ok) {
			const data = (await res.json()) as {
				rates?: Record<string, number>;
			};
			if (data.rates && typeof data.rates === "object") {
				return data.rates;
			}
		}
	} catch (err) {
		console.warn(`[FX] Failed to fetch rates table for ${base}:`, err);
	}

	const rows = await db.query.exchangeRates.findMany({
		where: eq(exchangeRates.baseCurrency, base),
	});
	const result: Record<string, number> = {};
	for (const row of rows) {
		result[row.quoteCurrency] = Number(row.rate);
	}
	return result;
}
