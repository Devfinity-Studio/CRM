import crypto from "crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockEmitDomainEvent, mockEnqueueOutboxJob } = vi.hoisted(() => ({
	mockEmitDomainEvent: vi.fn().mockResolvedValue(undefined),
	mockEnqueueOutboxJob: vi.fn().mockResolvedValue("outbox-job-1"),
}));

vi.mock("~/server/auth", () => ({
	auth: vi.fn().mockResolvedValue(null),
}));

vi.mock("~/server/events/event-bus", () => ({
	emitDomainEvent: mockEmitDomainEvent,
}));

vi.mock("~/server/outbox/outbox", () => ({
	enqueueOutboxJob: mockEnqueueOutboxJob,
}));

vi.mock("~/lib/redis", () => ({
	getMaintenanceMode: vi.fn().mockResolvedValue(false),
	getClientIp: vi.fn().mockReturnValue("127.0.0.1"),
	checkRateLimit: vi.fn().mockResolvedValue({ success: true, remaining: 19 }),
}));

import { paymentGatewaysRouter } from "~/server/api/routers/payment-gateways";
import { publicRouter } from "~/server/api/routers/public";
import {
	reconcileTenantInvoicePayment,
	verifyStripeWebhookSignature,
} from "~/server/payments/tenant-gateway";
import {
	decryptSecret,
	encryptSecret,
	maskSecret,
} from "~/server/security/encryption";

describe("Phase 68: Tenant Online Invoice Payments", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	describe("1. AES-256-GCM Secret Encryption & Masking", () => {
		it("roundtrips encryptSecret and decryptSecret", () => {
			const raw = "rzp_live_secret_9876543210";
			const enc = encryptSecret(raw);
			expect(enc).toMatch(/^enc:v1:[0-9a-f]+:[0-9a-f]+:[0-9a-f]+$/);
			expect(enc).not.toContain(raw);
			expect(decryptSecret(enc)).toBe(raw);
		});

		it("throws on tampered ciphertext", () => {
			const enc = encryptSecret("sk_live_secret_abcdef1234");
			const parts = enc.split(":");
			parts[4] = "00".repeat(parts[4]!.length / 2);
			expect(() => decryptSecret(parts.join(":"))).toThrow();
		});

		it("masks secrets to last 4 chars only", () => {
			const enc = encryptSecret("whsec_my_super_secret_9911");
			expect(maskSecret(enc)).toBe("••••••••9911");
		});
	});

	describe("2. Masked Gateway Responses in paymentGatewaysRouter", () => {
		it("stores encrypted credentials and never returns decrypted secrets to client", async () => {
			const insertedRows: any[] = [];
			const mockDb = {
				query: {
					tenantPaymentGateways: {
						findFirst: vi.fn().mockResolvedValue(null),
						findMany: vi.fn().mockImplementation(async () => insertedRows),
					},
					organizations: {
						findFirst: vi.fn().mockResolvedValue({
							id: "org-1",
							planId: "plan-pro",
							isActive: true,
						}),
					},
					subscriptions: {
						findFirst: vi.fn().mockResolvedValue({
							status: "ACTIVE",
							plan: {
								code: "PRO",
								features: { online_invoice_payments: true },
								quotas: {},
							},
						}),
					},
					tenantOverrides: { findFirst: vi.fn().mockResolvedValue(null) },
					globalSettings: { findFirst: vi.fn().mockResolvedValue(null) },
				},
				insert: vi.fn().mockImplementation(() => ({
					values: vi.fn().mockImplementation((vals: any) => ({
						returning: vi.fn().mockImplementation(async () => {
							const row = {
								id: "gw-1",
								...vals,
								createdAt: new Date(),
								updatedAt: new Date(),
							};
							insertedRows.push(row);
							return [row];
						}),
					})),
				})),
			} as any;

			const caller = paymentGatewaysRouter.createCaller({
				db: mockDb,
				session: {
					user: {
						id: "user-1",
						email: "owner@acme.com",
						systemRole: "SUPER_ADMIN",
					},
					expires: new Date(Date.now() + 3600_000).toISOString(),
				} as any,
				impersonatedOrgId: "org-1",
			});

			const created = await caller.upsert({
				provider: "STRIPE",
				publicKey: "pk_test_12345",
				secretKey: "sk_test_super_secret_5678",
				webhookSecret: "whsec_secret_4321",
				isActive: true,
				isTestMode: true,
			});

			expect(created.secretKeyMasked).toBe("••••••••5678");
			expect(created.webhookSecretMasked).toBe("••••••••4321");
			expect((created as any).encryptedSecretKey).toBeUndefined();
			expect((created as any).secretKey).toBeUndefined();

			const listed = await caller.list();
			expect(listed.gateways).toHaveLength(1);
			expect(listed.gateways[0]!.secretKeyMasked).toBe("••••••••5678");
			expect((listed.gateways[0] as any).encryptedSecretKey).toBeUndefined();
		});
	});

	describe("3. Public Invoice Checkout Validation", () => {
		const buildPublicCaller = (invoiceRow: any, gatewayRows: any[] = []) => {
			const mockDb = {
				query: {
					invoices: {
						findFirst: vi.fn().mockResolvedValue(invoiceRow),
					},
					organizations: {
						findFirst: vi.fn().mockResolvedValue({ id: "org-1", currency: "INR" }),
					},
					tenantPaymentGateways: {
						findMany: vi.fn().mockResolvedValue(gatewayRows),
					},
				},
			} as any;

			return publicRouter.createCaller({
				db: mockDb,
				session: null,
				headers: new Headers(),
			});
		};

		it("rejects DRAFT invoices", async () => {
			const caller = buildPublicCaller({
				id: "inv-draft",
				organizationId: "org-1",
				status: "DRAFT",
				balanceDue: 10000,
			});
			await expect(
				caller.createInvoiceCheckout({ invoiceId: "inv-draft" }),
			).rejects.toThrow(/not payable/i);
		});

		it("rejects PAID invoices", async () => {
			const caller = buildPublicCaller({
				id: "inv-paid",
				organizationId: "org-1",
				status: "PAID",
				balanceDue: 0,
			});
			await expect(
				caller.createInvoiceCheckout({ invoiceId: "inv-paid" }),
			).rejects.toThrow(/not payable/i);
		});

		it("creates a Razorpay order for SENT invoice with active gateway", async () => {
			const caller = buildPublicCaller(
				{
					id: "inv-sent",
					organizationId: "org-1",
					invoiceNumber: "INV-1001",
					status: "SENT",
					balanceDue: 25000,
					organization: { currency: "INR" },
				},
				[
					{
						id: "gw-rzp",
						organizationId: "org-1",
						provider: "RAZORPAY",
						publicKey: "rzp_test_mock_key",
						encryptedSecretKey: encryptSecret("rzp_secret_1234"),
						isActive: true,
						isTestMode: true,
					},
				],
			);

			const res = await caller.createInvoiceCheckout({
				invoiceId: "inv-sent",
				provider: "RAZORPAY",
			});

			expect(res.provider).toBe("RAZORPAY");
			if (res.provider === "RAZORPAY") {
				expect(res.orderId).toMatch(/^order_mock_/);
				expect(res.amount).toBe(25000);
				expect(res.currency).toBe("INR");
			}
		});
	});

	describe("4. Idempotent Webhook Reconciliation (Partial + Full + Duplicate)", () => {
		it("verifies Stripe raw-body HMAC signatures and rejects tampered payloads", () => {
			const secret = "whsec_tenant_test_secret";
			const payload = JSON.stringify({
				id: "evt_1",
				type: "checkout.session.completed",
			});
			const ts = Math.floor(Date.now() / 1000);
			const sig = crypto
				.createHmac("sha256", secret)
				.update(`${ts}.${payload}`)
				.digest("hex");

			expect(
				verifyStripeWebhookSignature(payload, `t=${ts},v1=${sig}`, secret),
			).toBe(true);
			expect(
				verifyStripeWebhookSignature(
					`${payload} `,
					`t=${ts},v1=${sig}`,
					secret,
				),
			).toBe(false);
		});

		it("processes partial payment -> full payment and ignores duplicate webhook events", async () => {
			const claimedEvents = new Set<string>();
			const invoiceState = {
				id: "inv-1",
				organizationId: "org-1",
				invoiceNumber: "INV-2026-01",
				contactEmail: "client@example.com",
				status: "SENT",
				totalAmount: 10000,
				amountPaid: 0,
				balanceDue: 10000,
				paidAt: null as Date | null,
			};
			const insertedPayments: any[] = [];

			const mockDb = {
				insert: vi.fn().mockImplementation(() => ({
					values: vi.fn().mockImplementation((vals: any) => ({
						onConflictDoNothing: vi.fn().mockImplementation(() => ({
							returning: vi.fn().mockImplementation(async () => {
								const key = `${vals.gateway}:${vals.eventId}`;
								if (claimedEvents.has(key)) return [];
								claimedEvents.add(key);
								return [{ id: `claim-${claimedEvents.size}` }];
							}),
						})),
					})),
				})),
				delete: vi.fn().mockImplementation(() => ({
					where: vi.fn().mockResolvedValue(undefined),
				})),
				transaction: vi.fn().mockImplementation(async (cb: any) => {
					const tx = {
						query: {
							invoices: {
								findFirst: vi.fn().mockResolvedValue({ ...invoiceState }),
							},
						},
						insert: vi.fn().mockImplementation(() => ({
							values: vi.fn().mockImplementation((vals: any) => ({
								returning: vi.fn().mockImplementation(async () => {
									const p = {
										id: `pay-${insertedPayments.length + 1}`,
										...vals,
									};
									insertedPayments.push(p);
									return [p];
								}),
							})),
						})),
						update: vi.fn().mockImplementation(() => ({
							set: vi.fn().mockImplementation((setVals: any) => ({
								where: vi.fn().mockImplementation(async () => {
									if ("balanceDue" in setVals) {
										invoiceState.amountPaid = setVals.amountPaid;
										invoiceState.balanceDue = setVals.balanceDue;
										invoiceState.status = setVals.status;
										invoiceState.paidAt = setVals.paidAt;
									}
								}),
							})),
						})),
					};
					return cb(tx);
				}),
			} as any;

			// 1. Partial payment of 4000 cents
			const partial = await reconcileTenantInvoicePayment(mockDb, {
				provider: "RAZORPAY",
				organizationId: "org-1",
				invoiceId: "inv-1",
				amountCents: 4000,
				gatewayPaymentId: "pay_rzp_1",
				eventId: "evt_rzp_1",
				eventType: "payment.captured",
				rawBody: "{}",
			});

			expect(partial.duplicate).toBe(false);
			expect(partial.applied).toBe(true);
			expect(partial.invoiceStatus).toBe("PARTIALLY_PAID");
			expect(partial.balanceDue).toBe(6000);
			expect(insertedPayments).toHaveLength(1);
			expect(mockEmitDomainEvent).toHaveBeenCalledTimes(1);
			expect(mockEnqueueOutboxJob).toHaveBeenCalledTimes(1);

			// 2. Duplicate retry of evt_rzp_1 -> idempotent no-op
			const dup = await reconcileTenantInvoicePayment(mockDb, {
				provider: "RAZORPAY",
				organizationId: "org-1",
				invoiceId: "inv-1",
				amountCents: 4000,
				gatewayPaymentId: "pay_rzp_1",
				eventId: "evt_rzp_1",
				eventType: "payment.captured",
				rawBody: "{}",
			});

			expect(dup.duplicate).toBe(true);
			expect(dup.applied).toBe(false);
			expect(insertedPayments).toHaveLength(1);

			// 3. Remaining payment of 6000 cents -> PAID
			const full = await reconcileTenantInvoicePayment(mockDb, {
				provider: "RAZORPAY",
				organizationId: "org-1",
				invoiceId: "inv-1",
				amountCents: 6000,
				gatewayPaymentId: "pay_rzp_2",
				eventId: "evt_rzp_2",
				eventType: "payment.captured",
				rawBody: "{}",
			});

			expect(full.duplicate).toBe(false);
			expect(full.applied).toBe(true);
			expect(full.invoiceStatus).toBe("PAID");
			expect(full.balanceDue).toBe(0);
			expect(invoiceState.paidAt).toBeInstanceOf(Date);
			expect(insertedPayments).toHaveLength(2);
		});
	});
});
