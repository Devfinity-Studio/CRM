import crypto from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { CANONICAL_FEATURES, FEATURE_KEYS } from "~/config/features";
import { PAYMENT_CONFIG_KEYS, PLATFORM_GATEWAYS } from "~/config/payments";
import { getAvailablePlatformGateways } from "~/server/api/services/platform-billing";
import { resolveFeatureFlag } from "~/server/config/runtime-config";
import { verifyRazorpayPaymentSignature } from "~/server/payments/razorpay-client";

describe("Phase 76: Dual Payment Gateways & Unified ConfigCat/Admin Flag Gating", () => {
	it("defines canonical feature flags for every CRM & payment module including Dodo and Razorpay", () => {
		expect(FEATURE_KEYS).toContain("hasDeals");
		expect(FEATURE_KEYS).toContain("hasClients");
		expect(FEATURE_KEYS).toContain("hasTasks");
		expect(FEATURE_KEYS).toContain("hasMarketing");
		expect(FEATURE_KEYS).toContain("dodo_payments");
		expect(FEATURE_KEYS).toContain("razorpay_payments");

		expect(PLATFORM_GATEWAYS.DODO.featureKey).toBe("dodo_payments");
		expect(PLATFORM_GATEWAYS.RAZORPAY.featureKey).toBe("razorpay_payments");
		expect(CANONICAL_FEATURES.dodo_payments.defaultEnabled).toBe(true);
		expect(CANONICAL_FEATURES.razorpay_payments.defaultEnabled).toBe(true);
	});

	it("verifies Razorpay checkout payment signatures with timing-safe HMAC-SHA256", () => {
		const secret = "rzp_test_secret_123";
		const orderId = "order_9A33XWu170gUtm";
		const paymentId = "pay_29QQoUBi66xm2f";
		const validSig = crypto
			.createHmac("sha256", secret)
			.update(`${orderId}|${paymentId}`)
			.digest("hex");

		expect(
			verifyRazorpayPaymentSignature({
				orderId,
				paymentId,
				signature: validSig,
				keySecret: secret,
			}),
		).toBe(true);

		expect(
			verifyRazorpayPaymentSignature({
				orderId,
				paymentId,
				signature: "tampered_signature_000000000000000000000000000000",
				keySecret: secret,
			}),
		).toBe(false);
	});

	it("filters platform gateways by admin feature flags and respects system_config default", async () => {
		const mockDb = {
			query: {
				globalSettings: {
					findFirst: vi.fn().mockResolvedValue({
						featureFlags: JSON.stringify({
							dodo_payments: false,
							razorpay_payments: true,
						}),
					}),
				},
				tenantOverrides: {
					findFirst: vi.fn().mockResolvedValue(null),
				},
				systemConfig: {
					findFirst: vi.fn().mockImplementation(async () => ({
						key: PAYMENT_CONFIG_KEYS.DEFAULT_PLATFORM_GATEWAY,
						value: "RAZORPAY",
					})),
				},
			},
		};

		const result = await getAvailablePlatformGateways(mockDb as never, "org-1");
		expect(result.gateways.map((g) => g.id)).toEqual(["RAZORPAY"]);
		expect(result.defaultGateway).toBe("RAZORPAY");
	});

	it("enforces global kill switch over ConfigCat and static defaults", async () => {
		const mockDb = {
			query: {
				globalSettings: {
					findFirst: vi.fn().mockResolvedValue({
						featureFlags: JSON.stringify({ hasTasks: false }),
					}),
				},
			},
		};

		const res = await resolveFeatureFlag(mockDb, "hasTasks", {
			organizationId: "org-1",
			planCode: "PRO",
		});

		expect(res.enabled).toBe(false);
		expect(res.layer).toBe("GLOBAL_KILL_SWITCH");
	});
});
