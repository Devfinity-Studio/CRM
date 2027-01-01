import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("~/server/auth", () => ({
	auth: vi.fn(),
}));

import { commercialRouter } from "~/server/api/routers/commercial";

const { mockEnqueueOutbox } = vi.hoisted(() => ({
	mockEnqueueOutbox: vi.fn().mockResolvedValue({ id: "outbox-1" }),
}));

vi.mock("~/server/outbox/outbox", () => ({
	enqueueOutboxJob: mockEnqueueOutbox,
}));

function makeCaller(db: any) {
	return commercialRouter.createCaller({
		session: {
			user: {
				id: "usr-1",
				email: "owner@acme.com",
				name: "Owner",
				systemRole: "USER",
				organizationId: "org-1",
			},
			expires: "2099-01-01",
		},
		db,
		impersonatedOrgId: null,
	} as any);
}

describe("Phase 78: Commercial & Accounting Suite", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("creates a proforma invoice with calculated tax and converts it to a tax invoice", async () => {
		const createdProforma = {
			id: "pi-1",
			organizationId: "org-1",
			companyId: "comp-1",
			proformaNumber: "PI-123456",
			title: "Annual License",
			lineItems: [{ description: "Seat", quantity: 2, unitPrice: 1000 }],
			subtotal: 2000,
			taxPercent: 18,
			taxAmount: 360,
			totalAmount: 2360,
			currency: "INR",
			notes: null,
			status: "DRAFT",
		};

		const insertReturning = vi.fn().mockResolvedValue([createdProforma]);
		const txInsertReturning = vi
			.fn()
			.mockResolvedValue([{ id: "inv-1", invoiceNumber: "INV-999999" }]);
		const txUpdateWhere = vi.fn().mockResolvedValue([]);

		const db = {
			query: {
				organizationMembers: {
					findFirst: vi.fn().mockResolvedValue({ role: "TENANT_OWNER" }),
				},
				organizations: {
					findFirst: vi.fn().mockResolvedValue({ id: "org-1", isActive: true }),
				},
				proformaInvoices: {
					findFirst: vi.fn().mockResolvedValue(createdProforma),
				},
			},
			insert: vi.fn().mockReturnValue({
				values: vi.fn().mockReturnValue({ returning: insertReturning }),
			}),
			transaction: vi.fn(async (cb: (tx: any) => Promise<any>) => {
				return cb({
					insert: vi.fn().mockReturnValue({
						values: vi.fn().mockReturnValue({ returning: txInsertReturning }),
					}),
					update: vi.fn().mockReturnValue({
						set: vi.fn().mockReturnValue({ where: txUpdateWhere }),
					}),
				});
			}),
		};

		const caller = makeCaller(db);
		const pi = await caller.createProforma({
			companyId: "comp-1",
			title: "Annual License",
			taxPercent: 18,
			lineItems: [{ description: "Seat", quantity: 2, unitPrice: 1000 }],
		});
		expect(pi?.totalAmount).toBe(2360);

		const conv = await caller.convertProformaToInvoice({ id: "pi-1" });
		expect(conv.invoiceId).toBe("inv-1");
		expect(txUpdateWhere).toHaveBeenCalled();
	});

	it("computes double-entry Accounts Ledger and Party Ledger balances", async () => {
		const now = new Date();
		const db = {
			query: {
				organizationMembers: {
					findFirst: vi.fn().mockResolvedValue({ role: "TENANT_OWNER" }),
				},
				organizations: {
					findFirst: vi.fn().mockResolvedValue({ id: "org-1", isActive: true }),
				},
			},
			select: vi
				.fn()
				.mockReturnValueOnce({
					from: vi.fn().mockReturnValue({
						where: vi.fn().mockReturnValue({
							orderBy: vi.fn().mockResolvedValue([
								{
									id: "inv-1",
									invoiceNumber: "INV-001",
									companyId: "c1",
									title: "Consulting",
									status: "PARTIALLY_PAID",
									totalAmount: 1180,
									taxAmount: 180,
									baseCurrencyTotal: "1180",
									createdAt: now,
								},
							]),
						}),
					}),
				})
				.mockReturnValueOnce({
					from: vi.fn().mockReturnValue({
						where: vi.fn().mockReturnValue({
							orderBy: vi.fn().mockResolvedValue([
								{
									id: "pay-1",
									invoiceId: "inv-1",
									amount: 500,
									baseCurrencyTotal: "500",
									paymentDate: now,
									paymentMethod: "BANK_TRANSFER",
									referenceNumber: "UTR123",
								},
							]),
						}),
					}),
				})
				.mockReturnValueOnce({
					from: vi.fn().mockReturnValue({
						where: vi.fn().mockResolvedValue([{ id: "c1", name: "Acme Ltd" }]),
					}),
				}),
		};

		const caller = makeCaller(db);
		const ledger = await caller.getAccountsLedger();
		expect(ledger.summary.salesRevenue).toBe(1000);
		expect(ledger.summary.taxPayable).toBe(180);
		expect(ledger.summary.cashAndBankReceipts).toBe(500);
		expect(ledger.summary.accountsReceivable).toBe(680);
		expect(ledger.entries).toHaveLength(2);
	});

	it("enqueues reminder emails into outbox_jobs via sendReminderNow", async () => {
		const updateWhere = vi.fn().mockResolvedValue([]);
		const db = {
			query: {
				organizationMembers: {
					findFirst: vi.fn().mockResolvedValue({ role: "TENANT_OWNER" }),
				},
				organizations: {
					findFirst: vi.fn().mockResolvedValue({ id: "org-1", isActive: true }),
				},
			},
			update: vi.fn().mockReturnValue({
				set: vi.fn().mockReturnValue({ where: updateWhere }),
			}),
		};

		const caller = makeCaller(db);
		const res = await caller.sendReminderNow({
			id: "rem-1",
			recipientEmail: "client@acme.com",
			subject: "Payment Reminder",
			message: "Please clear INV-001",
		});

		expect(res.sent).toBe(true);
		expect(mockEnqueueOutbox).toHaveBeenCalledWith(
			db,
			expect.objectContaining({
				organizationId: "org-1",
				jobType: "EMAIL",
			}),
		);
	});
});
