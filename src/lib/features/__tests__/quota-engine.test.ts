import { beforeEach, describe, expect, it, vi } from "vitest";
import { PLAN_TIERS } from "~/config/plans";
import { assertTenantQuota, requireTenantQuota } from "~/server/api/services/quota-engine";

describe("Concurrency-Safe Quota & Entitlement Engine", () => {
	const mockOrgId = "org-quota-test-1";

	let mockDb: any;
	let executedSql: string[];

	beforeEach(() => {
		executedSql = [];

		mockDb = {
			execute: vi.fn((sqlObj) => {
				executedSql.push(String(sqlObj?.queryChunks?.[0] || sqlObj));
				return Promise.resolve([]);
			}),
			transaction: vi.fn(async (cb) => {
				return cb(mockDb);
			}),
			query: {
				tenantOverrides: {
					findFirst: vi.fn().mockResolvedValue(null),
				},
				subscriptions: {
					findFirst: vi.fn().mockResolvedValue({
						organizationId: mockOrgId,
						status: "ACTIVE",
						plan: {
							code: "FREE",
							name: "Free Starter Tier",
						},
					}),
				},
				organizations: {
					findFirst: vi.fn().mockResolvedValue({
						id: mockOrgId,
						planId: "FREE",
					}),
				},
			},
			select: vi.fn(() => ({
				from: vi.fn(() => ({
					where: vi.fn().mockResolvedValue([{ count: 2 }]),
				})),
			})),
		};
	});

	it("evaluates default Free plan limits and allows actions when under limit", async () => {
		const res = await assertTenantQuota(mockDb, mockOrgId, "maxEmployees");

		expect(res.allowed).toBe(true);
		expect(res.currentUsage).toBe(2);
		expect(res.limit).toBe(PLAN_TIERS.FREE!.quotas.maxEmployees);
		expect(res.remaining).toBe(PLAN_TIERS.FREE!.quotas.maxEmployees - 2);
		expect(res.planCode).toBe("FREE");
		expect(res.isUnlimited).toBe(false);

		// Advisory lock was invoked
		expect(mockDb.execute).toHaveBeenCalled();
	});

	it("blocks actions when tenant has reached plan quota ceiling", async () => {
		// Mock current usage at 10 (Free tier limit is 10)
		mockDb.select = vi.fn(() => ({
			from: vi.fn(() => ({
				where: vi.fn().mockResolvedValue([{ count: 10 }]),
			})),
		}));

		const res = await assertTenantQuota(mockDb, mockOrgId, "monthlyInvoices");

		expect(res.allowed).toBe(false);
		expect(res.currentUsage).toBe(10);
		expect(res.limit).toBe(10);
		expect(res.remaining).toBe(0);
	});

	it("respects SuperAdmin quotaOverrides over default plan limits", async () => {
		// SuperAdmin granted 50 monthly invoices override
		mockDb.query.tenantOverrides.findFirst.mockResolvedValue({
			organizationId: mockOrgId,
			quotaOverrides: JSON.stringify({ monthlyInvoices: 50 }),
		});

		mockDb.select = vi.fn(() => ({
			from: vi.fn(() => ({
				where: vi.fn().mockResolvedValue([{ count: 15 }]),
			})),
		}));

		const res = await assertTenantQuota(mockDb, mockOrgId, "monthlyInvoices");

		expect(res.allowed).toBe(true);
		expect(res.currentUsage).toBe(15);
		expect(res.limit).toBe(50);
		expect(res.remaining).toBe(35);
	});

	it("handles unlimited (-1) Enterprise plan limits without blocking", async () => {
		mockDb.query.subscriptions.findFirst.mockResolvedValue({
			organizationId: mockOrgId,
			status: "ACTIVE",
			plan: {
				code: "ENTERPRISE",
				name: "Enterprise Scale Tier",
			},
		});

		mockDb.select = vi.fn(() => ({
			from: vi.fn(() => ({
				where: vi.fn().mockResolvedValue([{ count: 9999 }]),
			})),
		}));

		const res = await assertTenantQuota(mockDb, mockOrgId, "monthlyInvoices");

		expect(res.allowed).toBe(true);
		expect(res.isUnlimited).toBe(true);
		expect(res.limit).toBe(-1);
		expect(res.remaining).toBe(999999);
	});

	it("requireTenantQuota throws FORBIDDEN error when quota exceeded", async () => {
		mockDb.select = vi.fn(() => ({
			from: vi.fn(() => ({
				where: vi.fn().mockResolvedValue([{ count: 10 }]),
			})),
		}));

		await expect(requireTenantQuota(mockDb, mockOrgId, "monthlyInvoices")).rejects.toThrow(
			/PLAN_QUOTA_EXCEEDED/,
		);
	});
});
