import crypto from "node:crypto";

export interface RazorpayConfig {
	keyId: string;
	keySecret: string;
	webhookSecret: string;
}

export function isRazorpayConfigured(): boolean {
	return Boolean(
		process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET,
	);
}

export function getRazorpayConfig(): RazorpayConfig | null {
	if (!isRazorpayConfigured()) return null;
	return {
		keyId: process.env.RAZORPAY_KEY_ID || "",
		keySecret: process.env.RAZORPAY_KEY_SECRET || "",
		webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || "",
	};
}

/**
 * Creates a Razorpay Order via Razorpay REST API v1.
 */
export async function createRazorpayOrder(input: {
	amountSubunits: number;
	currency: string;
	receipt: string;
	notes?: Record<string, string>;
}): Promise<{
	orderId: string;
	amount: number;
	currency: string;
	keyId: string;
}> {
	const cfg = getRazorpayConfig();
	if (!cfg) {
		throw new Error("Razorpay API credentials are not configured.");
	}

	const authHeader = Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString(
		"base64",
	);
	const res = await fetch("https://api.razorpay.com/v1/orders", {
		method: "POST",
		headers: {
			Authorization: `Basic ${authHeader}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			amount: Math.max(100, Math.round(input.amountSubunits)),
			currency: input.currency.toUpperCase(),
			receipt: input.receipt.slice(0, 40),
			notes: input.notes ?? {},
		}),
	});

	if (!res.ok) {
		const errText = await res.text();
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
		orderId: data.id,
		amount: data.amount,
		currency: data.currency,
		keyId: cfg.keyId,
	};
}

/**
 * Verifies Razorpay Checkout payment signature (razorpay_order_id|razorpay_payment_id).
 */
export function verifyRazorpayPaymentSignature(input: {
	orderId: string;
	paymentId: string;
	signature: string;
	keySecret?: string;
}): boolean {
	const secret = input.keySecret ?? process.env.RAZORPAY_KEY_SECRET;
	if (!secret || !input.orderId || !input.paymentId || !input.signature) {
		return false;
	}
	try {
		const expected = crypto
			.createHmac("sha256", secret)
			.update(`${input.orderId}|${input.paymentId}`)
			.digest("hex");

		const sigBuf = Buffer.from(input.signature);
		const expBuf = Buffer.from(expected);
		if (sigBuf.length !== expBuf.length) return false;
		return crypto.timingSafeEqual(sigBuf, expBuf);
	} catch {
		return false;
	}
}

/**
 * Validates the HMAC-SHA256 signature of a Razorpay webhook payload against the raw request text.
 */
export function validateRazorpayWebhookSignature(
	rawBody: string,
	signature: string | null | undefined,
	secret = process.env.RAZORPAY_WEBHOOK_SECRET,
): boolean {
	if (!signature || !secret) return false;
	try {
		const expectedSignature = crypto
			.createHmac("sha256", secret)
			.update(rawBody)
			.digest("hex");

		const signatureBuffer = Buffer.from(signature);
		const expectedBuffer = Buffer.from(expectedSignature);

		if (signatureBuffer.length !== expectedBuffer.length) {
			return false;
		}

		return crypto.timingSafeEqual(signatureBuffer, expectedBuffer);
	} catch (e) {
		console.error("[Razorpay] Signature validation error:", e);
		return false;
	}
}
