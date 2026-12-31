import { eq } from "drizzle-orm";
import { revalidatePath, revalidateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import { Webhook } from "svix";
import {
	handlePlatformBillingWebhook,
	type PlatformBillingWebhookEvent,
} from "~/server/api/services/platform-billing";
import { db } from "~/server/db";
import { paymentWebhookEvents } from "~/server/db/schema";

export async function POST(req: NextRequest) {
	try {
		const webhookId = req.headers.get("webhook-id");
		const webhookSignature = req.headers.get("webhook-signature");
		const webhookTimestamp = req.headers.get("webhook-timestamp");

		const rawBody = await req.text();

		// 1. Signature Verification via Standard Webhooks specification
		const webhookKey = process.env.DODO_PAYMENTS_WEBHOOK_KEY;
		if (!webhookKey && process.env.NODE_ENV === "production") {
			console.error(
				"[Dodo Webhook] Missing DODO_PAYMENTS_WEBHOOK_KEY in production",
			);
			return NextResponse.json(
				{ error: "Webhook configuration error" },
				{ status: 500 },
			);
		}

		if (webhookKey) {
			if (!webhookId || !webhookSignature || !webhookTimestamp) {
				return NextResponse.json(
					{ error: "Missing required Standard Webhook headers" },
					{ status: 400 },
				);
			}

			try {
				const wh = new Webhook(webhookKey);
				wh.verify(rawBody, {
					"webhook-id": webhookId,
					"webhook-signature": webhookSignature,
					"webhook-timestamp": webhookTimestamp,
				});
			} catch (err) {
				console.error(
					"[Dodo Webhook] Cryptographic signature check failed:",
					err,
				);
				return NextResponse.json(
					{ error: "Invalid webhook signature" },
					{ status: 401 },
				);
			}
		} else if (process.env.NODE_ENV !== "test") {
			return NextResponse.json(
				{ error: "Webhook signature verification required" },
				{ status: 401 },
			);
		}

		// 2. Payload Parsing & Normalization
		const payload = JSON.parse(rawBody);
		const eventType = payload.type || payload.event_type;

		if (!eventType) {
			return NextResponse.json(
				{ error: "Missing event type in payload" },
				{ status: 400 },
			);
		}

		const claimEventId =
			webhookId ||
			payload.id ||
			payload.event_id ||
			`${eventType}:${payload.data?.subscription_id || payload.data?.payment_id || Date.now()}`;

		const orgId =
			payload.data?.customer?.metadata?.organizationId ||
			payload.data?.metadata?.organizationId ||
			null;

		// 3. Atomic DB Idempotency Claim BEFORE executing handler
		const claimed = await db
			.insert(paymentWebhookEvents)
			.values({
				gateway: "DODO",
				eventId: String(claimEventId),
				eventType,
				organizationId: orgId,
				payload: rawBody,
				status: "PROCESSING",
			})
			.onConflictDoNothing({
				target: [paymentWebhookEvents.gateway, paymentWebhookEvents.eventId],
			})
			.returning({ id: paymentWebhookEvents.id });

		if (claimed.length === 0) {
			return NextResponse.json(
				{
					received: true,
					duplicate: true,
					message: "Duplicate webhook ignored",
				},
				{ status: 200 },
			);
		}

		const claimId = claimed[0]!.id;
		const event: PlatformBillingWebhookEvent = {
			event_type: eventType,
			data: payload.data || payload,
		};

		// 4. Handle Platform Billing & Quota Upgrade (or Dodo Product Sync)
		let result: { success: boolean; handled: boolean; updatedPlan?: string };
		try {
			if (String(eventType).startsWith("product.")) {
				const { autoSyncPlansFromDodo } = await import(
					"~/server/payments/dodo-plan-sync"
				);
				await autoSyncPlansFromDodo(db, { force: true });
				result = { success: true, handled: true };
			} else {
				result = await handlePlatformBillingWebhook(db, event);
			}
			await db
				.update(paymentWebhookEvents)
				.set({ status: "PROCESSED" })
				.where(eq(paymentWebhookEvents.id, claimId));
		} catch (handlerError) {
			// Release claim so gateway retries can succeed
			await db
				.delete(paymentWebhookEvents)
				.where(eq(paymentWebhookEvents.id, claimId));
			throw handlerError;
		}

		// 5. Invalidate tenant cache if plan was updated
		if (result.handled && orgId) {
			try {
				revalidateTag(`tenant:${orgId}`);
				revalidateTag(`tenant-subscription:${orgId}`);
				revalidatePath("/dashboard");
			} catch {
				// Cache revalidation ignored in non-edge contexts
			}
		}

		return NextResponse.json(
			{
				received: true,
				handled: result.handled,
				updatedPlan: result.updatedPlan,
			},
			{ status: 200 },
		);
	} catch (error) {
		console.error("[Dodo Webhook Handler] Error processing event:", error);
		return NextResponse.json(
			{ error: "Internal server error processing webhook" },
			{ status: 500 },
		);
	}
}
