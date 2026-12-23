import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "~/lib/redis";
import { timingSafeCompare } from "~/lib/security/timing-safe";
import { db } from "~/server/db";
import { adCampaigns, contacts, organizations } from "~/server/db/schema";

const adWebhookSchema = z.object({
	campaignId: z.string().min(1, "Campaign ID is required"),
	leadName: z.string().min(1, "Lead name is required"),
	leadEmail: z.string().email("Valid lead email is required"),
	leadPhone: z.string().optional(),
});

export async function POST(request: Request) {
	try {
		const ip = getClientIp(request.headers);
		const ipLimit = await checkRateLimit(ip, {
			prefix: "ads-ip",
			maxRequests: 60,
			windowMs: 60_000,
			windowLabel: "1 m",
		});
		if (!ipLimit.success) {
			return NextResponse.json(
				{ error: "Rate limit exceeded" },
				{ status: 429 },
			);
		}

		const adSecret = request.headers.get("x-ad-secret");
		const expectedSecret = process.env.AD_WEBHOOK_SECRET;

		if (process.env.NODE_ENV === "production") {
			if (!timingSafeCompare(adSecret, expectedSecret)) {
				return NextResponse.json(
					{ error: "Unauthorized: Invalid ad webhook secret" },
					{ status: 401 },
				);
			}
		} else if (expectedSecret && !timingSafeCompare(adSecret, expectedSecret)) {
			return NextResponse.json(
				{ error: "Unauthorized: Invalid ad webhook secret" },
				{ status: 401 },
			);
		}

		const body = await request.json();
		const parseResult = adWebhookSchema.safeParse(body);
		if (!parseResult.success) {
			return NextResponse.json(
				{
					error: "Validation failed",
					details: parseResult.error.flatten().fieldErrors,
				},
				{ status: 400 },
			);
		}

		const { campaignId, leadName, leadEmail, leadPhone } = parseResult.data;

		const campaign = await db.query.adCampaigns.findFirst({
			where: eq(adCampaigns.id, campaignId),
		});

		if (!campaign) {
			return NextResponse.json(
				{ error: "Campaign not found" },
				{ status: 404 },
			);
		}

		const org = await db.query.organizations.findFirst({
			where: eq(organizations.id, campaign.organizationId),
		});
		if (!org || !org.isActive) {
			return NextResponse.json(
				{ error: "TENANT_SUSPENDED: Organization is inactive or suspended" },
				{ status: 403 },
			);
		}

		const parts = leadName.trim().split(" ");
		const [newContact] = await db
			.insert(contacts)
			.values({
				organizationId: campaign.organizationId,
				firstName: parts[0] || leadName,
				lastName: parts.slice(1).join(" "),
				email: leadEmail,
				phone: leadPhone || null,
				adCampaignId: campaign.id,
			})
			.returning();

		if (!newContact) {
			return NextResponse.json(
				{ error: "Failed to create contact" },
				{ status: 500 },
			);
		}

		// Increment conversions on campaign
		await db
			.update(adCampaigns)
			.set({ conversions: (campaign.conversions || 0) + 1 })
			.where(eq(adCampaigns.id, campaign.id));

		return NextResponse.json({ success: true, contactId: newContact.id });
	} catch (error) {
		console.error("Ad webhook error:", error);
		return NextResponse.json(
			{ error: "Internal Server Error" },
			{ status: 500 },
		);
	}
}
