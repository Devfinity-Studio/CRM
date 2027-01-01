import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetSystemConfig, mockInvalidateCache } = vi.hoisted(() => ({
	mockGetSystemConfig: vi.fn(),
	mockInvalidateCache: vi.fn(),
}));

const { mockCreateRazorpayPlan, mockListRazorpayPlans } = vi.hoisted(() => ({
	mockCreateRazorpayPlan: vi.fn(),
	mockListRazorpayPlans: vi.fn(),
}));

const { mockRevalidateTag, mockRevalidatePath } = vi.hoisted(() => ({
	mockRevalidateTag: vi.fn(),
	mockRevalidatePath: vi.fn(),
}));

vi.mock("~/server/config/runtime-config", () => ({
	getSystemConfig: mockGetSystemConfig,
	invalidateSystemConfigCache: mockInvalidateCache,
}));

vi.mock("~/server/payments/razorpay-client", () => ({
	isRazorpayConfigured: vi.fn().mockReturnValue(true),
	createRazorpayPlan: mockCreateRazorpayPlan,
	listRazorpayPlans: mockListRazorpayPlans,
	validateRazorpayWebhookSignature: vi.fn().mockReturnValue(true),
}));

vi.mock("next/cache", () => ({
	revalidateTag: mockRevalidateTag,
	revalidatePath: mockRevalidatePath,
}));

const { mockTxUpdateSet, mockTxUpdateWhere, mockTxInsertValues } = vi.hoisted(
	() => ({
		mockTxUpdateSet: vi.fn(),
		mockTxUpdateWhere: vi.fn().mockResolvedValue([]),
		mockTxInsertValues: vi.fn().mockResolvedValue([]),
	}),
);

vi.mock("~/server/db", () => ({
	db: {
		transaction: vi.fn(async (cb: (tx: any) => Promise<void>) => {
			mockTxUpdateSet.mockReturnValue({ where: mockTxUpdateWhere });
			const tx = {
				insert: vi.fn().mockReturnValue({ values: mockTxInsertValues }),
				update: vi.fn().mockReturnValue({ set: mockTxUpdateSet }),
				query: {
					subscriptionPlans: { findFirst: vi.fn() },
					subscriptions: { findFirst: vi.fn() },
				},
			};
			await cb(tx);
		}),
	},
}));

import { POST as razorpayWebhookPost } from "~/app/api/webhooks/razorpay/route";
import { syncPlanToRazorpay } from "~/server/payments/razorpay-plan-sync";

describe("Phase 77: 3-Way Gateway Sync (SuperAdmin <-> Dodo <-> Razorpay)", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("creates new Razorpay plans when plan name changes in SuperAdmin/Dodo", async () => {
		mockGetSystemConfig.mockImplementation(async (_db, key, fallback) => {
			if (key === "billing.default_platform_currency") return "INR";
			if (key === "billing.razorpay_plan_map") {
				return {
					"plan-pro": {
						planName: "Old Pro Name",
						monthlyPlanId: "plan_old_m",
						yearlyPlanId: "plan_old_y",
						monthlyAmountSubunits: 199900,
						yearlyAmountSubunits: 1999000,
					},
				};
			}
			return fallback;
		});

		mockCreateRazorpayPlan
			.mockResolvedValueOnce({ id: "plan_new_m" })
			.mockResolvedValueOnce({ id: "plan_new_y" });

		const mockDb = {
			query: {
				systemConfig: {
					findFirst: vi
						.fn()
						.mockResolvedValue({ key: "billing.razorpay_plan_map" }),
				},
			},
			update: vi.fn().mockReturnValue({
				set: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue([]) }),
			}),
		} as any;

		const res = await syncPlanToRazorpay(mockDb, {
			id: "plan-pro",
			name: "Pro Growth",
			code: "pro",
			priceMonthly: 1999,
			priceYearly: 19990,
			isActive: true,
		});

		expect(res.synced).toBe(true);
		expect(res.monthlyPlanId).toBe("plan_new_m");
		expect(res.yearlyPlanId).toBe("plan_new_y");
		expect(mockCreateRazorpayPlan).toHaveBeenCalledTimes(2);
		expect(mockInvalidateCache).toHaveBeenCalledWith([
			"billing.razorpay_plan_map",
		]);
	});

	it("removes deactivated plan from Razorpay mapping when hidden in SuperAdmin", async () => {
		mockGetSystemConfig.mockResolvedValueOnce({
			"plan-old": { monthlyPlanId: "plan_rzp_1" },
		});
		const mockDb = {
			query: {
				systemConfig: {
					findFirst: vi
						.fn()
						.mockResolvedValue({ key: "billing.razorpay_plan_map" }),
				},
			},
			update: vi.fn().mockReturnValue({
				set: vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue([]) }),
			}),
		} as any;

		const res = await syncPlanToRazorpay(mockDb, {
			id: "plan-old",
			name: "Legacy",
			code: "legacy",
			priceMonthly: 999,
			priceYearly: 9990,
			isActive: false,
		});

		expect(res.synced).toBe(false);
		expect(mockInvalidateCache).toHaveBeenCalledWith([
			"billing.razorpay_plan_map",
		]);
	});

	it("handles Razorpay subscription.cancelled webhook and invalidates tenant entitlements", async () => {
		const req = new NextRequest("http://localhost/api/webhooks/razorpay", {
			method: "POST",
			headers: {
				"content-type": "application/json",
				"x-razorpay-signature": "valid_sig",
			},
			body: JSON.stringify({
				event: "subscription.cancelled",
				event_id: "evt_rzp_cancel_1",
				payload: {
					subscription: {
						entity: {
							id: "sub_rzp_123",
							notes: {
								organizationId: "org-99",
							},
						},
					},
				},
			}),
		});

		const res = await razorpayWebhookPost(req);
		expect(res.status).toBe(200);
		expect(mockTxUpdateSet).toHaveBeenCalledWith({ status: "CANCELED" });
		expect(mockRevalidateTag).toHaveBeenCalledWith(
			"tenant-entitlements-org-99",
		);
		expect(mockRevalidatePath).toHaveBeenCalledWith("/settings/billing");
	});
});
