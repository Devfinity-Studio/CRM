import crypto from "crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
	mockAuth,
	mockHandlePlatformBillingWebhook,
	mockDb,
	mockGetMaintenanceMode,
	mockSetMaintenanceMode,
} = vi.hoisted(() => ({
	mockAuth: vi.fn(),
	mockHandlePlatformBillingWebhook: vi.fn(),
	mockGetMaintenanceMode: vi.fn(),
	mockSetMaintenanceMode: vi.fn(),
	mockDb: {
		query: {
			users: { findMany: vi.fn() },
			organizations: { findFirst: vi.fn() },
			organizationMembers: { findFirst: vi.fn() },
			apiKeys: { findFirst: vi.fn() },
			adCampaigns: { findFirst: vi.fn() },
			automationRules: { findMany: vi.fn() },
		},
		insert: vi.fn(),
		update: vi.fn(),
		delete: vi.fn(),
	},
}));

vi.mock("~/server/auth", () => ({
	auth: mockAuth,
	handlers: {},
	signIn: vi.fn(),
	signOut: vi.fn(),
}));

vi.mock("~/server/db", () => ({
	db: mockDb,
}));

vi.mock("@/server/db", () => ({
	db: mockDb,
}));

vi.mock("~/server/api/services/platform-billing", () => ({
	handlePlatformBillingWebhook: mockHandlePlatformBillingWebhook,
}));

vi.mock("next/cache", () => ({
	revalidateTag: vi.fn(),
	revalidatePath: vi.fn(),
}));

import { POST as cronPost } from "~/app/api/cron/process-automations/route";
import { POST as leadsPost } from "~/app/api/leads/route";
import { POST as adsPost } from "~/app/api/webhooks/ads/route";
import { POST as dodoPost } from "~/app/api/webhooks/dodo/route";
import {
	checkRateLimit,
	getMaintenanceMode,
	resetDevRateLimitStore,
	setMaintenanceMode,
} from "~/lib/redis";
import { timingSafeCompare } from "~/lib/security/timing-safe";
import { appRouter } from "~/server/api/root";
import {
	createTRPCContext,
	createTRPCRouter,
	tenantProcedure,
} from "~/server/api/trpc";

describe("Phase 64: Security Hardening & Runtime Guardrails", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		resetDevRateLimitStore();
		process.env.CRON_SECRET = "cron_super_secret_key";
		process.env.AD_WEBHOOK_SECRET = "ad_webhook_secret_key";
		Reflect.deleteProperty(process.env, "DODO_PAYMENTS_WEBHOOK_KEY");
	});

	describe("1. Timing-Safe Secret Verification", () => {
		it("timingSafeCompare returns true only for identical non-empty strings", () => {
			expect(timingSafeCompare("secret-123", "secret-123")).toBe(true);
			expect(timingSafeCompare("secret-123", "secret-124")).toBe(false);
			expect(timingSafeCompare("short", "much-longer-secret")).toBe(false);
			expect(timingSafeCompare(null, "secret")).toBe(false);
			expect(timingSafeCompare("secret", undefined)).toBe(false);
		});

		it("rejects cron requests with invalid CRON_SECRET and accepts valid secret", async () => {
			const badReq = new Request(
				"http://localhost/api/cron/process-automations",
				{
					method: "POST",
					headers: { authorization: "Bearer wrong_secret" },
				},
			);
			const badRes = await cronPost(badReq);
			expect(badRes.status).toBe(401);

			mockDb.query.automationRules.findMany.mockResolvedValue([]);
			const goodReq = new Request(
				"http://localhost/api/cron/process-automations",
				{
					method: "POST",
					headers: { authorization: "Bearer cron_super_secret_key" },
				},
			);
			const goodRes = await cronPost(goodReq);
			expect(goodRes.status).toBe(200);
		});

		it("rejects ad webhook requests with invalid x-ad-secret", async () => {
			const req = new Request("http://localhost/api/webhooks/ads", {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-ad-secret": "wrong_ad_secret",
				},
				body: JSON.stringify({
					campaignId: "camp-1",
					leadName: "Jane Doe",
					leadEmail: "jane@example.com",
				}),
			});
			const res = await adsPost(req);
			expect(res.status).toBe(401);
		});
	});

	describe("2. Atomic Dodo Webhook Idempotency", () => {
		it("returns 200 duplicate:true BEFORE calling handlePlatformBillingWebhook when claim returns empty", async () => {
			mockDb.insert.mockReturnValue({
				values: vi.fn().mockReturnValue({
					onConflictDoNothing: vi.fn().mockReturnValue({
						returning: vi.fn().mockResolvedValue([]),
					}),
				}),
			});

			const req = new NextRequest("http://localhost/api/webhooks/dodo", {
				method: "POST",
				headers: {
					"webhook-id": "wh_evt_duplicate_1",
					"content-type": "application/json",
				},
				body: JSON.stringify({
					type: "subscription.active",
					data: { metadata: { organizationId: "org-1" } },
				}),
			});

			const res = await dodoPost(req);
			const json = (await res.json()) as { duplicate?: boolean };

			expect(res.status).toBe(200);
			expect(json.duplicate).toBe(true);
			expect(mockHandlePlatformBillingWebhook).not.toHaveBeenCalled();
		});

		it("releases claim if handlePlatformBillingWebhook throws so retries succeed", async () => {
			mockDb.insert.mockReturnValue({
				values: vi.fn().mockReturnValue({
					onConflictDoNothing: vi.fn().mockReturnValue({
						returning: vi.fn().mockResolvedValue([{ id: "claim-123" }]),
					}),
				}),
			});
			const mockDeleteWhere = vi.fn().mockResolvedValue([]);
			mockDb.delete.mockReturnValue({ where: mockDeleteWhere });
			mockHandlePlatformBillingWebhook.mockRejectedValue(
				new Error("Transient DB error"),
			);

			const req = new NextRequest("http://localhost/api/webhooks/dodo", {
				method: "POST",
				headers: {
					"webhook-id": "wh_evt_fail_1",
					"content-type": "application/json",
				},
				body: JSON.stringify({
					type: "subscription.active",
					data: { metadata: { organizationId: "org-1" } },
				}),
			});

			const res = await dodoPost(req);
			expect(res.status).toBe(500);
			expect(mockDb.delete).toHaveBeenCalled();
		});
	});

	describe("3. Tenant Suspension & API Key Expiration / Scoping", () => {
		it("blocks suspended organizations in /api/leads with 403 TENANT_SUSPENDED", async () => {
			mockDb.query.apiKeys.findFirst.mockResolvedValue({
				id: "key-1",
				organizationId: "org-suspended",
				scopes: ["leads:write"],
				expiresAt: null,
			});
			mockDb.query.organizations.findFirst.mockResolvedValue({
				id: "org-suspended",
				isActive: false,
			});

			const req = new Request("http://localhost/api/leads", {
				method: "POST",
				headers: {
					"x-api-key": "devcrm_valid_key",
					"content-type": "application/json",
				},
				body: JSON.stringify({
					firstName: "Alice",
					email: "alice@example.com",
				}),
			});

			const res = await leadsPost(req);
			const json = (await res.json()) as { error?: string };
			expect(res.status).toBe(403);
			expect(json.error).toContain("TENANT_SUSPENDED");
		});

		it("rejects expired API keys with 401 and under-scoped API keys with 403", async () => {
			// Expired key
			mockDb.query.apiKeys.findFirst.mockResolvedValueOnce({
				id: "key-expired",
				organizationId: "org-1",
				scopes: ["leads:write"],
				expiresAt: new Date(Date.now() - 60_000),
			});

			const expiredReq = new Request("http://localhost/api/leads", {
				method: "POST",
				headers: {
					"x-api-key": "devcrm_expired",
					"content-type": "application/json",
				},
				body: JSON.stringify({ firstName: "Bob", email: "bob@example.com" }),
			});
			const expiredRes = await leadsPost(expiredReq);
			expect(expiredRes.status).toBe(401);

			// Under-scoped key
			mockDb.query.apiKeys.findFirst.mockResolvedValueOnce({
				id: "key-readonly",
				organizationId: "org-1",
				scopes: ["contacts:read"],
				expiresAt: new Date(Date.now() + 60_000),
			});

			const scopedReq = new Request("http://localhost/api/leads", {
				method: "POST",
				headers: {
					"x-api-key": "devcrm_readonly",
					"content-type": "application/json",
				},
				body: JSON.stringify({ firstName: "Bob", email: "bob@example.com" }),
			});
			const scopedRes = await leadsPost(scopedReq);
			expect(scopedRes.status).toBe(403);
		});

		it("rejects expired API keys during tRPC context creation", async () => {
			mockAuth.mockResolvedValue(null);
			mockDb.query.apiKeys.findFirst.mockResolvedValue({
				id: "key-expired",
				organizationId: "org-1",
				scopes: ["contacts:read"],
				expiresAt: new Date(Date.now() - 10_000),
				user: { id: "u-1", email: "u@e.com", name: "U", systemRole: "USER" },
			});

			const ctx = await createTRPCContext({
				headers: new Headers({ "x-api-key": "devcrm_expired_key" }),
			});
			expect(ctx.session).toBeNull();
		});

		it("blocks suspended org in tenantProcedure unless SuperAdmin impersonation is active", async () => {
			mockDb.query.organizationMembers.findFirst.mockResolvedValue({
				organizationId: "org-suspended",
				userId: "user-1",
				role: "OWNER",
			});
			mockDb.query.organizations.findFirst.mockResolvedValue({
				id: "org-suspended",
				name: "Suspended Org",
				slug: "suspended",
				isActive: false,
			});

			const testTenantRouter = createTRPCRouter({
				ping: tenantProcedure.query(({ ctx }) => ctx.tenant),
			});

			const regularCaller = testTenantRouter.createCaller({
				session: {
					user: {
						id: "user-1",
						email: "user@org.com",
						name: "User",
						systemRole: "USER",
						organizationId: "org-suspended",
					},
					expires: new Date(Date.now() + 60_000).toISOString(),
				},
				db: mockDb as any,
				headers: new Headers(),
			});

			await expect(regularCaller.ping()).rejects.toThrow(/TENANT_SUSPENDED/);

			const impersonatedCaller = testTenantRouter.createCaller({
				session: {
					user: {
						id: "admin-1",
						email: "admin@devcrm.io",
						name: "Super Admin",
						systemRole: "SUPER_ADMIN",
						organizationId: "org-suspended",
					},
					expires: new Date(Date.now() + 60_000).toISOString(),
				},
				db: mockDb as any,
				headers: new Headers(),
				impersonatedOrgId: "org-suspended",
			});

			await expect(impersonatedCaller.ping()).resolves.toMatchObject({
				id: "org-suspended",
			});
		});
	});

	describe("4. Maintenance Mode & Sliding-Window Rate Limiting", () => {
		it("blocks non-SUPER_ADMIN in protectedProcedure during maintenance mode while allowing SUPER_ADMIN", async () => {
			await setMaintenanceMode(true);
			expect(await getMaintenanceMode()).toBe(true);

			const userCaller = appRouter.createCaller({
				session: {
					user: {
						id: "user-1",
						email: "u@e.com",
						name: "U",
						systemRole: "USER",
						organizationId: "org-1",
					},
					expires: new Date(Date.now() + 60_000).toISOString(),
				},
				db: mockDb as any,
				headers: new Headers(),
				maintenanceMode: true,
			});

			await expect(userCaller.apiKeys.list()).rejects.toThrow(
				/MAINTENANCE_MODE/,
			);

			mockDb.query.users.findMany = vi.fn().mockResolvedValue([]);
			const adminCaller = appRouter.createCaller({
				session: {
					user: {
						id: "admin-1",
						email: "admin@devcrm.io",
						name: "Admin",
						systemRole: "SUPER_ADMIN",
						organizationId: "org-1",
					},
					expires: new Date(Date.now() + 60_000).toISOString(),
				},
				db: mockDb as any,
				headers: new Headers(),
				maintenanceMode: true,
			});

			await expect(adminCaller.superadmin.getUsers()).resolves.toEqual([]);
		});

		it("enforces sliding-window rate limit and returns success:false after threshold", async () => {
			const cfg = {
				prefix: "test-rl",
				maxRequests: 2,
				windowMs: 60_000,
				windowLabel: "1 m" as const,
			};
			expect((await checkRateLimit("1.2.3.4", cfg)).success).toBe(true);
			expect((await checkRateLimit("1.2.3.4", cfg)).success).toBe(true);
			expect((await checkRateLimit("1.2.3.4", cfg)).success).toBe(false);
		});
	});
});
