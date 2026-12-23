import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("~/server/auth", () => ({
	auth: vi.fn(),
	handlers: {},
	signIn: vi.fn(),
	signOut: vi.fn(),
}));

import { appRouter } from "~/server/api/root";
import { resolveRegionalTax } from "~/server/api/services/tax-engine";
import {
	computeRolloutBucket,
	getSystemConfig,
	invalidateSystemConfigCache,
	resolveFeatureFlag,
} from "~/server/config/runtime-config";

describe("Phase 66: Dynamic Control Plane & Config Registry", () => {
	beforeEach(async () => {
		vi.clearAllMocks();
		await invalidateSystemConfigCache();
	});

	describe("1. 5-Layer Feature Flag Precedence & Deterministic Rollout", () => {
		it("enforces Global Kill Switch > Tenant Override > Plan Entitlement > Percentage Rollout > Static Default", async () => {
			// Layer 1: Global Kill Switch overrides everything
			const killedDb = {
				query: {
					globalSettings: {
						findFirst: vi.fn().mockResolvedValue({
							featureFlags: JSON.stringify({ hasInvoicing: false }),
						}),
					},
					tenantOverrides: {
						findFirst: vi.fn().mockResolvedValue({
							featureOverrides: JSON.stringify({ hasInvoicing: true }),
						}),
					},
				},
			};
			const l1 = await resolveFeatureFlag(killedDb, "hasInvoicing", {
				organizationId: "org-1",
				planCode: "ENTERPRISE",
			});
			expect(l1).toEqual({ enabled: false, layer: "GLOBAL_KILL_SWITCH" });

			// Layer 2: Per-tenant override takes precedence over plan & rollout
			const overrideDb = {
				query: {
					globalSettings: {
						findFirst: vi.fn().mockResolvedValue({
							featureFlags: JSON.stringify({ hasAiInsights: true }),
							rolloutConfig: {
								hasAiInsights: {
									rolloutPercentage: 0,
									targetPlans: ["ENTERPRISE"],
								},
							},
						}),
					},
					tenantOverrides: {
						findFirst: vi.fn().mockResolvedValue({
							featureOverrides: JSON.stringify({ hasAiInsights: true }),
						}),
					},
				},
			};
			const l2 = await resolveFeatureFlag(overrideDb, "hasAiInsights", {
				organizationId: "org-vip",
				planCode: "FREE",
			});
			expect(l2).toEqual({ enabled: true, layer: "TENANT_OVERRIDE" });

			// Layer 3: Plan entitlement blocks when false
			const planBlockedDb = {
				query: {
					globalSettings: { findFirst: vi.fn().mockResolvedValue({}) },
					tenantOverrides: { findFirst: vi.fn().mockResolvedValue(null) },
				},
			};
			const l3 = await resolveFeatureFlag(planBlockedDb, "hasCustomDomains", {
				organizationId: "org-free",
				planCode: "FREE",
				planEntitlements: { hasCustomDomains: false },
			});
			expect(l3).toEqual({ enabled: false, layer: "PLAN_ENTITLEMENT" });

			// Layer 4: Deterministic percentage rollout
			const bucket = computeRolloutBucket("hasAiInsights", "org-det-1");
			expect(bucket).toBeGreaterThanOrEqual(0);
			expect(bucket).toBeLessThan(100);
			expect(computeRolloutBucket("hasAiInsights", "org-det-1")).toBe(bucket);

			const rolloutDb = {
				query: {
					globalSettings: {
						findFirst: vi.fn().mockResolvedValue({
							rolloutConfig: {
								hasAiInsights: {
									rolloutPercentage: bucket + 1,
									targetPlans: ["ENTERPRISE"],
								},
							},
						}),
					},
					tenantOverrides: { findFirst: vi.fn().mockResolvedValue(null) },
				},
			};
			const l4 = await resolveFeatureFlag(rolloutDb, "hasAiInsights", {
				organizationId: "org-det-1",
				planCode: "ENTERPRISE",
			});
			expect(l4).toEqual({ enabled: true, layer: "PERCENTAGE_ROLLOUT" });

			// Layer 5: Static default
			const defaultDb = {
				query: {
					globalSettings: { findFirst: vi.fn().mockResolvedValue(null) },
					tenantOverrides: { findFirst: vi.fn().mockResolvedValue(null) },
				},
			};
			const l5 = await resolveFeatureFlag(defaultDb, "hasInvoicing", {
				organizationId: "org-1",
				planCode: "FREE",
			});
			expect(l5).toEqual({ enabled: true, layer: "STATIC_DEFAULT" });
		});
	});

	describe("2. Runtime System Config Cache & Invalidation", () => {
		it("caches system_config values and immediately invalidates on clear", async () => {
			const findFirst = vi
				.fn()
				.mockResolvedValueOnce({ key: "default_trial_days", value: 14 })
				.mockResolvedValueOnce({ key: "default_trial_days", value: 30 });

			const mockDb = {
				query: { systemConfig: { findFirst } },
			};

			const v1 = await getSystemConfig(mockDb, "default_trial_days", 7);
			const v1Cached = await getSystemConfig(mockDb, "default_trial_days", 7);
			expect(v1).toBe(14);
			expect(v1Cached).toBe(14);
			expect(findFirst).toHaveBeenCalledTimes(1);

			await invalidateSystemConfigCache(["default_trial_days"]);
			const v2 = await getSystemConfig(mockDb, "default_trial_days", 7);
			expect(v2).toBe(30);
			expect(findFirst).toHaveBeenCalledTimes(2);
		});
	});

	describe("3. DB-Backed Tax Engine with Static Fallback", () => {
		it("uses active DB tax_rule with splitConfig and falls back to static maps when none exists", async () => {
			const dbWithRule = {
				select: vi.fn().mockReturnValue({
					from: vi.fn().mockReturnValue({
						where: vi.fn().mockReturnValue({
							orderBy: vi.fn().mockReturnValue({
								limit: vi.fn().mockResolvedValue([
									{
										countryCode: "IN",
										stateCode: null,
										taxType: "GST",
										ratePercent: 18,
										splitConfig: [
											{ name: "CGST (9%)", sharePercent: 50 },
											{ name: "SGST (9%)", sharePercent: 50 },
										],
									},
								]),
							}),
						}),
					}),
				}),
			};

			const dbRes = await resolveRegionalTax(dbWithRule, {
				sellerCountry: "IN",
				buyerCountry: "IN",
				subtotal: 10000,
			});
			expect(dbRes.totalTaxPercent).toBe(18);
			expect(dbRes.totalTaxAmount).toBe(1800);
			expect(dbRes.breakdown).toHaveLength(2);
			expect(dbRes.notes).toContain("dynamic tax_rules");

			// Fallback when DB returns empty
			const emptyDb = {
				select: vi.fn().mockReturnValue({
					from: vi.fn().mockReturnValue({
						where: vi.fn().mockReturnValue({
							orderBy: vi.fn().mockReturnValue({
								limit: vi.fn().mockResolvedValue([]),
							}),
						}),
					}),
				}),
			};
			const fallbackRes = await resolveRegionalTax(emptyDb, {
				sellerCountry: "US",
				buyerCountry: "US",
				buyerState: "CA",
				subtotal: 10000,
			});
			expect(fallbackRes.taxType).toBe("SALES_TAX");
			expect(fallbackRes.totalTaxPercent).toBe(7.25);
		});
	});

	describe("4. SuperAdmin Audit Diff Logging", () => {
		it("writes beforeState/afterState diff to systemAuditLogs on upsertSystemConfig", async () => {
			const auditInserts: any[] = [];
			const mockDb = {
				query: {
					systemConfig: {
						findFirst: vi.fn().mockResolvedValue({
							id: "cfg-1",
							key: "default_trial_days",
							value: 14,
						}),
					},
				},
				update: vi.fn().mockReturnValue({
					set: vi.fn().mockReturnValue({
						where: vi.fn().mockResolvedValue([]),
					}),
				}),
				insert: vi.fn().mockImplementation(() => ({
					values: vi.fn().mockImplementation((val) => {
						auditInserts.push(val);
						return Promise.resolve([val]);
					}),
				})),
			};

			const caller = appRouter.createCaller({
				db: mockDb as any,
				session: {
					user: {
						id: "sa-1",
						email: "admin@devcrm.io",
						name: "SuperAdmin",
						systemRole: "SUPER_ADMIN",
						organizationId: "org-1",
					},
					expires: "2099-01-01",
				},
				headers: new Headers(),
			});

			await caller.superadmin.upsertSystemConfig({
				key: "default_trial_days",
				value: 30,
				valueType: "number",
				category: "billing",
			});

			const auditLog = auditInserts.find(
				(a) => a.action === "UPSERT_SYSTEM_CONFIG",
			);
			expect(auditLog).toBeDefined();
			const parsedMeta = JSON.parse(auditLog.metadata);
			expect(parsedMeta.beforeState).toEqual({ value: 14 });
			expect(parsedMeta.afterState).toEqual({ value: 30 });
		});
	});
});
