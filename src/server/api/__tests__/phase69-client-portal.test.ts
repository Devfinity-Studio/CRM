import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockEmitDomainEvent } = vi.hoisted(() => ({
	mockEmitDomainEvent: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("~/server/auth", () => ({
	auth: vi.fn().mockResolvedValue(null),
}));

vi.mock("~/server/events/event-bus", () => ({
	emitDomainEvent: mockEmitDomainEvent,
}));

vi.mock("~/lib/redis", () => ({
	getMaintenanceMode: vi.fn().mockResolvedValue(false),
	getClientIp: vi.fn().mockReturnValue("127.0.0.1"),
	checkRateLimit: vi.fn().mockResolvedValue({ success: true, remaining: 19 }),
}));

import { publicRouter } from "~/server/api/routers/public";

describe("Phase 69: Client Self-Serve Portal & Recurring Billing", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("returns tenant-scoped subscriptions, non-draft invoices, and payments for verified client email", async () => {
		const mockDb = {
			query: {
				organizations: {
					findFirst: vi.fn().mockResolvedValue({
						id: "org-1",
						name: "Acme SaaS",
						logoUrl: null,
						baseCurrency: "USD",
						isActive: true,
					}),
				},
				companies: {
					findFirst: vi.fn().mockResolvedValue({
						id: "comp-1",
						organizationId: "org-1",
						name: "Client Corp",
						email: "billing@client.com",
					}),
				},
				clientSubscriptions: {
					findMany: vi.fn().mockResolvedValue([
						{
							id: "sub-1",
							status: "ACTIVE",
							billingCycle: "MONTHLY",
							price: 4900,
							nextRenewalDate: new Date("2027-01-01T00:00:00Z"),
							dunningStatus: "NONE",
							product: { name: "Pro Retainer" },
						},
					]),
				},
				invoices: {
					findMany: vi.fn().mockResolvedValue([
						{
							id: "inv-1",
							invoiceNumber: "INV-101",
							status: "SENT",
							totalAmount: 4900,
							amountPaid: 0,
							balanceDue: 4900,
							currency: "USD",
							dueDate: new Date("2027-01-01T00:00:00Z"),
							paidAt: null,
						},
						{
							id: "inv-draft",
							invoiceNumber: "INV-DRAFT",
							status: "DRAFT",
							totalAmount: 1000,
							amountPaid: 0,
							balanceDue: 1000,
							currency: "USD",
							dueDate: new Date("2027-01-01T00:00:00Z"),
							paidAt: null,
						},
					]),
				},
				payments: {
					findMany: vi.fn().mockResolvedValue([
						{
							id: "pay-1",
							invoiceId: "inv-1",
							amount: 4900,
							currency: "USD",
							paymentMethod: "CREDIT_CARD",
							referenceNumber: "pay_123",
							paymentDate: new Date("2026-12-20T00:00:00Z"),
						},
					]),
				},
			},
		} as any;

		const caller = publicRouter.createCaller({
			db: mockDb,
			session: null,
			headers: new Headers(),
		});

		const portal = await caller.getClientPortalOverview({
			orgId: "org-1",
			email: "Billing@Client.com",
		});

		expect(portal.company.name).toBe("Client Corp");
		expect(portal.subscriptions).toHaveLength(1);
		expect(portal.subscriptions[0]!.productName).toBe("Pro Retainer");
		// Draft invoice must be filtered out
		expect(portal.invoices).toHaveLength(1);
		expect(portal.invoices[0]!.id).toBe("inv-1");
		expect(portal.payments).toHaveLength(1);
	});

	it("allows verified client to pause/cancel subscription and emits domain event", async () => {
		const mockDb = {
			query: {
				companies: {
					findFirst: vi.fn().mockResolvedValue({
						id: "comp-1",
						organizationId: "org-1",
						email: "billing@client.com",
					}),
				},
				clientSubscriptions: {
					findFirst: vi.fn().mockResolvedValue({
						id: "sub-1",
						organizationId: "org-1",
						companyId: "comp-1",
						status: "ACTIVE",
					}),
				},
			},
			update: vi.fn().mockReturnValue({
				set: vi.fn().mockReturnValue({
					where: vi.fn().mockReturnValue({
						returning: vi
							.fn()
							.mockResolvedValue([{ id: "sub-1", status: "CANCELLED" }]),
					}),
				}),
			}),
		} as any;

		const caller = publicRouter.createCaller({
			db: mockDb,
			session: null,
			headers: new Headers(),
		});

		const res = await caller.updateClientSubscriptionStatus({
			orgId: "org-1",
			email: "billing@client.com",
			subscriptionId: "sub-1",
			action: "CANCEL",
		});

		expect(res.success).toBe(true);
		expect(res.status).toBe("CANCELLED");
		expect(mockEmitDomainEvent).toHaveBeenCalledTimes(1);
	});

	it("retrieves public payment receipt details", async () => {
		const mockDb = {
			query: {
				payments: {
					findFirst: vi.fn().mockResolvedValue({
						id: "pay-1",
						organizationId: "org-1",
						invoiceId: "inv-1",
						amount: 4900,
						currency: "USD",
						paymentMethod: "CREDIT_CARD",
						paymentDate: new Date("2026-12-20T00:00:00Z"),
					}),
				},
				invoices: {
					findFirst: vi.fn().mockResolvedValue({
						id: "inv-1",
						invoiceNumber: "INV-101",
						totalAmount: 4900,
						balanceDue: 0,
						status: "PAID",
						company: { name: "Client Corp" },
					}),
				},
				organizations: {
					findFirst: vi.fn().mockResolvedValue({
						id: "org-1",
						name: "Acme SaaS",
					}),
				},
			},
		} as any;

		const caller = publicRouter.createCaller({
			db: mockDb,
			session: null,
			headers: new Headers(),
		});

		const receipt = await caller.getPublicPaymentReceipt({
			paymentId: "pay-1",
		});
		expect(receipt.payment.id).toBe("pay-1");
		expect(receipt.invoice?.invoiceNumber).toBe("INV-101");
		expect(receipt.organization?.name).toBe("Acme SaaS");
	});
});
