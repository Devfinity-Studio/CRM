import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "~/server/db";
import { tenantPaymentGateways } from "~/server/db/schema";
import { validateRazorpayWebhookSignature } from "~/server/payments/razorpay-client";
import {
	reconcileTenantInvoicePayment,
	type TenantGatewayProvider,
	verifyStripeWebhookSignature,
} from "~/server/payments/tenant-gateway";
import { decryptSecret } from "~/server/security/encryption";

export const dynamic = "force-dynamic";

function normalizeProvider(raw: string): TenantGatewayProvider | null {
	const upper = raw.toUpperCase();
	if (upper === "RAZORPAY" || upper === "STRIPE") {
		return upper;
	}
	return null;
}

export async function POST(
	req: Request,
	context: { params: Promise<{ provider: string; orgId: string }> },
) {
	const { provider: rawProvider, orgId } = await context.params;
	const provider = normalizeProvider(rawProvider);
	if (!provider) {
		return NextResponse.json(
			{ error: "Unsupported payment provider" },
			{ status: 400 },
		);
	}

	const rawBody = await req.text();

	const gateway = await db.query.tenantPaymentGateways.findFirst({
		where: and(
			eq(tenantPaymentGateways.organizationId, orgId),
			eq(tenantPaymentGateways.provider, provider),
		),
	});

	if (!gateway) {
		return NextResponse.json(
			{ error: "Tenant payment gateway not found" },
			{ status: 404 },
		);
	}

	const webhookSecret = decryptSecret(gateway.encryptedWebhookSecret);

	// 1. Verify raw-body HMAC signature using tenant's decrypted webhook secret
	if (provider === "RAZORPAY") {
		const signature = req.headers.get("x-razorpay-signature");
		if (!validateRazorpayWebhookSignature(rawBody, signature, webhookSecret)) {
			return NextResponse.json(
				{ error: "Invalid Razorpay webhook signature" },
				{ status: 401 },
			);
		}
	} else {
		const signature = req.headers.get("stripe-signature");
		if (!verifyStripeWebhookSignature(rawBody, signature, webhookSecret)) {
			return NextResponse.json(
				{ error: "Invalid Stripe webhook signature" },
				{ status: 401 },
			);
		}
	}

	let event: Record<string, any>;
	try {
		event = JSON.parse(rawBody) as Record<string, any>;
	} catch {
		return NextResponse.json(
			{ error: "Invalid JSON payload" },
			{ status: 400 },
		);
	}

	// 2. Extract event metadata, invoiceId, amountCents, and gatewayPaymentId
	let eventType = "";
	let eventId = "";
	let invoiceId = "";
	let amountCents = 0;
	let gatewayPaymentId = "";
	let isSuccessPaymentEvent = false;

	if (provider === "RAZORPAY") {
		eventType = String(event.event || "");
		const paymentEntity = event.payload?.payment?.entity ?? {};
		const notes = paymentEntity.notes ?? event.notes ?? {};
		eventId = String(
			event.event_id || event.id || paymentEntity.id || `rzp_${Date.now()}`,
		);
		invoiceId = String(notes.invoiceId || notes.invoice_id || "");
		amountCents = Number(paymentEntity.amount || 0);
		gatewayPaymentId = String(paymentEntity.id || eventId);
		isSuccessPaymentEvent =
			eventType === "payment.captured" ||
			eventType === "payment.authorized" ||
			eventType === "order.paid";
	} else {
		eventType = String(event.type || "");
		const obj = event.data?.object ?? {};
		const metadata = obj.metadata ?? {};
		eventId = String(event.id || obj.id || `stripe_${Date.now()}`);
		invoiceId = String(metadata.invoiceId || metadata.invoice_id || "");
		amountCents = Number(
			obj.amount_total ?? obj.amount_received ?? obj.amount ?? 0,
		);
		gatewayPaymentId = String(obj.payment_intent || obj.id || eventId);
		isSuccessPaymentEvent =
			eventType === "checkout.session.completed" ||
			eventType === "payment_intent.succeeded";
	}

	if (!isSuccessPaymentEvent || !invoiceId || amountCents <= 0) {
		return NextResponse.json({
			received: true,
			ignored: true,
		});
	}

	try {
		const result = await reconcileTenantInvoicePayment(db, {
			provider,
			organizationId: orgId,
			invoiceId,
			amountCents,
			gatewayPaymentId,
			eventId,
			eventType,
			rawBody,
		});

		return NextResponse.json({
			received: true,
			...result,
		});
	} catch (err) {
		console.error("[Tenant Payment Webhook] Reconciliation failed:", err);
		return NextResponse.json(
			{ error: "Webhook reconciliation failed" },
			{ status: 500 },
		);
	}
}
