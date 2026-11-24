import { TRPCError } from "@trpc/server";
import { and, desc, eq } from "drizzle-orm";
import { automationLogs, automationRules } from "~/server/db/schema";

export async function getAutomationRulesForTenant(
	db: any,
	organizationId: string,
) {
	return db.query.automationRules.findMany({
		where: eq(automationRules.organizationId, organizationId),
		orderBy: [desc(automationRules.createdAt)],
	});
}

export async function getAutomationRuleById(
	db: any,
	organizationId: string,
	ruleId: string,
) {
	const rule = await db.query.automationRules.findFirst({
		where: and(
			eq(automationRules.id, ruleId),
			eq(automationRules.organizationId, organizationId),
		),
	});

	if (!rule) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Automation rule not found in current organization.",
		});
	}

	return rule;
}

export async function getAutomationLogsForTenant(
	db: any,
	organizationId: string,
	options?: { limit?: number; offset?: number },
) {
	return db.query.automationLogs.findMany({
		where: eq(automationLogs.organizationId, organizationId),
		orderBy: [desc(automationLogs.executedAt)],
		limit: options?.limit ?? 50,
		offset: options?.offset ?? 0,
		with: {
			rule: true,
		},
	});
}
