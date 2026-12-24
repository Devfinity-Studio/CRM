import { NextResponse } from "next/server";
import { acquireDistributedLock, releaseDistributedLock } from "~/lib/redis";
import { timingSafeCompare } from "~/lib/security/timing-safe";
import { db } from "~/server/db";
import { processOutboxBatch } from "~/server/outbox/outbox";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
	const authHeader = request.headers.get("authorization");
	const cronSecret = process.env.CRON_SECRET;
	const expectedHeader = cronSecret ? `Bearer ${cronSecret}` : null;

	if (!timingSafeCompare(authHeader, expectedHeader)) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	const lockKey = "cron:process-outbox";
	const acquired = await acquireDistributedLock(lockKey, 55);
	if (!acquired) {
		return NextResponse.json(
			{ success: true, skipped: true, reason: "Lock held by concurrent run" },
			{ status: 200 },
		);
	}

	try {
		const deadlineMs = Date.now() + 45_000;
		let totalProcessed = 0;
		let totalCompleted = 0;
		let totalRetried = 0;
		let totalDeadLettered = 0;

		while (Date.now() < deadlineMs) {
			const batch = await processOutboxBatch(db, 50);
			totalProcessed += batch.processed;
			totalCompleted += batch.completed;
			totalRetried += batch.retried;
			totalDeadLettered += batch.deadLettered;

			if (batch.processed < 50) {
				break;
			}
		}

		return NextResponse.json({
			success: true,
			processed: totalProcessed,
			completed: totalCompleted,
			retried: totalRetried,
			deadLettered: totalDeadLettered,
		});
	} catch (error) {
		console.error("[Outbox Cron] Error processing outbox:", error);
		return NextResponse.json(
			{ error: "Internal Server Error" },
			{ status: 500 },
		);
	} finally {
		await releaseDistributedLock(lockKey);
	}
}

export async function GET(request: Request) {
	return POST(request);
}
