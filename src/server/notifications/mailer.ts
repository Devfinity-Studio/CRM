import { Resend } from "resend";
import { communications } from "~/server/db/schema";

export interface SendEmailInput {
	organizationId: string;
	to?: string | null;
	subject: string;
	body: string;
	companyId?: string | null;
	targetEntityId?: string | null;
	from?: string;
}

/**
 * Sends a transactional email via Resend when RESEND_API_KEY is configured,
 * logs cleanly in dev/test, and persists a communication log entry.
 */
export async function sendTransactionalEmail(
	db: any,
	input: SendEmailInput,
): Promise<{ sent: boolean; providerId?: string; skippedReason?: string }> {
	const apiKey = process.env.RESEND_API_KEY;
	const fromAddress =
		input.from ||
		process.env.RESEND_FROM_EMAIL ||
		"DevCRM <noreply@devfinity.net>";

	let providerId: string | undefined;
	let sent = false;
	let skippedReason: string | undefined;

	if (apiKey && input.to) {
		const resend = new Resend(apiKey);
		const { data, error } = await resend.emails.send({
			from: fromAddress,
			to: input.to,
			subject: input.subject,
			html: input.body,
		});

		if (error) {
			throw new Error(`Resend error: ${error.message}`);
		}
		providerId = data?.id;
		sent = true;
	} else {
		skippedReason = !apiKey
			? "RESEND_API_KEY not configured"
			: "Recipient email missing";
		console.info(
			`[Mailer] Simulated email (${skippedReason}): "${input.subject}"`,
		);
	}

	// Persist communication record
	if (db?.insert) {
		await db.insert(communications).values({
			organizationId: input.organizationId,
			companyId: input.companyId ?? null,
			targetEntityId: input.targetEntityId ?? null,
			type: "EMAIL",
			subject: input.subject,
			body: input.body,
		});
	}

	return { sent, providerId, skippedReason };
}
