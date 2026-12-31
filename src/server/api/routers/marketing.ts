import { TRPCError } from "@trpc/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
	createTRPCRouter,
	protectedProcedure,
	resolveTenantContext,
} from "~/server/api/trpc";
import {
	adCampaigns,
	crmTasks,
	notifications,
	organizationMembers,
} from "~/server/db/schema";

async function verifyOrgMembership(ctx: any, organizationId: string) {
	if (ctx.session?.user?.systemRole === "SUPER_ADMIN") return true;
	if (ctx.session?.user?.organizationId === organizationId) return true;
	if (ctx.db?.query?.organizationMembers?.findFirst) {
		const member = await ctx.db.query.organizationMembers.findFirst({
			where: and(
				eq(organizationMembers.organizationId, organizationId),
				eq(organizationMembers.userId, ctx.session.user.id),
			),
		});
		if (!member) {
			throw new TRPCError({
				code: "FORBIDDEN",
				message: "You do not have access to this organization.",
			});
		}
	}
	return true;
}

export const marketingRouter = createTRPCRouter({
	// Get all ad campaigns
	getCampaigns: protectedProcedure
		.input(z.object({ organizationId: z.string() }))
		.query(async ({ ctx, input }) => {
			await verifyOrgMembership(ctx, input.organizationId);
			const campaigns = await ctx.db
				.select()
				.from(adCampaigns)
				.where(eq(adCampaigns.organizationId, input.organizationId))
				.orderBy(desc(adCampaigns.createdAt));

			return campaigns.map((c) => {
				const cpl =
					c.conversions > 0
						? (c.spend / c.conversions / 100).toFixed(2)
						: "0.00";
				return {
					...c,
					cpl,
				};
			});
		}),

	createCampaign: protectedProcedure
		.input(
			z.object({
				organizationId: z.string(),
				name: z.string().min(1),
				platform: z.string().min(1),
				spend: z.number().default(0),
				clicks: z.number().default(0),
				impressions: z.number().default(0),
				conversions: z.number().default(0),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await verifyOrgMembership(ctx, input.organizationId);
			const [campaign] = await ctx.db
				.insert(adCampaigns)
				.values(input)
				.returning();
			return campaign;
		}),

	// Get tasks (tenant-isolated)
	getTasks: protectedProcedure
		.input(
			z
				.object({
					organizationId: z.string().optional(),
					status: z
						.enum(["ALL", "PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"])
						.optional(),
				})
				.optional(),
		)
		.query(async ({ ctx, input }) => {
			const tenant = await resolveTenantContext(ctx, input?.organizationId);
			const conditions = [eq(crmTasks.organizationId, tenant.organizationId)];
			if (input?.status && input.status !== "ALL") {
				conditions.push(eq(crmTasks.status, input.status));
			}
			return ctx.db
				.select()
				.from(crmTasks)
				.where(and(...conditions))
				.orderBy(desc(crmTasks.dueDate));
		}),

	createTask: protectedProcedure
		.input(
			z.object({
				organizationId: z.string().optional(),
				dealId: z.string().optional(),
				title: z.string().min(1),
				description: z.string().optional(),
				dueDate: z.date(),
				priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const tenant = await resolveTenantContext(ctx, input.organizationId);
			const [task] = await ctx.db
				.insert(crmTasks)
				.values({
					title: input.title,
					description: input.description,
					dueDate: input.dueDate,
					priority: input.priority,
					dealId: input.dealId,
					organizationId: tenant.organizationId,
					assignedUserId: ctx.session.user.id,
				})
				.returning();
			return task;
		}),

	// Toggle task status (tenant-isolated)
	toggleTaskStatus: protectedProcedure
		.input(
			z.object({
				taskId: z.string(),
				status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"]),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const tenant = await resolveTenantContext(ctx);
			const [updated] = await ctx.db
				.update(crmTasks)
				.set({ status: input.status })
				.where(
					and(
						eq(crmTasks.id, input.taskId),
						eq(crmTasks.organizationId, tenant.organizationId),
					),
				)
				.returning();
			if (!updated) {
				throw new TRPCError({ code: "NOT_FOUND", message: "Task not found" });
			}
			return updated;
		}),

	// Delete task (tenant-isolated)
	deleteTask: protectedProcedure
		.input(z.object({ taskId: z.string() }))
		.mutation(async ({ ctx, input }) => {
			const tenant = await resolveTenantContext(ctx);
			const [deleted] = await ctx.db
				.delete(crmTasks)
				.where(
					and(
						eq(crmTasks.id, input.taskId),
						eq(crmTasks.organizationId, tenant.organizationId),
					),
				)
				.returning({ id: crmTasks.id });
			if (!deleted) {
				throw new TRPCError({ code: "NOT_FOUND", message: "Task not found" });
			}
			return deleted;
		}),
});
