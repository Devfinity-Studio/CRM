import { and, eq, lte } from "drizzle-orm";
import { svix } from "~/lib/svix";
import { organizations, outboxJobs } from "~/server/db/schema";
import { sendTransactionalEmail } from "~/server/notifications/mailer";

// Exponential backoff intervals in seconds: 1m, 5m, 15m, 1h, 4h
export const OUTBOX_BACKOFF_SECONDS = [60, 300, 900, 3600, 14400] as const;

export function computeNextOutboxRetry(
	attempts: number,
	now = new Date(),
): Date {
	const idx = Math.min(
		Math.max(0, attempts - 1),
		OUTBOX_BACKOFF_SECONDS.length - 1,
	);
	const delaySec = OUTBOX_BACKOFF_SECONDS[idx] ?? 14400;
	return new Date(now.getTime() + delaySec * 1000);
}

export async function enqueueOutboxJob(
	db: any,
	input: {
		organizationId: string;
		jobType: "WEBHOOK" | "EMAIL";
		payload: Record<string, unknown>;
		maxAttempts?: number;
	},
) {
	const [job] = await db
		.insert(outboxJobs)
		.values({
			organizationId: input.organizationId,
			jobType: input.jobType,
			payload: input.payload,
			status: "PENDING",
			attempts: 0,
			maxAttempts: input.maxAttempts ?? 5,
			nextRetryAt: new Date(),
		})
		.returning();
	return job;
}

export async function processOutboxBatch(db: any, batchSize = 50) {
	const now = new Date();
	const pendingJobs = await db
		.select()
		.from(outboxJobs)
		.where(
			and(eq(outboxJobs.status, "PENDING"), lte(outboxJobs.nextRetryAt, now)),
		)
		.limit(batchSize);

	let completed = 0;
	let retried = 0;
	let deadLettered = 0;

	for (const job of pendingJobs) {
		await db
			.update(outboxJobs)
			.set({ status: "PROCESSING", updatedAt: new Date() })
			.where(eq(outboxJobs.id, job.id));

		try {
			if (job.jobType === "WEBHOOK") {
				const org = await db.query.organizations.findFirst({
					where: eq(organizations.id, job.organizationId),
				});
				if (org?.svixAppId) {
					const payload = job.payload as {
						eventType?: string;
						data?: Record<string, unknown>;
					};
					await svix.message.create(org.svixAppId, {
						eventType: payload.eventType || "domain.event",
						payload: payload.data || job.payload,
					});
				}
			} else if (job.jobType === "EMAIL") {
				const payload = job.payload as {
					to?: string | null;
					subject?: string;
					body?: string;
					companyId?: string | null;
					targetEntityId?: string | null;
				};
				await sendTransactionalEmail(db, {
					organizationId: job.organizationId,
					to: payload.to,
					subject: payload.subject || "DevCRM Notification",
					body: payload.body || "",
					companyId: payload.companyId,
					targetEntityId: payload.targetEntityId,
				});
			}

			await db
				.update(outboxJobs)
				.set({ status: "COMPLETED", updatedAt: new Date() })
				.where(eq(outboxJobs.id, job.id));
			completed++;
		} catch (err: any) {
			const nextAttempts = (job.attempts || 0) + 1;
			const maxAttempts = job.maxAttempts || 5;
			const isExhausted = nextAttempts >= maxAttempts;

			await db
				.update(outboxJobs)
				.set({
					status: isExhausted ? "DEAD_LETTER" : "PENDING",
					attempts: nextAttempts,
					nextRetryAt: isExhausted
						? job.nextRetryAt
						: computeNextOutboxRetry(nextAttempts, now),
					lastError: err?.message || String(err),
					updatedAt: new Date(),
				})
				.where(eq(outboxJobs.id, job.id));

			if (isExhausted) {
				deadLettered++;
			} else {
				retried++;
			}
		}
	}

	return {
		processed: pendingJobs.length,
		completed,
		retried,
		deadLettered,
	};
}
