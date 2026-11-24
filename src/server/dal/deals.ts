import { TRPCError } from "@trpc/server";
import { and, desc, eq } from "drizzle-orm";
import {
	deals,
	pipelines,
	pipelineStages,
} from "~/server/db/schema";

export async function getDealsForTenant(
	db: any,
	organizationId: string,
	options?: { pipelineId?: string; limit?: number; offset?: number },
) {
	const conditions = [eq(deals.organizationId, organizationId)];

	if (options?.pipelineId) {
		conditions.push(eq(deals.pipelineId, options.pipelineId));
	}

	return db.query.deals.findMany({
		where: and(...conditions),
		orderBy: [desc(deals.createdAt)],
		limit: options?.limit ?? 100,
		offset: options?.offset ?? 0,
		with: {
			company: true,
			contact: true,
			stage: true,
		},
	});
}

export async function getDealById(
	db: any,
	organizationId: string,
	dealId: string,
) {
	const deal = await db.query.deals.findFirst({
		where: and(
			eq(deals.id, dealId),
			eq(deals.organizationId, organizationId),
		),
		with: {
			company: true,
			contact: true,
			stage: true,
			pipeline: true,
		},
	});

	if (!deal) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Deal not found in current organization.",
		});
	}

	return deal;
}

export async function getPipelinesForTenant(
	db: any,
	organizationId: string,
) {
	return db.query.pipelines.findMany({
		where: eq(pipelines.organizationId, organizationId),
		with: {
			stages: {
				orderBy: (stages: any, { asc }: any) => [asc(stages.orderIndex)],
			},
		},
	});
}

export async function getPipelineStagesForTenant(
	db: any,
	organizationId: string,
	pipelineId: string,
) {
	// First verify pipeline belongs to tenant
	const pipeline = await db.query.pipelines.findFirst({
		where: and(
			eq(pipelines.id, pipelineId),
			eq(pipelines.organizationId, organizationId),
		),
	});

	if (!pipeline) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Pipeline not found in current organization.",
		});
	}

	return db.query.pipelineStages.findMany({
		where: eq(pipelineStages.pipelineId, pipelineId),
		orderBy: (stages: any, { asc }: any) => [asc(stages.orderIndex)],
	});
}
