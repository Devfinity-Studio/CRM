import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("~/server/auth", () => ({
	auth: vi.fn().mockResolvedValue(null),
}));

vi.mock("~/lib/redis", () => ({
	getRedisClient: vi.fn().mockReturnValue(null),
	getMaintenanceMode: vi.fn().mockResolvedValue(false),
	getClientIp: vi.fn().mockReturnValue("127.0.0.1"),
	checkRateLimit: vi.fn().mockResolvedValue({ success: true, remaining: 19 }),
}));

import { billingRouter } from "~/server/api/routers/billing";
import {
	computeBaseCurrencyTotal,
	formatExchangeRate,
	formatMoney,
	getExchangeRate,
} from "~/server/finance/fx-engine";

describe("Phase 71: Multi-Currency & Zero-Cost FX Engine", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	describe("1. Locked FX Math & Formatting", () => {
		it("computes baseCurrencyTotal accurately from minor units and exchangeRate", () => {
			// $100.00 USD (10000 cents) at 84.50 INR/USD => 8450.00 INR
			expect(computeBaseCurrencyTotal(10_000, 84.5)).toBe("8450.00");
			expect(formatExchangeRate(84.5)).toBe("84.500000");
			expect(formatMoney(10_000, "USD")).toBe("$100.00");
			expect(formatMoney(845_000, "INR")).toContain("8,450.00");
		});
	});

	describe("2. Frankfurter v2 API Fetch & PostgreSQL Fallback", () => {
		it("fetches from Frankfurter v2 API and persists to exchange_rates", async () => {
			const onConflictDoUpdate = vi.fn().mockResolvedValue(undefined);
			const values = vi.fn().mockReturnValue({ onConflictDoUpdate });
			const mockDb = {
				insert: vi.fn().mockReturnValue({ values }),
				query: {
					exchangeRates: {
						findFirst: vi.fn().mockResolvedValue(null),
					},
				},
			} as any;

			const mockFetch = vi.fn().mockResolvedValue({
				ok: true,
				json: async () => ({ base: "USD", quote: "INR", rate: 84.25 }),
			}) as unknown as typeof fetch;

			const res = await getExchangeRate(mockDb, "USD", "INR", mockFetch);
			expect(res.rate).toBe(84.25);
			expect(res.provider).toBe("FRANKFURTER_V2");
			expect(res.fromCache).toBe(false);
			expect(mockFetch).toHaveBeenCalledWith(
				"https://api.frankfurter.dev/v2/rate/USD/INR",
				expect.any(Object),
			);
			expect(mockDb.insert).toHaveBeenCalled();
		});

		it("falls back to PostgreSQL exchange_rates when Frankfurter API is unreachable", async () => {
			const mockDb = {
				query: {
					exchangeRates: {
						findFirst: vi.fn().mockResolvedValue({
							baseCurrency: "EUR",
							quoteCurrency: "INR",
							rate: "91.125000",
							provider: "FRANKFURTER_V2",
							fetchedAt: new Date("2026-12-23T00:00:00Z"),
						}),
					},
				},
			} as any;

			const failingFetch = vi
				.fn()
				.mockRejectedValue(
					new Error("Network timeout"),
				) as unknown as typeof fetch;

			const res = await getExchangeRate(mockDb, "EUR", "INR", failingFetch);
			expect(res.rate).toBe(91.125);
			expect(res.provider).toBe("FRANKFURTER_V2_DB_FALLBACK");
			expect(res.fromCache).toBe(true);
		});
	});

	describe("3. Multi-Currency Aggregation into Organization baseCurrency", () => {
		it("aggregates multi-currency invoices and payments into baseCurrency in getLedger", async () => {
			const mockDb = {
				query: {
					organizations: {
						findFirst: vi.fn().mockResolvedValue({
							id: "org-1",
							baseCurrency: "INR",
						}),
					},
					organizationMembers: {
						findFirst: vi.fn().mockResolvedValue({
							organizationId: "org-1",
							userId: "user-1",
							role: "OWNER",
						}),
					},
					invoices: {
						findMany: vi.fn().mockResolvedValue([
							{
								id: "inv-usd",
								organizationId: "org-1",
								companyId: "comp-1",
								invoiceNumber: "INV-USD-1",
								status: "SENT",
								totalAmount: 10_000, // $100.00
								currency: "USD",
								exchangeRate: "85.000000",
								baseCurrencyTotal: "8500.00", // 8500.00 INR
								createdAt: new Date("2026-12-10T00:00:00Z"),
							},
							{
								id: "inv-eur",
								organizationId: "org-1",
								companyId: "comp-1",
								invoiceNumber: "INV-EUR-1",
								status: "PAID",
								totalAmount: 10_000, // €100.00
								currency: "EUR",
								exchangeRate: "90.000000",
								baseCurrencyTotal: "9000.00", // 9000.00 INR
								createdAt: new Date("2026-12-12T00:00:00Z"),
							},
						]),
					},
					payments: {
						findMany: vi.fn().mockResolvedValue([
							{
								id: "pay-eur",
								organizationId: "org-1",
								invoiceId: "inv-eur",
								amount: 10_000,
								currency: "EUR",
								exchangeRate: "90.000000",
								baseCurrencyTotal: "9000.00",
								paymentMethod: "BANK_TRANSFER",
								paymentDate: new Date("2026-12-15T00:00:00Z"),
							},
						]),
					},
				},
			} as any;

			const caller = billingRouter.createCaller({
				db: mockDb,
				session: {
					user: { id: "user-1", email: "owner@acme.com", systemRole: "USER" },
					expires: new Date(Date.now() + 3600_000).toISOString(),
				} as any,
				impersonatedOrgId: "org-1",
			});

			const ledger = await caller.getLedger({
				companyId: "comp-1",
				startDate: new Date("2026-12-01T00:00:00Z"),
				endDate: new Date("2026-12-31T23:59:59Z"),
			});

			expect(ledger.baseCurrency).toBe("INR");
			// 8500.00 + 9000.00 - 9000.00 = 8500.00 INR = 850000 paise
			expect(ledger.closingBalance).toBe(850_000);
			expect(ledger.transactions).toHaveLength(3);
		});
	});
});
