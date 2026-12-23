import { z } from "zod";

export const ORG_ROLES = ["OWNER", "ADMIN", "MEMBER", "VIEWER"] as const;
export type OrgRole = (typeof ORG_ROLES)[number];

export const PERMISSION_KEYS = [
	"deals:read",
	"deals:write",
	"contacts:read",
	"contacts:write",
	"invoices:read",
	"invoices:write",
	"settings:manage",
	"members:manage",
	"billing:manage",
	"api_keys:manage",
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];

export const permissionsMatrixSchema = z.object({
	OWNER: z.array(z.enum(PERMISSION_KEYS)),
	ADMIN: z.array(z.enum(PERMISSION_KEYS)),
	MEMBER: z.array(z.enum(PERMISSION_KEYS)),
	VIEWER: z.array(z.enum(PERMISSION_KEYS)),
});

export const DEFAULT_ROLE_PERMISSIONS: Record<
	OrgRole,
	readonly PermissionKey[]
> = permissionsMatrixSchema.parse({
	OWNER: [...PERMISSION_KEYS],
	ADMIN: [
		"deals:read",
		"deals:write",
		"contacts:read",
		"contacts:write",
		"invoices:read",
		"invoices:write",
		"settings:manage",
		"members:manage",
		"api_keys:manage",
	],
	MEMBER: [
		"deals:read",
		"deals:write",
		"contacts:read",
		"contacts:write",
		"invoices:read",
		"invoices:write",
	],
	VIEWER: ["deals:read", "contacts:read", "invoices:read"],
});
