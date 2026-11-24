import crypto from "crypto";

export interface RazorpayConfig {
	keyId: string;
	keySecret: string;
	webhookSecret: string;
}

export function isRazorpayConfigured(): boolean {
	return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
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
