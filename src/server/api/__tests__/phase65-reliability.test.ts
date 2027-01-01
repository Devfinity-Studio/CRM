import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockSvixCreate, mockEmailSend } = vi.hoisted(() => ({
	mockSvixCreate: vi.fn(),
	mockEmailSend: vi.fn(),
}));

vi.mock("~/lib/svix", () => ({
	svix: {
		message: {
			create: mockSvixCreate,
		},
	},
}));

vi.mock("resend", () => ({
	Resend: vi.fn().mockImplementation(() => ({
		emails: {
			send: mockEmailSend,
		},
	})),
}));

vi.mock("~/server/auth", () => ({
	auth: vi.fn(),
	handlers: {},
	signIn: vi.fn(),
	signOut: vi.fn(),
}));

import { appRouter } from "~/server/api/root";
import { processSubscriptionRenewals } from "~/server/api/services/subscription-engine";
import {
	automationLogs,
	communications,
	notifications,
	outboxJobs,
} from "~/server/db/schema";
import { emitDomainEvent } from "~/server/events/event-bus";
import {
	computeNextOutboxRetry,
	OUTBOX_BACKOFF_SECONDS,
	processOutboxBatch,
} from "~/server/outbox/outbox";

describe("Phase 65: Loops, Scale, Reliability & Durable Outbox", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		Reflect.deleteProperty(process.env, "RESEND_API_KEY");
	});

	describe("1. Event Bus Recursion Guard & Notification Owner Resolution", () => {
		it("hard-stops execution at depth > 3", async () => {
			const mockDb = {
				query: {
					automationRules: { findMany: vi.fn() },
				},
				insert: vi.fn(),
			};

			const res = await emitDomainEvent(
				mockDb,
				{
					type: "deal.won",
					organizationId: "org-1",
					targetEntityId: "deal-1",
					payload: {},
				},
				{
					correlationId: "corr-1",
					depth: 4,
					visitedRuleIds: new Set(),
				},
			);

			expect(res.stoppedReason).toBe("MAX_DEPTH_EXCEEDED");
			expect(res.actionsExecuted).toBe(0);
			expect(mockDb.query.automationRules.findMany).not.toHaveBeenCalled();
		});

		it("blocks cyclic rules in visitedRuleIds and logs SKIPPED_CYCLE", async () => {
			const insertedLogs: any[] = [];
			const mockDb = {
				query: {
					automationRules: {
						findMany: vi.fn().mockResolvedValue([
							{
								id: "rule-cycle-1",
								name: "Cyclic Rule",
								actionType: "CREATE_TASK",
								conditions: null,
							},
						]),
					},
				},
				insert: vi.fn().mockImplementation(() => ({
					values: vi.fn().mockImplementation((val) => {
						insertedLogs.push(val);
						return Promise.resolve([val]);
					}),
				})),
			};

			const visited = new Set<string>(["rule-cycle-1"]);
			const res = await emitDomainEvent(
				mockDb,
				{
					type: "deal.won",
					organizationId: "org-1",
					targetEntityId: "deal-1",
					payload: {},
				},
				{
					correlationId: "corr-cycle",
					depth: 1,
					visitedRuleIds: visited,
				},
			);

			expect(res.actionsExecuted).toBe(0);
			const cycleLog = insertedLogs.find((l) => l.status === "SKIPPED_CYCLE");
			expect(cycleLog).toBeDefined();
			expect(cycleLog.ruleId).toBe("rule-cycle-1");
		});

		it("resolves actual OWNER/ADMIN userId for CREATE_NOTIFICATION instead of 'system'", async () => {
			const insertedNotifications: any[] = [];
			const mockDb = {
				query: {
					automationRules: {
						findMany: vi.fn().mockResolvedValue([
							{
								id: "rule-notif-1",
								name: "Notify Owner",
								actionType: "CREATE_NOTIFICATION",
								actionPayload: { title: "Deal Won!" },
								conditions: null,
							},
						]),
					},
					organizationMembers: {
						findFirst: vi.fn().mockResolvedValue({
							userId: "owner-user-42",
							role: "OWNER",
						}),
					},
				},
				insert: vi.fn().mockImplementation((table) => ({
					values: vi.fn().mockImplementation((val) => {
						if (table === notifications) {
							insertedNotifications.push(val);
						}
						return Object.assign(Promise.resolve([val]), {
							returning: vi.fn().mockResolvedValue([val]),
						});
					}),
				})),
			};

			const res = await emitDomainEvent(mockDb, {
				type: "deal.won",
				organizationId: "org-1",
				targetEntityId: "deal-99",
				payload: {},
			});

			expect(res.actionsExecuted).toBe(1);
			expect(insertedNotifications[0]?.userId).toBe("owner-user-42");
			expect(insertedNotifications[0]?.userId).not.toBe("system");
		});
	});

	describe("2. Durable Transactional Outbox & Dead-Letter Transitions", () => {
		it("computes exponential backoff intervals (1m, 5m, 15m, 1h, 4h)", () => {
			const base = new Date("2026-12-23T00:00:00Z");
			expect(OUTBOX_BACKOFF_SECONDS).toEqual([60, 300, 900, 3600, 14400]);

			expect(computeNextOutboxRetry(1, base).getTime() - base.getTime()).toBe(
				60_000,
			);
			expect(computeNextOutboxRetry(2, base).getTime() - base.getTime()).toBe(
				300_000,
			);
			expect(computeNextOutboxRetry(5, base).getTime() - base.getTime()).toBe(
				14_400_000,
			);
		});

		it("retries failed webhook jobs and transitions exhausted jobs to DEAD_LETTER", async () => {
			mockSvixCreate.mockRejectedValue(new Error("Svix 503 Unavailable"));

			const updatedStates: any[] = [];
			const mockJobs = [
				{
					id: "job-retry",
					organizationId: "org-1",
					jobType: "WEBHOOK",
					payload: { eventType: "invoice.created", data: { id: "inv-1" } },
					attempts: 1,
					maxAttempts: 5,
					nextRetryAt: new Date(),
				},
				{
					id: "job-exhausted",
					organizationId: "org-1",
					jobType: "WEBHOOK",
					payload: { eventType: "invoice.paid", data: { id: "inv-2" } },
					attempts: 4,
					maxAttempts: 5,
					nextRetryAt: new Date(),
				},
			];

			const mockDb = {
				select: vi.fn().mockReturnValue({
					from: vi.fn().mockReturnValue({
						where: vi.fn().mockReturnValue({
							limit: vi.fn().mockResolvedValue(mockJobs),
						}),
					}),
				}),
				update: vi.fn().mockReturnValue({
					set: vi.fn().mockImplementation((vals) => {
						updatedStates.push(vals);
						return {
							where: vi.fn().mockResolvedValue([]),
						};
					}),
				}),
				query: {
					organizations: {
						findFirst: vi.fn().mockResolvedValue({
							id: "org-1",
							svixAppId: "app-svix-1",
						}),
					},
				},
			};

			const result = await processOutboxBatch(mockDb, 50);

			expect(result.processed).toBe(2);
			expect(result.retried).toBe(1);
			expect(result.deadLettered).toBe(1);

			const retryUpdate = updatedStates.find(
				(s) => s.status === "PENDING" && s.attempts === 2,
			);
			const dlqUpdate = updatedStates.find(
				(s) => s.status === "DEAD_LETTER" && s.attempts === 5,
			);
			expect(retryUpdate).toBeDefined();
			expect(dlqUpdate).toBeDefined();
			expect(dlqUpdate.lastError).toContain("Svix 503 Unavailable");
		});

		it("processes EMAIL jobs in dev fallback mode and logs to communications", async () => {
			const insertedComms: any[] = [];
			const mockDb = {
				select: vi.fn().mockReturnValue({
					from: vi.fn().mockReturnValue({
						where: vi.fn().mockReturnValue({
							limit: vi.fn().mockResolvedValue([
								{
									id: "job-email-1",
									organizationId: "org-1",
									jobType: "EMAIL",
									payload: {
										to: "client@acme.com",
										subject: "Invoice Due",
										body: "Please pay",
									},
									attempts: 0,
									maxAttempts: 5,
									nextRetryAt: new Date(),
								},
							]),
						}),
					}),
				}),
				update: vi.fn().mockReturnValue({
					set: vi.fn().mockReturnValue({
						where: vi.fn().mockResolvedValue([]),
					}),
				}),
				insert: vi.fn().mockImplementation((table) => ({
					values: vi.fn().mockImplementation((val) => {
						if (table === communications) {
							insertedComms.push(val);
						}
						return Promise.resolve([val]);
					}),
				})),
			};

			const res = await processOutboxBatch(mockDb, 50);
			expect(res.completed).toBe(1);
			expect(insertedComms.length).toBe(1);
			expect(insertedComms[0]?.subject).toBe("Invoice Due");
		});
	});

	describe("3. SQL Aggregation Parity in reportingRouter", () => {
		it("computes financials, sales winRate, marketing CPL, and chartData via SQL aggregates", async () => {
			let selectStep = 0;
			const mockDb = {
				query: {
					organizationMembers: {
						findFirst: vi.fn().mockResolvedValue({
							organizationId: "org-rep-1",
							userId: "user-1",
							role: "OWNER",
						}),
					},
					organizations: {
						findFirst: vi.fn().mockResolvedValue({
							id: "org-rep-1",
							name: "Reporting Org",
							slug: "rep-org",
							isActive: true,
						}),
					},
				},
				select: vi.fn().mockImplementation(() => ({
					from: vi.fn().mockImplementation(() => ({
						where: vi.fn().mockImplementation(() => {
							selectStep++;
							if (selectStep === 1)
								return Promise.resolve([{ totalRevenue: 500000 }]);
							if (selectStep === 2)
								return Promise.resolve([{ outstandingBalance: 125000 }]);
							if (selectStep === 3)
								return Promise.resolve([{ totalDeals: 10, closedWon: 4 }]);
							if (selectStep === 4)
								return Promise.resolve([
									{ totalAdSpend: 40000, totalLeads: 20 },
								]);
							if (selectStep === 5) {
								return {
									groupBy: vi.fn().mockReturnValue({
										orderBy: vi.fn().mockResolvedValue([
											{ month: "Nov", monthKey: "2026-11", revenue: 200000 },
											{ month: "Dec", monthKey: "2026-12", revenue: 300000 },
										]),
									}),
								};
							}
							return {
								groupBy: vi.fn().mockResolvedValue([
									{ monthKey: "2026-11", expected: 250000 },
									{ monthKey: "2026-12", expected: 400000 },
								]),
							};
						}),
					})),
				})),
			};

			const caller = appRouter.createCaller({
				db: mockDb as any,
				session: {
					user: {
						id: "user-1",
						email: "rep@devcrm.io",
						name: "Rep",
						systemRole: "USER",
						organizationId: "org-rep-1",
					},
					expires: "2099-01-01",
				},
				headers: new Headers(),
			});

			const metrics = await caller.reporting.getDashboardMetrics();

			expect(metrics.financials.totalRevenue).toBe(500000);
			expect(metrics.financials.outstandingBalance).toBe(125000);
			expect(metrics.sales.totalDeals).toBe(10);
			expect(metrics.sales.winRate).toBe(40);
			expect(metrics.marketing.cpl).toBe(2000);
			expect(metrics.chartData).toEqual([
				{ month: "Nov", revenue: 2000, expected: 2500 },
				{ month: "Dec", revenue: 3000, expected: 4000 },
			]);
		});
	});

	describe("4. Batched Transactional Subscription Renewals", () => {
		it("wraps each renewal in db.transaction and cursor-paginates", async () => {
			let txCount = 0;
			const mockDb = {
				transaction: vi.fn(async (cb) => {
					txCount++;
					return cb(mockDb);
				}),
				query: {
					clientSubscriptions: {
						findMany: vi.fn().mockResolvedValueOnce([
							{
								id: "sub-1",
								companyId: "comp-1",
								productId: "prod-1",
								price: 5000,
								billingCycle: "MONTHLY",
								product: { name: "Pro Support" },
							},
						]),
					},
				},
				insert: vi.fn().mockReturnValue({
					values: vi.fn().mockReturnValue({
						returning: vi.fn().mockResolvedValue([{ id: "inv-rec-1" }]),
					}),
				}),
				update: vi.fn().mockReturnValue({
					set: vi.fn().mockReturnValue({
						where: vi.fn().mockResolvedValue([]),
					}),
				}),
			};

			const res = await processSubscriptionRenewals(mockDb, "org-1", 100);
			expect(res.processedCount).toBe(1);
			expect(txCount).toBe(1);
		});
	});
});
