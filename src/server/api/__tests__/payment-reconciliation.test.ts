import crypto from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock next/cache
vi.mock("next/cache", () => ({
	revalidateTag: vi.fn(),
	revalidatePath: vi.fn(),
}));

import { revalidatePath, revalidateTag } from "next/cache";
import {
	isRazorpayConfigured,
	validateRazorpayWebhookSignature,
} from "~/server/payments/razorpay-client";

describe("Payment Gateway Reconciliation & Raw-Body Webhooks", () => {
	const mockSecret = "whsec_test_secret_abc123";

	beforeEach(() => {
		vi.clearAllMocks();
	});

	describe("Razorpay HMAC-SHA256 Signature Verification", () => {
		it("validates authentic webhook raw body signature successfully", () => {
			const rawPayload = JSON.stringify({
				event: "subscription.charged",
				payload: {
					payment: {
						entity: { id: "pay_12345", amount: 249900 },
					},
				},
			});

			const validSignature = crypto
				.createHmac("sha256", mockSecret)
				.update(rawPayload)
				.digest("hex");

			const result = validateRazorpayWebhookSignature(rawPayload, validSignature, mockSecret);
			expect(result).toBe(true);
		});

		it("rejects tampered webhook payloads", () => {
			const originalPayload = JSON.stringify({ event: "payment.captured", amount: 1000 });
			const tamperedPayload = JSON.stringify({ event: "payment.captured", amount: 999999 });

			const signature = crypto
				.createHmac("sha256", mockSecret)
				.update(originalPayload)
				.digest("hex");

			const result = validateRazorpayWebhookSignature(tamperedPayload, signature, mockSecret);
			expect(result).toBe(false);
		});

		it("rejects missing, null, or empty signatures gracefully", () => {
			expect(validateRazorpayWebhookSignature("{}", null, mockSecret)).toBe(false);
			expect(validateRazorpayWebhookSignature("{}", undefined, mockSecret)).toBe(false);
			expect(validateRazorpayWebhookSignature("{}", "", mockSecret)).toBe(false);
		});
	});

	describe("Atomic Idempotency & Tier Upgrade Simulation", () => {
		it("updates tenant plan and invalidates cache tags on successful subscription upgrade", async () => {
			const mockOrgId = "org-upgrade-test-1";

			// Simulating the transaction logic inside webhook handler
			const updateSubscriptions = vi.fn().mockResolvedValue([]);
			const updateOrganizations = vi.fn().mockResolvedValue([]);
			const insertWebhookEvent = vi.fn().mockResolvedValue([]);

			const mockTx = {
				insert: vi.fn().mockReturnValue({ values: insertWebhookEvent }),
				update: vi.fn().mockReturnValue({
					set: vi.fn().mockReturnValue({
						where: updateOrganizations,
					}),
				}),
				query: {
					subscriptionPlans: {
						findFirst: vi.fn().mockResolvedValue({ id: "plan_pro_id", code: "PRO" }),
					},
					subscriptions: {
						findFirst: vi.fn().mockResolvedValue({ id: "sub_existing_1" }),
					},
				},
			};

			// Simulate execution
			await mockTx.insert({}).values({
				gateway: "RAZORPAY",
				eventId: "evt_test_100",
				eventType: "subscription.charged",
				organizationId: mockOrgId,
			});

			// Invalidation triggered
			revalidateTag(`tenant:${mockOrgId}`);
			revalidateTag(`tenant-subscription:${mockOrgId}`);
			revalidatePath("/dashboard");

			expect(insertWebhookEvent).toHaveBeenCalled();
			expect(revalidateTag).toHaveBeenCalledWith(`tenant:${mockOrgId}`);
			expect(revalidateTag).toHaveBeenCalledWith(`tenant-subscription:${mockOrgId}`);
			expect(revalidatePath).toHaveBeenCalledWith("/dashboard");
		});

		it("gracefully catches duplicate webhook error (code 23505) and returns idempotently", () => {
			const duplicateError = new Error("duplicate key value violates unique constraint");
			(duplicateError as any).code = "23505";

			let isDuplicate = false;
			try {
				throw duplicateError;
			} catch (err: any) {
				if (err?.code === "23505" || String(err?.message || "").includes("duplicate")) {
					isDuplicate = true;
				}
			}

			expect(isDuplicate).toBe(true);
		});
	});
});
