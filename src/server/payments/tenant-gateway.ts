import crypto from "crypto";
import { and, eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type * as schema from "~/server/db/schema";
import { invoices, payments, paymentWebhookEvents } from "~/server/db/schema";
import { emitDomainEvent } from "~/server/events/event-bus";
import { enqueueOutboxJob } from "~/server/outbox/outbox";

export type TenantGatewayProvider = "RAZORPAY" | "STRIPE";

export interface RazorpayOrderResult {
	provider: "RAZORPAY";
	orderId: string;
	amount: number;
	currency: string;
	publicKey: string;
	isTestMode: boolean;
}

export interface StripeCheckoutResult {
	provider: "STRIPE";
	sessionId: string;
	checkoutUrl: string;
	amount: number;
	currency: string;
	publicKey: string;
	isTestMode: boolean;
}

export async function createTenantRazorpayOrder(params: {
	keyId: string;
	keySecret: string;
	amountCents: number;
	currency: string;
	invoiceId: string;
	organizationId: string;
	invoiceNumber: string;
	isTestMode: boolean;
}): Promise<RazorpayOrderResult> {
	const {
		keyId,
		keySecret,
		amountCents,
		currency,
		invoiceId,
		organizationId,
		invoiceNumber,
		isTestMode,
	} = params;

	if (isTestMode && keyId.startsWith("rzp_test_mock")) {
		return {
			provider: "RAZORPAY",
			orderId: `order_mock_${crypto.randomBytes(6).toString("hex")}`,
			amount: amountCents,
			currency: currency.toUpperCase(),
			publicKey: keyId,
			isTestMode,
		};
	}

	const basicAuth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
	const res = await fetch("https://api.razorpay.com/v1/orders", {
		method: "POST",
		headers: {
			Authorization: `Basic ${basicAuth}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			amount: amountCents,
			currency: currency.toUpperCase(),
			receipt: invoiceNumber.slice(0, 40),
			notes: {
				invoiceId,
				organizationId,
				invoiceNumber,
				type: "tenant_invoice_payment",
			},
		}),
	});

	if (!res.ok) {
		const errText = await res.text().catch(() => "");
		throw new Error(
			`Razorpay order creation failed (${res.status}): ${errText}`,
		);
	}

	const data = (await res.json()) as {
		id: string;
		amount: number;
		currency: string;
	};
	return {
		provider: "RAZORPAY",
		orderId: data.id,
		amount: data.amount,
		currency: data.currency,
		publicKey: keyId,
		isTestMode,
	};
}

export async function createTenantStripeCheckoutSession(params: {
	publicKey: string;
	secretKey: string;
	amountCents: number;
	currency: string;
	invoiceId: string;
	organizationId: string;
	invoiceNumber: string;
	successUrl: string;
	cancelUrl: string;
	customerEmail?: string | null;
	isTestMode: boolean;
}): Promise<StripeCheckoutResult> {
	const {
		publicKey,
		secretKey,
		amountCents,
		currency,
		invoiceId,
		organizationId,
		invoiceNumber,
		successUrl,
		cancelUrl,
		customerEmail,
		isTestMode,
	} = params;

	if (isTestMode && secretKey.startsWith("sk_test_mock")) {
		const sessionId = `cs_test_mock_${crypto.randomBytes(6).toString("hex")}`;
		return {
			provider: "STRIPE",
			sessionId,
			checkoutUrl: `${successUrl}?session_id=${sessionId}`,
			amount: amountCents,
			currency: currency.toUpperCase(),
			publicKey,
			isTestMode,
		};
	}

	const body = new URLSearchParams();
	body.set("mode", "payment");
	body.set("payment_method_types[0]", "card");
	body.set("line_items[0][price_data][currency]", currency.toLowerCase());
	body.set("line_items[0][price_data][unit_amount]", String(amountCents));
	body.set(
		"line_items[0][price_data][product_data][name]",
		`Invoice ${invoiceNumber}`,
	);
	body.set("line_items[0][quantity]", "1");
	body.set("metadata[invoiceId]", invoiceId);
	body.set("metadata[organizationId]", organizationId);
	body.set("metadata[invoiceNumber]", invoiceNumber);
	body.set("success_url", successUrl);
	body.set("cancel_url", cancelUrl);
	if (customerEmail) {
		body.set("customer_email", customerEmail);
	}

	const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
		method: "POST",
		headers: {
			Authorization: `Bearer ${secretKey}`,
			"Content-Type": "application/x-www-form-urlencoded",
		},
		body: body.toString(),
	});

	if (!res.ok) {
		const errText = await res.text().catch(() => "");
		throw new Error(
			`Stripe checkout session creation failed (${res.status}): ${errText}`,
		);
	}

	const data = (await res.json()) as { id: string; url: string };
	return {
		provider: "STRIPE",
		sessionId: data.id,
		checkoutUrl: data.url,
		amount: amountCents,
		currency: currency.toUpperCase(),
		publicKey,
		isTestMode,
	};
}

/**
 * Verifies Stripe webhook signature (`stripe-signature: t=...,v1=...`) using HMAC-SHA256.
 */
export function verifyStripeWebhookSignature(
	rawBody: string,
	signatureHeader: string | null | undefined,
	webhookSecret: string,
	toleranceSeconds = 300,
): boolean {
	if (!signatureHeader || !webhookSecret) return false;
	try {
		const parts = signatureHeader.split(",").map((p) => p.trim());
		const timestampPart = parts.find((p) => p.startsWith("t="));
		const v1Parts = parts
			.filter((p) => p.startsWith("v1="))
			.map((p) => p.slice(3));

		if (!timestampPart || v1Parts.length === 0) return false;
		const timestamp = Number(timestampPart.slice(2));
		if (!Number.isFinite(timestamp)) return false;

		const nowSeconds = Math.floor(Date.now() / 1000);
		if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) {
			return false;
		}

		const signedPayload = `${timestamp}.${rawBody}`;
		const expectedSig = crypto
			.createHmac("sha256", webhookSecret)
			.update(signedPayload)
			.digest("hex");
		const expectedBuf = Buffer.from(expectedSig, "utf8");

		return v1Parts.some((sig) => {
			const sigBuf = Buffer.from(sig, "utf8");
			if (sigBuf.length !== expectedBuf.length) return false;
			return crypto.timingSafeEqual(sigBuf, expectedBuf);
		});
	} catch {
		return false;
	}
}

export interface ReconcileInvoicePaymentInput {
	provider: TenantGatewayProvider;
	organizationId: string;
	invoiceId: string;
	amountCents: number;
	gatewayPaymentId: string;
	eventId: string;
	eventType: string;
	rawBody: string;
}

export interface ReconcileInvoicePaymentResult {
	duplicate: boolean;
	applied: boolean;
	invoiceStatus?: string;
	balanceDue?: number;
	amountPaid?: number;
	paymentId?: string;
}

/**
 * Idempotently claims a tenant payment webhook event and reconciles the invoice payment
 * inside a single database transaction, then emits `invoice.paid` and enqueues a receipt email.
 */
export async function reconcileTenantInvoicePayment(
	db: PostgresJsDatabase<typeof schema>,
	input: ReconcileInvoicePaymentInput,
): Promise<ReconcileInvoicePaymentResult> {
	const gatewayTag = `TENANT_${input.provider}_${input.organizationId}`;

	const claimed = await db
		.insert(paymentWebhookEvents)
		.values({
			gateway: gatewayTag,
			eventId: input.eventId,
			eventType: input.eventType,
			organizationId: input.organizationId,
			payload: input.rawBody,
			status: "PROCESSING",
		})
		.onConflictDoNothing({
			target: [paymentWebhookEvents.gateway, paymentWebhookEvents.eventId],
		})
		.returning({ id: paymentWebhookEvents.id });

	if (claimed.length === 0) {
		return { duplicate: true, applied: false };
	}

	const claimId = claimed[0]!.id;

	try {
		const txResult = await db.transaction(async (tx) => {
			const invoice = await tx.query.invoices.findFirst({
				where: and(
					eq(invoices.id, input.invoiceId),
					eq(invoices.organizationId, input.organizationId),
				),
			});

			if (!invoice || invoice.balanceDue <= 0) {
				await tx
					.update(paymentWebhookEvents)
					.set({ status: "IGNORED" })
					.where(eq(paymentWebhookEvents.id, claimId));
				return {
					applied: false as const,
					invoice,
				};
			}

			const appliedAmount = Math.min(
				Math.max(0, Math.round(input.amountCents)),
				invoice.balanceDue,
			);

			if (appliedAmount <= 0) {
				await tx
					.update(paymentWebhookEvents)
					.set({ status: "IGNORED" })
					.where(eq(paymentWebhookEvents.id, claimId));
				return {
					applied: false as const,
					invoice,
				};
			}

			const newBalanceDue = Math.max(0, invoice.balanceDue - appliedAmount);
			const newAmountPaid = invoice.amountPaid + appliedAmount;
			const newStatus = newBalanceDue === 0 ? "PAID" : "PARTIALLY_PAID";
			const now = new Date();

			const [createdPayment] = await tx
				.insert(payments)
				.values({
					organizationId: input.organizationId,
					invoiceId: invoice.id,
					amount: appliedAmount,
					paymentDate: now,
					paymentMethod: "CREDIT_CARD",
					referenceNumber: input.gatewayPaymentId,
					notes: `Online payment via ${input.provider} (${input.gatewayPaymentId})`,
				})
				.returning({ id: payments.id });

			await tx
				.update(invoices)
				.set({
					amountPaid: newAmountPaid,
					balanceDue: newBalanceDue,
					status: newStatus,
					paidAt: newStatus === "PAID" ? now : invoice.paidAt,
				})
				.where(eq(invoices.id, invoice.id));

			await tx
				.update(paymentWebhookEvents)
				.set({ status: "PROCESSED", processedAt: now })
				.where(eq(paymentWebhookEvents.id, claimId));

			return {
				applied: true as const,
				invoice,
				appliedAmount,
				newBalanceDue,
				newAmountPaid,
				newStatus,
				paymentId: createdPayment?.id,
			};
		});

		if (!txResult.applied) {
			return { duplicate: false, applied: false };
		}

		// Emit domain event (non-blocking for webhook ack)
		try {
			await emitDomainEvent(db, {
				type: "invoice.paid",
				organizationId: input.organizationId,
				targetEntityId: input.invoiceId,
				payload: {
					invoiceId: input.invoiceId,
					invoiceNumber: txResult.invoice.invoiceNumber,
					amountPaid: txResult.appliedAmount,
					totalAmountPaid: txResult.newAmountPaid,
					balanceDue: txResult.newBalanceDue,
					status: txResult.newStatus,
					provider: input.provider,
					gatewayPaymentId: input.gatewayPaymentId,
				},
			});
		} catch (eventErr) {
			console.error(
				"[Tenant Payment Webhook] Failed to emit invoice.paid event:",
				eventErr,
			);
		}

		// Enqueue payment receipt email via durable outbox
		if (txResult.invoice.contactEmail) {
			try {
				const formattedAmount = (txResult.appliedAmount / 100).toFixed(2);
				await enqueueOutboxJob(db, {
					organizationId: input.organizationId,
					jobType: "EMAIL",
					payload: {
						to: txResult.invoice.contactEmail,
						subject: `Payment Receipt — Invoice ${txResult.invoice.invoiceNumber}`,
						html: `<p>Thank you! We received your online payment of <strong>${formattedAmount}</strong> via ${input.provider} for Invoice <strong>${txResult.invoice.invoiceNumber}</strong>.</p><p>Status: <strong>${txResult.newStatus}</strong> | Reference: <code>${input.gatewayPaymentId}</code></p>`,
					},
				});
			} catch (outboxErr) {
				console.error(
					"[Tenant Payment Webhook] Failed to enqueue receipt email:",
					outboxErr,
				);
			}
		}

		return {
			duplicate: false,
			applied: true,
			invoiceStatus: txResult.newStatus,
			balanceDue: txResult.newBalanceDue,
			amountPaid: txResult.newAmountPaid,
			paymentId: txResult.paymentId,
		};
	} catch (err) {
		await db
			.delete(paymentWebhookEvents)
			.where(eq(paymentWebhookEvents.id, claimId))
			.catch(() => {});
		throw err;
	}
}
