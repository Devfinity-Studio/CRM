import { eq } from "drizzle-orm";
import { revalidatePath, revalidateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import { db } from "~/server/db";
import {
	organizations,
	paymentWebhookEvents,
	subscriptionPlans,
	subscriptions,
} from "~/server/db/schema";
import { validateRazorpayWebhookSignature } from "~/server/payments/razorpay-client";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
	try {
		const signature = req.headers.get("x-razorpay-signature");
		const rawBody = await req.text();

		// 1. Raw-body HMAC Signature Verification
		const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
		if (!webhookSecret && process.env.NODE_ENV === "production") {
			console.error(
				"[Razorpay Webhook] Missing RAZORPAY_WEBHOOK_SECRET in production",
			);
			return NextResponse.json(
				{ error: "Webhook configuration error" },
				{ status: 500 },
			);
		}

		if (webhookSecret) {
			const isValid = validateRazorpayWebhookSignature(
				rawBody,
				signature,
				webhookSecret,
			);
			if (!isValid) {
				console.error(
					"[Razorpay Webhook] Cryptographic signature check failed",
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

		// 2. Parse payload safely from raw text
		const event = JSON.parse(rawBody);
		const eventType = String(event.event || "");
		const eventId = String(
			event.event_id ||
				event.id ||
				event.payload?.payment?.entity?.id ||
				event.payload?.subscription?.entity?.id ||
				`rzp_evt_${Date.now()}`,
		);

		// Extract target organizationId and requested plan from notes / metadata
		const notes =
			event.payload?.payment?.entity?.notes ||
			event.payload?.subscription?.entity?.notes ||
			event.notes ||
			{};
		const organizationId = notes.organizationId || notes.organization_id;
		const targetPlanCode = String(
			notes.planCode || notes.plan_code || "PRO",
		).toUpperCase();

		// 3. Atomic Deduplication & Tier Upgrade inside a single transaction
		try {
			await db.transaction(async (tx) => {
				// Record webhook event (fails with unique constraint violation if duplicate)
				await tx.insert(paymentWebhookEvents).values({
					gateway: "RAZORPAY",
					eventId,
					eventType,
					organizationId: organizationId || null,
					payload: rawBody,
					status: "PROCESSED",
				});

				// Process payment/subscription events
				const isSuccessEvent =
					eventType === "payment.captured" ||
					eventType === "payment.authorized" ||
					eventType === "subscription.charged" ||
					eventType === "subscription.activated";

				if (isSuccessEvent && organizationId) {
					// Ensure target plan exists
					let plan = await tx.query.subscriptionPlans.findFirst({
						where: eq(subscriptionPlans.code, targetPlanCode),
					});

					if (!plan) {
						const [createdPlan] = await tx
							.insert(subscriptionPlans)
							.values({
								name:
									targetPlanCode === "ENTERPRISE"
										? "Enterprise Tier"
										: "Pro Growth Tier",
								code: targetPlanCode,
								priceMonthly: targetPlanCode === "ENTERPRISE" ? 7999 : 2499,
								priceYearly: targetPlanCode === "ENTERPRISE" ? 79990 : 24990,
								maxUsers: targetPlanCode === "ENTERPRISE" ? -1 : 15,
								maxContacts: targetPlanCode === "ENTERPRISE" ? 25000 : 2500,
								isActive: true,
							})
							.returning();
						plan = createdPlan;
					}

					if (plan) {
						// Update organization's active planId
						await tx
							.update(organizations)
							.set({ planId: plan.id })
							.where(eq(organizations.id, organizationId));

						// Upsert / update subscription record
						const existingSub = await tx.query.subscriptions.findFirst({
							where: eq(subscriptions.organizationId, organizationId),
						});

						const periodEnd = new Date();
						periodEnd.setDate(periodEnd.getDate() + 30);

						if (existingSub) {
							await tx
								.update(subscriptions)
								.set({
									planId: plan.id,
									status: "ACTIVE",
									currentPeriodEnd: periodEnd,
								})
								.where(eq(subscriptions.id, existingSub.id));
						} else {
							await tx.insert(subscriptions).values({
								organizationId,
								planId: plan.id,
								status: "ACTIVE",
								currentPeriodStart: new Date(),
								currentPeriodEnd: periodEnd,
							});
						}
					}
				} else if (
					(eventType === "subscription.cancelled" ||
						eventType === "subscription.halted" ||
						eventType === "subscription.completed") &&
					organizationId
				) {
					const nextStatus =
						eventType === "subscription.halted" ? "PAST_DUE" : "CANCELED";
					await tx
						.update(subscriptions)
						.set({ status: nextStatus })
						.where(eq(subscriptions.organizationId, organizationId));
				}
			});
		} catch (dbError: any) {
			// Idempotency: if duplicate event arrives, composite unique index (gateway, eventId) catches it
			if (
				dbError?.code === "23505" ||
				String(dbError?.message || "").includes("duplicate") ||
				String(dbError?.message || "").includes("unique")
			) {
				return NextResponse.json(
					{
						received: true,
						duplicate: true,
						message: "Duplicate webhook ignored",
					},
					{ status: 200 },
				);
			}
			throw dbError;
		}

		// 4. Immediate Cache & ConfigCat Context Invalidation
		if (organizationId) {
			try {
				revalidateTag(`tenant:${organizationId}`);
				revalidateTag(`tenant-subscription:${organizationId}`);
				revalidateTag(`tenant-entitlements-${organizationId}`);
				revalidatePath("/dashboard");
				revalidatePath("/settings/billing");
				revalidatePath("/upgrade");
			} catch {
				// Revalidation gracefully ignored in non-edge contexts
			}
		}

		return NextResponse.json({ received: true }, { status: 200 });
	} catch (error: any) {
		console.error("[Razorpay Webhook Handler] Error processing event:", error);
		return NextResponse.json(
			{ error: error?.message || "Internal server error" },
			{ status: 500 },
		);
	}
}
