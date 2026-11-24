import { TRPCError } from "@trpc/server";
import { resolveTenantContext } from "~/server/api/trpc";

export type OrgRole = "OWNER" | "ADMIN" | "MEMBER" | "VIEWER" | "SUPER_ADMIN";

export interface TenantSessionContext {
	organizationId: string;
	role: string;
	isOwner: boolean;
	isAdmin: boolean;
}

/**
 * Resolves the authenticated tenant context, preventing client-side spoofing.
 */
export async function resolveTenantSession(
	ctx: any,
	requestedOrgId?: string | null,
): Promise<TenantSessionContext> {
	if (!ctx?.session?.user) {
		throw new TRPCError({
			code: "UNAUTHORIZED",
			message: "Authentication required to access tenant resources.",
		});
	}

	return resolveTenantContext(ctx, requestedOrgId);
}

/**
 * Asserts that the authenticated user possesses one of the allowed roles within the target tenant.
 */
export function assertTenantRole(
	tenant: TenantSessionContext,
	allowedRoles: OrgRole[],
	action = "perform this action",
): void {
	if (tenant.role === "SUPER_ADMIN") {
		return;
	}

	if (!allowedRoles.includes(tenant.role as OrgRole)) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: `Insufficient tenant permissions to ${action}. Required: [${allowedRoles.join(", ")}]. Current: ${tenant.role}`,
		});
	}
}

/**
 * Convenience assertion requiring tenant administrative privileges (OWNER or ADMIN).
 */
export function assertTenantAdmin(
	tenant: TenantSessionContext,
	action = "perform administrative changes",
): void {
	if (!tenant.isAdmin) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: `Administrator or Owner privileges required to ${action}.`,
		});
	}
}

/**
 * Convenience assertion requiring tenant owner privileges.
 */
export function assertTenantOwner(
	tenant: TenantSessionContext,
	action = "perform ownership-level operations",
): void {
	if (!tenant.isOwner) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: `Organization Owner privileges required to ${action}.`,
		});
	}
}
