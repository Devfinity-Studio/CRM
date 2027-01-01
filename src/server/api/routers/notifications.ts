import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { notifications, organizationMembers } from "~/server/db/schema";

async function resolveOrgId(ctx: {
	db: any;
	impersonatedOrgId?: string | null;
	session: { user: { id: string; organizationId?: string | null } };
}): Promise<string | null> {
	if (ctx.impersonatedOrgId) return ctx.impersonatedOrgId;
	if (ctx.session.user.organizationId) return ctx.session.user.organizationId;
	const member = await ctx.db.query.organizationMembers.findFirst({
		where: eq(organizationMembers.userId, ctx.session.user.id),
	});
	return member?.organizationId ?? null;
}

export const notificationsRouter = createTRPCRouter({
	getNotifications: protectedProcedure.query(async ({ ctx }) => {
		const orgId = await resolveOrgId(ctx);
		if (!orgId) return [];

		return ctx.db.query.notifications.findMany({
			where: and(
				eq(notifications.organizationId, orgId),
				eq(notifications.userId, ctx.session.user.id),
			),
			orderBy: (nots, { desc }) => [desc(nots.createdAt)],
			limit: 50,
		});
	}),

	markAsRead: protectedProcedure
		.input(z.object({ id: z.string() }))
		.mutation(async ({ ctx, input }) => {
			const orgId = await resolveOrgId(ctx);
			if (!orgId) return { success: false };

			await ctx.db
				.update(notifications)
				.set({ isRead: true })
				.where(
					and(
						eq(notifications.id, input.id),
						eq(notifications.userId, ctx.session.user.id),
						eq(notifications.organizationId, orgId),
					),
				);

			return { success: true };
		}),

	markAllAsRead: protectedProcedure.mutation(async ({ ctx }) => {
		const orgId = await resolveOrgId(ctx);
		if (!orgId) return { success: false };

		await ctx.db
			.update(notifications)
			.set({ isRead: true })
			.where(
				and(
					eq(notifications.userId, ctx.session.user.id),
					eq(notifications.organizationId, orgId),
					eq(notifications.isRead, false),
				),
			);

		return { success: true };
	}),
});
