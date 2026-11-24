import { TRPCError } from "@trpc/server";
import { and, desc, eq } from "drizzle-orm";
import { organizationMembers, users } from "~/server/db/schema";

export async function getTenantMembers(
	db: any,
	organizationId: string,
) {
	const members = await db.query.organizationMembers.findMany({
		where: eq(organizationMembers.organizationId, organizationId),
		orderBy: [desc(organizationMembers.createdAt)],
		with: {
			user: true,
		},
	});

	return members.map((m: any) => ({
		id: m.id,
		organizationId: m.organizationId,
		userId: m.userId,
		role: m.role,
		permissions: m.permissions,
		createdAt: m.createdAt,
		user: m.user
			? {
					id: m.user.id,
					name: m.user.name,
					email: m.user.email,
					image: m.user.image,
					phone: m.user.phone,
					systemRole: m.user.systemRole,
					isActive: m.user.isActive,
				}
			: null,
	}));
}

export async function getTenantMember(
	db: any,
	organizationId: string,
	userId: string,
) {
	const member = await db.query.organizationMembers.findFirst({
		where: and(
			eq(organizationMembers.organizationId, organizationId),
			eq(organizationMembers.userId, userId),
		),
		with: {
			user: true,
		},
	});

	if (!member) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Member not found in current organization.",
		});
	}

	return member;
}
