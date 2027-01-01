import { beforeEach, describe, expect, it, vi } from "vitest";
import { PAYMENT_CONFIG_KEYS } from "~/config/payments";

vi.mock("~/server/config/runtime-config", () => ({
	getSystemConfig: vi.fn(),
	invalidateSystemConfigCache: vi.fn(),
	resolveFeatureFlag: vi
		.fn()
		.mockResolvedValue({ enabled: true, layer: "default" }),
}));

vi.mock("~/server/payments/dodo-plan-sync", () => ({
	syncPlanToDodo: vi.fn().mockResolvedValue({ synced: true }),
	deletePlanFromDodo: vi.fn().mockResolvedValue(undefined),
	syncPlansWithDodo: vi.fn().mockResolvedValue({
		importedCount: 0,
		pushedCount: 0,
		totalDodoProducts: 0,
	}),
}));

vi.mock("~/server/payments/razorpay-plan-sync", () => ({
	syncPlanToRazorpay: vi.fn().mockResolvedValue({ synced: true }),
	removePlanFromRazorpayMapping: vi.fn().mockResolvedValue(undefined),
	syncPlansWithRazorpay: vi.fn().mockResolvedValue({
		importedPlans: [],
		pushedCount: 0,
		totalRazorpayPlans: 0,
	}),
}));

vi.mock("~/server/payments/dodo-client", () => ({
	isDodoConfigured: vi.fn().mockReturnValue(true),
	getDodoClient: vi.fn(),
}));

vi.mock("~/server/payments/razorpay-client", () => ({
	isRazorpayConfigured: vi.fn().mockReturnValue(true),
	createRazorpayOrder: vi.fn(),
	verifyRazorpayPaymentSignature: vi.fn(),
}));

import { resolveRegionDefaultGateway } from "~/server/api/services/platform-billing";
import { getSystemConfig } from "~/server/config/runtime-config";
import { syncPlanToDodo } from "~/server/payments/dodo-plan-sync";
import {
	syncAllGatewaysBidirectional,
	syncPlanToAllGateways,
} from "~/server/payments/gateway-sync";
import {
	syncPlansWithRazorpay,
	syncPlanToRazorpay,
} from "~/server/payments/razorpay-plan-sync";

describe("Region-Wise Default Payment Gateway & Bidirectional Sync", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("resolves IN -> RAZORPAY, US -> DODO, DE -> EU, and respects custom region overrides", async () => {
		vi.mocked(getSystemConfig).mockImplementation(
			async (_db, key, fallback) => {
				if (key === PAYMENT_CONFIG_KEYS.REGION_GATEWAY_MAP) {
					return {
						IN: "RAZORPAY",
						US: "DODO",
						EU: "DODO",
						AE: "RAZORPAY",
						GLOBAL: "DODO",
					} as any;
				}
				return fallback as any;
			},
		);

		const makeDb = (country: string) =>
			({
				query: {
					organizations: {
						findFirst: vi.fn().mockResolvedValue({
							id: "org-1",
							addressCountry: country,
						}),
					},
				},
			}) as any;

		expect(
			await resolveRegionDefaultGateway(makeDb("India"), "org-1", "DODO"),
		).toEqual({
			gateway: "RAZORPAY",
			region: "IN",
		});
		expect(
			await resolveRegionDefaultGateway(
				makeDb("United States"),
				"org-1",
				"DODO",
			),
		).toEqual({
			gateway: "DODO",
			region: "US",
		});
		expect(
			await resolveRegionDefaultGateway(makeDb("DE"), "org-1", "DODO"),
		).toEqual({
			gateway: "DODO",
			region: "EU",
		});
		expect(
			await resolveRegionDefaultGateway(makeDb("UAE"), "org-1", "DODO"),
		).toEqual({
			gateway: "RAZORPAY",
			region: "AE",
		});
	});

	it("syncs SuperAdmin plan changes to BOTH Dodo and Razorpay", async () => {
		const fakeDb = {} as any;
		const plan = {
			id: "plan-pro",
			name: "Pro",
			code: "pro",
			description: null,
			priceMonthly: 1999,
			priceYearly: 19990,
			isActive: true,
		};

		await syncPlanToAllGateways(fakeDb, plan);

		expect(syncPlanToDodo).toHaveBeenCalledWith(fakeDb, plan);
		expect(syncPlanToRazorpay).toHaveBeenCalledWith(fakeDb, plan);
	});

	it("propagates plans imported from Razorpay to Dodo during bidirectional sync", async () => {
		const importedPlan = {
			id: "plan-rzp-1",
			name: "Starter",
			code: "starter",
			description: null,
			priceMonthly: 999,
			priceYearly: 9990,
			isActive: true,
		};
		vi.mocked(syncPlansWithRazorpay).mockResolvedValueOnce({
			importedPlans: [importedPlan as any],
			pushedCount: 0,
			totalRazorpayPlans: 1,
		});

		const fakeDb = {
			query: {
				subscriptionPlans: {
					findMany: vi.fn().mockResolvedValue([importedPlan]),
				},
			},
		} as any;

		const res = await syncAllGatewaysBidirectional(fakeDb);
		expect(res.importedCount).toBe(1);
		expect(syncPlanToDodo).toHaveBeenCalledWith(fakeDb, importedPlan);
		expect(syncPlanToRazorpay).toHaveBeenCalledWith(fakeDb, importedPlan);
	});
});
