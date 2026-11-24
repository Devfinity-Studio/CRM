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
		query: {
			users: { findMany: vi.fn() },
			organizations: { findMany: vi.fn() },
		},
	},
}));

import { appRouter } from "~/server/api/root";
import { db } from "~/server/db";

describe("SuperAdmin Attribution & Growth Procedure", () => {
	const mockSuperAdmin = {
		id: "superadmin-test-1",
		email: "admin@devcrm.io",
		name: "Super Admin",
		systemRole: "SUPER_ADMIN" as const,
		organizationId: "org-super",
	};

	const mockRegularUser = {
		id: "regular-user-1",
		email: "user@devcrm.io",
		name: "Standard User",
		systemRole: "USER" as const,
		organizationId: "org-standard",
	};

	const createCaller = appRouter.createCaller;

	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("calculates total signups, paid conversions, and conversion rate grouped by feature and vertical", async () => {
		const mockAttributions = [
			{ id: "attr-1", organizationId: "org-1", feature: "invoicing", vertical: "tech-agencies" },
			{ id: "attr-2", organizationId: "org-2", feature: "invoicing", vertical: "tech-agencies" },
			{ id: "attr-3", organizationId: "org-3", feature: "quotes", vertical: "consultancies" },
			{ id: "attr-4", organizationId: "org-4", feature: "deals", vertical: "saas-startups" },
		];

		const mockOrganizations = [
			{ id: "org-1", planId: "PRO" },
			{ id: "org-2", planId: "FREE" },
			{ id: "org-3", planId: "PRO" },
			{ id: "org-4", planId: "FREE" },
		];

		const mockSubscriptions = [
			{ id: "sub-1", organizationId: "org-1", planId: "plan-pro-id", status: "ACTIVE" },
			{ id: "sub-2", organizationId: "org-2", planId: "plan-free-id", status: "ACTIVE" },
			{ id: "sub-3", organizationId: "org-3", planId: "plan-pro-id", status: "ACTIVE" },
			{ id: "sub-4", organizationId: "org-4", planId: "plan-free-id", status: "ACTIVE" },
		];

		const mockPlans = [
			{ id: "plan-pro-id", code: "PRO", name: "Pro Plan" },
			{ id: "plan-free-id", code: "FREE", name: "Free Plan" },
		];

		let callIndex = 0;
		// biome-ignore lint/suspicious/noExplicitAny: test mock
		(db.select as any).mockImplementation(() => ({
			from: vi.fn(() => {
				callIndex++;
				if (callIndex === 1) return Promise.resolve(mockAttributions);
				if (callIndex === 2) return Promise.resolve(mockOrganizations);
				if (callIndex === 3) return Promise.resolve(mockSubscriptions);
				if (callIndex === 4) return Promise.resolve(mockPlans);
				return Promise.resolve([]);
			}),
		}));

		const caller = createCaller({
			session: {
				user: mockSuperAdmin,
				expires: new Date(Date.now() + 86400000).toISOString(),
			},
			db,
			headers: new Headers(),
		});

		const metrics = await caller.superadmin.getAttributionMetrics();

		expect(metrics.totalSignups).toBe(4);
		expect(metrics.totalPaid).toBe(2);
		expect(metrics.conversionRatePercent).toBe(50); // 2 out of 4 = 50.0%

		// Feature grouping
		expect(metrics.byFeature.invoicing).toEqual({ total: 2, paid: 1 });
		expect(metrics.byFeature.quotes).toEqual({ total: 1, paid: 1 });
		expect(metrics.byFeature.deals).toEqual({ total: 1, paid: 0 });

		// Vertical grouping
		expect(metrics.byVertical["tech-agencies"]).toEqual({ total: 2, paid: 1 });
		expect(metrics.byVertical.consultancies).toEqual({ total: 1, paid: 1 });

		// Top solutions ranking
		expect(metrics.topSolutions.length).toBeGreaterThan(0);
		expect(metrics.topSolutions[0]?.feature).toBe("invoicing");
		expect(metrics.topSolutions[0]?.vertical).toBe("tech-agencies");
	});

	it("rejects non-superadmin caller from accessing attribution metrics", async () => {
		const caller = createCaller({
			session: {
				user: mockRegularUser,
				expires: new Date(Date.now() + 86400000).toISOString(),
			},
			db,
			headers: new Headers(),
		});

		await expect(caller.superadmin.getAttributionMetrics()).rejects.toThrow(
			/Super Admin privileges required/,
		);
	});
});
