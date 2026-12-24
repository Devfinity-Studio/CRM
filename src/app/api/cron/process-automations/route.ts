import { addDays, isPast } from "date-fns";
import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { NextResponse } from "next/server";
import { acquireDistributedLock, releaseDistributedLock } from "@/lib/redis";
import { timingSafeCompare } from "@/lib/security/timing-safe";
import { db } from "@/server/db";
import {
	automationLogs,
	automationRules,
	invoices,
	notifications,
	organizationMembers,
	quotes,
} from "@/server/db/schema";
import { enqueueOutboxJob } from "@/server/outbox/outbox";

const BATCH_SIZE = 100;
const SOFT_DEADLINE_MS = 45_000;

export async function POST(request: Request) {
	const authHeader = request.headers.get("authorization");
	const cronSecret = process.env.CRON_SECRET;
	const expectedHeader = cronSecret ? `Bearer ${cronSecret}` : null;
	if (!timingSafeCompare(authHeader, expectedHeader)) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const lockKey = "cron:process-automations";
	const acquired = await acquireDistributedLock(lockKey, 55);
	if (!acquired) {
		return NextResponse.json(
			{ success: true, skipped: true, reason: "Lock held by concurrent run" },
			{ status: 200 },
		);
	}

	const deadline = Date.now() + SOFT_DEADLINE_MS;

	try {
		const rules = await db.query.automationRules.findMany({
			where: eq(automationRules.isActive, true),
		});

		let processedCount = 0;

		for (const rule of rules) {
			if (Date.now() >= deadline) break;

			if (rule.triggerType === "INVOICE_DUE") {
				let offset = 0;
				while (Date.now() < deadline) {
					// LEFT JOIN automationLogs to eliminate N+1 queries
					const batch = await db
						.select({ invoice: invoices })
						.from(invoices)
						.leftJoin(
							automationLogs,
							and(
								eq(automationLogs.ruleId, rule.id),
								eq(automationLogs.targetEntityId, invoices.id),
							),
						)
						.where(
							and(
								eq(invoices.organizationId, rule.organizationId),
								ne(invoices.status, "PAID"),
								ne(invoices.status, "DRAFT"),
								isNull(automationLogs.id),
							),
						)
						.limit(BATCH_SIZE)
						.offset(offset);

					if (batch.length === 0) break;

					for (const { invoice: inv } of batch) {
						if (Date.now() >= deadline) break;
						if (!inv.dueDate) continue;

						const targetDate = addDays(inv.dueDate, rule.daysOffset);
						if (isPast(targetDate)) {
							await executeAction(
								rule,
								inv.id,
								rule.organizationId,
								inv.companyId,
								inv.contactEmail,
								`Invoice #${inv.invoiceNumber} is due.`,
							);
							processedCount++;
						}
					}

					if (batch.length < BATCH_SIZE) break;
					offset += BATCH_SIZE;
				}
			} else if (rule.triggerType === "QUOTE_SENT") {
				let offset = 0;
				while (Date.now() < deadline) {
					const batch = await db
						.select({ quote: quotes })
						.from(quotes)
						.leftJoin(
							automationLogs,
							and(
								eq(automationLogs.ruleId, rule.id),
								eq(automationLogs.targetEntityId, quotes.id),
							),
						)
						.where(
							and(
								eq(quotes.organizationId, rule.organizationId),
								eq(quotes.status, "SENT"),
								isNull(automationLogs.id),
							),
						)
						.limit(BATCH_SIZE)
						.offset(offset);

					if (batch.length === 0) break;

					for (const { quote: q } of batch) {
						if (Date.now() >= deadline) break;
						const targetDate = addDays(q.createdAt, rule.daysOffset);
						if (isPast(targetDate)) {
							await executeAction(
								rule,
								q.id,
								rule.organizationId,
								q.companyId,
								q.contactEmail,
								`Quote #${q.quoteNumber} follow-up.`,
							);
							processedCount++;
						}
					}

					if (batch.length < BATCH_SIZE) break;
					offset += BATCH_SIZE;
				}
			}
		}

		return NextResponse.json({
			success: true,
			processedCount,
			timedOut: Date.now() >= deadline,
		});
	} catch (error) {
		console.error("Cron automation error:", error);
		return NextResponse.json(
			{ error: "Internal Server Error" },
			{ status: 500 },
		);
	} finally {
		await releaseDistributedLock(lockKey);
	}
}

async function executeAction(
	rule: typeof automationRules.$inferSelect,
	entityId: string,
	orgId: string,
	companyId: string | null,
	contactEmail: string | null,
	defaultMessage: string,
) {
	const actionPayload = (rule.actionPayload as Record<string, any>) || {};

	if (rule.actionType === "SEND_EMAIL") {
		await enqueueOutboxJob(db, {
			organizationId: orgId,
			jobType: "EMAIL",
			payload: {
				to: actionPayload.to || contactEmail || null,
				subject: actionPayload.subject || `Follow-up: ${rule.name}`,
				body: actionPayload.body || defaultMessage,
				companyId,
				targetEntityId: entityId,
			},
		});
	} else if (rule.actionType === "INTERNAL_ALERT") {
		const ownerOrAdmin = await db.query.organizationMembers.findFirst({
			where: and(
				eq(organizationMembers.organizationId, orgId),
				inArray(organizationMembers.role, ["OWNER", "ADMIN"]),
			),
		});
		if (ownerOrAdmin) {
			await db.insert(notifications).values({
				organizationId: orgId,
				userId: ownerOrAdmin.userId,
				title: `Automation Alert: ${rule.name}`,
				message: defaultMessage,
				link: null,
			});
		}
	}

	await db.insert(automationLogs).values({
		organizationId: orgId,
		ruleId: rule.id,
		targetEntityId: entityId,
	});
}

export async function GET(request: Request) {
	return POST(request);
}
