import { db } from "~/server/db";
import { enqueueOutboxJob } from "~/server/outbox/outbox";

export async function dispatchWebhook(
	orgId: string,
	eventType: string,
	payload: any,
) {
	try {
		await enqueueOutboxJob(db, {
			organizationId: orgId,
			jobType: "WEBHOOK",
			payload: {
				eventType,
				data: payload,
			},
		});
	} catch (error) {
		console.error(
			`[Webhooks] Failed to enqueue ${eventType} for org ${orgId}:`,
			error,
		);
	}
}
