import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock auth before importing appRouter
vi.mock("~/server/auth", () => ({
	auth: vi.fn(),
	handlers: {},
	signIn: vi.fn(),
	signOut: vi.fn(),
}));

// Mock DB
vi.mock("~/server/db", () => ({
	db: {
		select: vi.fn(),
		update: vi.fn(),
		insert: vi.fn(),
		delete: vi.fn(),
		query: {
			organizations: {
				findFirst: vi.fn(),
				findMany: vi.fn(),
			},
			tenantOverrides: {
				findFirst: vi.fn(),
			},
			users: {
				findFirst: vi.fn(),
				findMany: vi.fn(),
			},
			subscriptionPlans: {
				findFirst: vi.fn(),
				findMany: vi.fn(),
			},
			globalSettings: {
				findFirst: vi.fn(),
			},
		},
	},
}));

import { appRouter } from "~/server/api/root";
import { db } from "~/server/db";

describe("SuperAdmin Feature Flag Debug Procedures", () => {
	const mockSuperAdmin = {
		id: "super-1",
		email: "admin@devcrm.io",
		name: "Platform Admin",
		systemRole: "SUPER_ADMIN",
		role: "SUPER_ADMIN",
	};

	const createCaller = (sessionUser = mockSuperAdmin) => {
		return appRouter.createCaller({
			session: {
				user: sessionUser as any,
				expires: new Date(Date.now() + 3600000).toISOString(),
			},
			headers: new Headers(),
			db: db as any,
		});
	};

	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("retrieves resolved feature flag debug state for a tenant with DB overrides", async () => {
		const caller = createCaller();

		(db.query.tenantOverrides.findFirst as any).mockResolvedValueOnce({
			id: "override-1",
			organizationId: "org-123",
			featureOverrides: JSON.stringify({ customDomains: true, marketing: false }),
		});

		(db.query.organizations.findFirst as any).mockResolvedValueOnce({
			id: "org-123",
			name: "Acme Corp",
			planId: "PRO",
		});

		const result = await caller.superadmin.getTenantFeatureDebugState({
			organizationId: "org-123",
		});

		expect(result.organizationId).toBe("org-123");
		expect(result.plan).toBe("PRO");
		expect(result.features).toBeDefined();
		expect(result.features.customDomains?.isEnabled).toBe(true);
		expect(result.features.customDomains?.source).toBe("TENANT_OVERRIDE");
		expect(result.features.marketing?.isEnabled).toBe(false);
		expect(result.features.marketing?.source).toBe("TENANT_OVERRIDE");
		expect(result.features.deals?.isEnabled).toBe(true);
		expect(result.features.deals?.source).toBe("REGISTRY_DEFAULT");
	});

	it("rejects non-superadmin caller from querying tenant feature debug state", async () => {
		const caller = createCaller({
			...mockSuperAdmin,
			systemRole: "USER",
			role: "MEMBER",
		});

		await expect(
			caller.superadmin.getTenantFeatureDebugState({
				organizationId: "org-123",
			}),
		).rejects.toThrow();
	});
});
