import { TRPCError } from "@trpc/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { createTRPCRouter, tenantProcedure } from "~/server/api/trpc";
import {
	companies,
	deliveryChallans,
	invoices,
	payments,
	productCatalogues,
	proformaInvoices,
	reminders,
} from "~/server/db/schema";
import { enqueueOutboxJob } from "~/server/outbox/outbox";

const lineItemSchema = z.object({
	description: z.string().min(1),
	quantity: z.number().min(1),
	unitPrice: z.number().min(0),
	hsnSacCode: z.string().optional(),
});

export const commercialRouter = createTRPCRouter({
	// =========================================================================
	// 1. PROFORMA INVOICES
	// =========================================================================
	listProformas: tenantProcedure.query(async ({ ctx }) => {
		const rows = await ctx.db
			.select()
			.from(proformaInvoices)
			.where(eq(proformaInvoices.organizationId, ctx.tenant.id))
			.orderBy(desc(proformaInvoices.createdAt));

		const companyList = await ctx.db
			.select({ id: companies.id, name: companies.name })
			.from(companies)
			.where(eq(companies.organizationId, ctx.tenant.id));
		const compMap = new Map(companyList.map((c) => [c.id, c.name]));

		return rows.map((r) => ({
			...r,
			companyName: r.companyId ? (compMap.get(r.companyId) ?? "—") : "—",
		}));
	}),

	createProforma: tenantProcedure
		.input(
			z.object({
				companyId: z.string().optional(),
				title: z.string().min(1),
				lineItems: z.array(lineItemSchema).min(1),
				taxPercent: z.number().min(0).max(100).default(18),
				currency: z.string().length(3).default("INR"),
				validUntil: z.string().optional(),
				notes: z.string().optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const subtotal = input.lineItems.reduce(
				(acc, item) => acc + Math.round(item.quantity * item.unitPrice),
				0,
			);
			const taxAmount = Math.round((subtotal * input.taxPercent) / 100);
			const totalAmount = subtotal + taxAmount;
			const proformaNumber = `PI-${Date.now().toString().slice(-6)}`;

			const [created] = await ctx.db
				.insert(proformaInvoices)
				.values({
					organizationId: ctx.tenant.id,
					companyId: input.companyId || null,
					proformaNumber,
					title: input.title,
					lineItems: input.lineItems,
					subtotal,
					taxPercent: input.taxPercent,
					taxAmount,
					totalAmount,
					currency: input.currency.toUpperCase(),
					validUntil: input.validUntil ? new Date(input.validUntil) : null,
					notes: input.notes || null,
					status: "DRAFT",
				})
				.returning();
			return created;
		}),

	updateProformaStatus: tenantProcedure
		.input(
			z.object({
				id: z.string(),
				status: z.enum(["DRAFT", "SENT", "ACCEPTED", "EXPIRED"]),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const [updated] = await ctx.db
				.update(proformaInvoices)
				.set({ status: input.status })
				.where(
					and(
						eq(proformaInvoices.id, input.id),
						eq(proformaInvoices.organizationId, ctx.tenant.id),
					),
				)
				.returning();
			if (!updated) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Proforma not found",
				});
			}
			return updated;
		}),

	convertProformaToInvoice: tenantProcedure
		.input(z.object({ id: z.string() }))
		.mutation(async ({ ctx, input }) => {
			const proforma = await ctx.db.query.proformaInvoices.findFirst({
				where: and(
					eq(proformaInvoices.id, input.id),
					eq(proformaInvoices.organizationId, ctx.tenant.id),
				),
			});
			if (!proforma) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Proforma not found",
				});
			}
			if (proforma.status === "CONVERTED" && proforma.convertedInvoiceId) {
				return {
					invoiceId: proforma.convertedInvoiceId,
					alreadyConverted: true,
				};
			}

			const dueDate = new Date();
			dueDate.setDate(dueDate.getDate() + 14);
			const invoiceNumber = `INV-${Date.now().toString().slice(-6)}`;

			const result = await ctx.db.transaction(async (tx) => {
				const [inv] = await tx
					.insert(invoices)
					.values({
						organizationId: ctx.tenant.id,
						companyId: proforma.companyId,
						invoiceNumber,
						title: proforma.title,
						lineItems: proforma.lineItems,
						taxPercent: proforma.taxPercent,
						subtotal: proforma.subtotal,
						taxAmount: proforma.taxAmount,
						totalAmount: proforma.totalAmount,
						currency: proforma.currency,
						baseCurrencyTotal: String(proforma.totalAmount),
						amountPaid: 0,
						balanceDue: proforma.totalAmount,
						dueDate,
						notes: proforma.notes,
						status: "SENT",
					})
					.returning();

				if (!inv) {
					throw new TRPCError({
						code: "INTERNAL_SERVER_ERROR",
						message: "Failed to create invoice from proforma",
					});
				}

				await tx
					.update(proformaInvoices)
					.set({
						status: "CONVERTED",
						convertedInvoiceId: inv.id,
					})
					.where(eq(proformaInvoices.id, proforma.id));

				return inv;
			});

			return { invoiceId: result.id, invoiceNumber: result.invoiceNumber };
		}),

	deleteProforma: tenantProcedure
		.input(z.object({ id: z.string() }))
		.mutation(async ({ ctx, input }) => {
			await ctx.db
				.delete(proformaInvoices)
				.where(
					and(
						eq(proformaInvoices.id, input.id),
						eq(proformaInvoices.organizationId, ctx.tenant.id),
					),
				);
			return { deleted: true };
		}),

	// =========================================================================
	// 2. DELIVERY CHALLANS
	// =========================================================================
	listChallans: tenantProcedure.query(async ({ ctx }) => {
		const rows = await ctx.db
			.select()
			.from(deliveryChallans)
			.where(eq(deliveryChallans.organizationId, ctx.tenant.id))
			.orderBy(desc(deliveryChallans.createdAt));

		const companyList = await ctx.db
			.select({ id: companies.id, name: companies.name })
			.from(companies)
			.where(eq(companies.organizationId, ctx.tenant.id));
		const compMap = new Map(companyList.map((c) => [c.id, c.name]));

		return rows.map((r) => ({
			...r,
			companyName: r.companyId ? (compMap.get(r.companyId) ?? "—") : "—",
		}));
	}),

	createChallan: tenantProcedure
		.input(
			z.object({
				companyId: z.string().optional(),
				vehicleNumber: z.string().optional(),
				transporterName: z.string().optional(),
				dispatchAddress: z.string().optional(),
				lineItems: z.array(lineItemSchema).min(1),
				notes: z.string().optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const challanNumber = `DC-${Date.now().toString().slice(-6)}`;
			const [created] = await ctx.db
				.insert(deliveryChallans)
				.values({
					organizationId: ctx.tenant.id,
					companyId: input.companyId || null,
					challanNumber,
					vehicleNumber: input.vehicleNumber || null,
					transporterName: input.transporterName || null,
					dispatchAddress: input.dispatchAddress || null,
					lineItems: input.lineItems,
					notes: input.notes || null,
					status: "DRAFT",
				})
				.returning();
			return created;
		}),

	updateChallanStatus: tenantProcedure
		.input(
			z.object({
				id: z.string(),
				status: z.enum(["DRAFT", "DISPATCHED", "DELIVERED"]),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const [updated] = await ctx.db
				.update(deliveryChallans)
				.set({
					status: input.status,
					...(input.status === "DISPATCHED"
						? { dispatchedAt: new Date() }
						: {}),
					...(input.status === "DELIVERED" ? { deliveredAt: new Date() } : {}),
				})
				.where(
					and(
						eq(deliveryChallans.id, input.id),
						eq(deliveryChallans.organizationId, ctx.tenant.id),
					),
				)
				.returning();
			if (!updated) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Challan not found",
				});
			}
			return updated;
		}),

	convertChallanToInvoice: tenantProcedure
		.input(z.object({ id: z.string(), taxPercent: z.number().default(18) }))
		.mutation(async ({ ctx, input }) => {
			const challan = await ctx.db.query.deliveryChallans.findFirst({
				where: and(
					eq(deliveryChallans.id, input.id),
					eq(deliveryChallans.organizationId, ctx.tenant.id),
				),
			});
			if (!challan) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Challan not found",
				});
			}
			if (challan.invoiceId) {
				return { invoiceId: challan.invoiceId, alreadyConverted: true };
			}

			const items = Array.isArray(challan.lineItems)
				? (challan.lineItems as Array<{
						description: string;
						quantity: number;
						unitPrice: number;
					}>)
				: [];
			const subtotal = items.reduce(
				(acc, it) => acc + Math.round((it.quantity || 1) * (it.unitPrice || 0)),
				0,
			);
			const taxAmount = Math.round((subtotal * input.taxPercent) / 100);
			const totalAmount = subtotal + taxAmount;
			const dueDate = new Date();
			dueDate.setDate(dueDate.getDate() + 14);

			const inv = await ctx.db.transaction(async (tx) => {
				const [createdInv] = await tx
					.insert(invoices)
					.values({
						organizationId: ctx.tenant.id,
						companyId: challan.companyId,
						invoiceNumber: `INV-${Date.now().toString().slice(-6)}`,
						title: `Invoice from Challan ${challan.challanNumber}`,
						lineItems: items,
						taxPercent: input.taxPercent,
						subtotal,
						taxAmount,
						totalAmount,
						currency: "INR",
						baseCurrencyTotal: String(totalAmount),
						amountPaid: 0,
						balanceDue: totalAmount,
						dueDate,
						notes: challan.notes,
						status: "SENT",
					})
					.returning();

				if (!createdInv) {
					throw new TRPCError({
						code: "INTERNAL_SERVER_ERROR",
						message: "Failed to convert challan",
					});
				}

				await tx
					.update(deliveryChallans)
					.set({
						status: "CONVERTED",
						invoiceId: createdInv.id,
					})
					.where(eq(deliveryChallans.id, challan.id));

				return createdInv;
			});

			return { invoiceId: inv.id, invoiceNumber: inv.invoiceNumber };
		}),

	deleteChallan: tenantProcedure
		.input(z.object({ id: z.string() }))
		.mutation(async ({ ctx, input }) => {
			await ctx.db
				.delete(deliveryChallans)
				.where(
					and(
						eq(deliveryChallans.id, input.id),
						eq(deliveryChallans.organizationId, ctx.tenant.id),
					),
				);
			return { deleted: true };
		}),

	// =========================================================================
	// 3. ACCOUNTS LEDGER & PARTY LEDGER
	// =========================================================================
	getAccountsLedger: tenantProcedure.query(async ({ ctx }) => {
		const [invRows, payRows, companyRows] = await Promise.all([
			ctx.db
				.select()
				.from(invoices)
				.where(eq(invoices.organizationId, ctx.tenant.id))
				.orderBy(desc(invoices.createdAt)),
			ctx.db
				.select()
				.from(payments)
				.where(eq(payments.organizationId, ctx.tenant.id))
				.orderBy(desc(payments.paymentDate)),
			ctx.db
				.select({ id: companies.id, name: companies.name })
				.from(companies)
				.where(eq(companies.organizationId, ctx.tenant.id)),
		]);

		const compMap = new Map(companyRows.map((c) => [c.id, c.name]));
		const invMap = new Map(invRows.map((i) => [i.id, i]));

		type LedgerEntry = {
			id: string;
			date: string;
			voucherNo: string;
			accountHead: string;
			partyName: string;
			particulars: string;
			debit: number;
			credit: number;
			type: "INVOICE" | "RECEIPT";
		};

		const entries: LedgerEntry[] = [];
		let totalBilled = 0;
		let totalTaxOutput = 0;
		let totalCollected = 0;

		for (const inv of invRows) {
			if (inv.status === "DRAFT" || inv.status === "CANCELLED") continue;
			const amt = Number(inv.baseCurrencyTotal ?? inv.totalAmount ?? 0);
			const tax = Number(inv.taxAmount ?? 0);
			totalBilled += amt;
			totalTaxOutput += tax;

			entries.push({
				id: `inv-${inv.id}`,
				date: inv.createdAt.toISOString(),
				voucherNo: inv.invoiceNumber,
				accountHead: "Accounts Receivable / Sales",
				partyName: inv.companyId
					? (compMap.get(inv.companyId) ?? "Walk-in")
					: "Walk-in",
				particulars: inv.title || `Sales Invoice ${inv.invoiceNumber}`,
				debit: amt,
				credit: 0,
				type: "INVOICE",
			});
		}

		for (const pay of payRows) {
			const amt = Number(pay.baseCurrencyTotal ?? pay.amount ?? 0);
			totalCollected += amt;
			const inv = invMap.get(pay.invoiceId);
			entries.push({
				id: `pay-${pay.id}`,
				date: pay.paymentDate.toISOString(),
				voucherNo: pay.referenceNumber || pay.id.slice(0, 8).toUpperCase(),
				accountHead: `Bank / ${pay.paymentMethod}`,
				partyName: inv?.companyId
					? (compMap.get(inv.companyId) ?? "Customer")
					: "Customer",
				particulars: `Receipt against ${inv?.invoiceNumber ?? "Invoice"}`,
				debit: 0,
				credit: amt,
				type: "RECEIPT",
			});
		}

		entries.sort(
			(a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
		);

		return {
			summary: {
				accountsReceivable: Math.max(0, totalBilled - totalCollected),
				salesRevenue: Math.max(0, totalBilled - totalTaxOutput),
				taxPayable: totalTaxOutput,
				cashAndBankReceipts: totalCollected,
			},
			entries,
		};
	}),

	getPartyLedger: tenantProcedure.query(async ({ ctx }) => {
		const [companyRows, invRows, payRows] = await Promise.all([
			ctx.db
				.select()
				.from(companies)
				.where(eq(companies.organizationId, ctx.tenant.id)),
			ctx.db
				.select()
				.from(invoices)
				.where(eq(invoices.organizationId, ctx.tenant.id)),
			ctx.db
				.select()
				.from(payments)
				.where(eq(payments.organizationId, ctx.tenant.id)),
		]);

		const invToCompany = new Map<string, string>();
		const partyStats = new Map<
			string,
			{
				companyId: string;
				companyName: string;
				gstin: string | null;
				totalDebit: number;
				totalCredit: number;
				invoiceCount: number;
				lastActivity: Date | null;
			}
		>();

		for (const c of companyRows) {
			partyStats.set(c.id, {
				companyId: c.id,
				companyName: c.name,
				gstin: c.gstin ?? null,
				totalDebit: 0,
				totalCredit: 0,
				invoiceCount: 0,
				lastActivity: null,
			});
		}

		for (const inv of invRows) {
			if (inv.status === "DRAFT" || inv.status === "CANCELLED") continue;
			if (!inv.companyId) continue;
			invToCompany.set(inv.id, inv.companyId);
			const row = partyStats.get(inv.companyId);
			if (row) {
				row.totalDebit += Number(inv.baseCurrencyTotal ?? inv.totalAmount ?? 0);
				row.invoiceCount += 1;
				if (!row.lastActivity || inv.createdAt > row.lastActivity) {
					row.lastActivity = inv.createdAt;
				}
			}
		}

		for (const pay of payRows) {
			const compId = invToCompany.get(pay.invoiceId);
			if (!compId) continue;
			const row = partyStats.get(compId);
			if (row) {
				row.totalCredit += Number(pay.baseCurrencyTotal ?? pay.amount ?? 0);
				if (!row.lastActivity || pay.paymentDate > row.lastActivity) {
					row.lastActivity = pay.paymentDate;
				}
			}
		}

		return Array.from(partyStats.values())
			.map((p) => ({
				...p,
				closingBalance: p.totalDebit - p.totalCredit,
			}))
			.sort((a, b) => b.closingBalance - a.closingBalance);
	}),

	// =========================================================================
	// 4. RECEIPTS / PAYMENTS REGISTER
	// =========================================================================
	listReceipts: tenantProcedure.query(async ({ ctx }) => {
		const [payRows, invRows, companyRows] = await Promise.all([
			ctx.db
				.select()
				.from(payments)
				.where(eq(payments.organizationId, ctx.tenant.id))
				.orderBy(desc(payments.paymentDate)),
			ctx.db
				.select({
					id: invoices.id,
					invoiceNumber: invoices.invoiceNumber,
					companyId: invoices.companyId,
				})
				.from(invoices)
				.where(eq(invoices.organizationId, ctx.tenant.id)),
			ctx.db
				.select({ id: companies.id, name: companies.name })
				.from(companies)
				.where(eq(companies.organizationId, ctx.tenant.id)),
		]);

		const invMap = new Map(invRows.map((i) => [i.id, i]));
		const compMap = new Map(companyRows.map((c) => [c.id, c.name]));

		return payRows.map((p) => {
			const inv = invMap.get(p.invoiceId);
			return {
				...p,
				invoiceNumber: inv?.invoiceNumber ?? "—",
				companyName: inv?.companyId ? (compMap.get(inv.companyId) ?? "—") : "—",
			};
		});
	}),

	recordReceipt: tenantProcedure
		.input(
			z.object({
				invoiceId: z.string(),
				amount: z.number().min(1),
				paymentMethod: z.enum([
					"BANK_TRANSFER",
					"CREDIT_CARD",
					"CASH",
					"CHECK",
				]),
				referenceNumber: z.string().optional(),
				notes: z.string().optional(),
				paymentDate: z.string().optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const inv = await ctx.db.query.invoices.findFirst({
				where: and(
					eq(invoices.id, input.invoiceId),
					eq(invoices.organizationId, ctx.tenant.id),
				),
			});
			if (!inv) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Invoice not found",
				});
			}

			const receiptDate = input.paymentDate
				? new Date(input.paymentDate)
				: new Date();

			const payment = await ctx.db.transaction(async (tx) => {
				const [created] = await tx
					.insert(payments)
					.values({
						organizationId: ctx.tenant.id,
						invoiceId: inv.id,
						amount: Math.round(input.amount),
						currency: inv.currency,
						exchangeRate: inv.exchangeRate,
						baseCurrencyTotal: String(Math.round(input.amount)),
						paymentDate: receiptDate,
						paymentMethod: input.paymentMethod,
						referenceNumber:
							input.referenceNumber ||
							`RCPT-${Date.now().toString().slice(-6)}`,
						notes: input.notes || null,
					})
					.returning();

				const nextPaid = (inv.amountPaid ?? 0) + Math.round(input.amount);
				const nextDue = Math.max(0, (inv.totalAmount ?? 0) - nextPaid);
				const nextStatus = nextDue === 0 ? "PAID" : "PARTIALLY_PAID";

				await tx
					.update(invoices)
					.set({
						amountPaid: nextPaid,
						balanceDue: nextDue,
						status: nextStatus,
						...(nextDue === 0 ? { paidAt: new Date() } : {}),
					})
					.where(eq(invoices.id, inv.id));

				return created;
			});

			return payment;
		}),

	// =========================================================================
	// 5. PRODUCT CATALOGUES
	// =========================================================================
	listCatalogues: tenantProcedure.query(async ({ ctx }) => {
		return ctx.db
			.select()
			.from(productCatalogues)
			.where(eq(productCatalogues.organizationId, ctx.tenant.id))
			.orderBy(desc(productCatalogues.createdAt));
	}),

	createCatalogue: tenantProcedure
		.input(
			z.object({
				title: z.string().min(1),
				description: z.string().optional(),
				productIds: z.array(z.string()).min(1),
				isPublic: z.boolean().default(true),
				themeColor: z.string().default("#0A84FF"),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const slug = `${input.title
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, "-")
				.replace(/^-|-$/g, "")}-${Date.now().toString().slice(-4)}`;

			const [created] = await ctx.db
				.insert(productCatalogues)
				.values({
					organizationId: ctx.tenant.id,
					title: input.title,
					slug,
					description: input.description || null,
					productIds: input.productIds,
					isPublic: input.isPublic,
					themeColor: input.themeColor,
				})
				.returning();
			return created;
		}),

	toggleCataloguePublic: tenantProcedure
		.input(z.object({ id: z.string(), isPublic: z.boolean() }))
		.mutation(async ({ ctx, input }) => {
			const [updated] = await ctx.db
				.update(productCatalogues)
				.set({ isPublic: input.isPublic })
				.where(
					and(
						eq(productCatalogues.id, input.id),
						eq(productCatalogues.organizationId, ctx.tenant.id),
					),
				)
				.returning();
			return updated;
		}),

	deleteCatalogue: tenantProcedure
		.input(z.object({ id: z.string() }))
		.mutation(async ({ ctx, input }) => {
			await ctx.db
				.delete(productCatalogues)
				.where(
					and(
						eq(productCatalogues.id, input.id),
						eq(productCatalogues.organizationId, ctx.tenant.id),
					),
				);
			return { deleted: true };
		}),

	// =========================================================================
	// 6. REMINDERS
	// =========================================================================
	listReminders: tenantProcedure.query(async ({ ctx }) => {
		const [rows, overdueInvoices] = await Promise.all([
			ctx.db
				.select()
				.from(reminders)
				.where(eq(reminders.organizationId, ctx.tenant.id))
				.orderBy(desc(reminders.dueAt)),
			ctx.db
				.select({
					id: invoices.id,
					invoiceNumber: invoices.invoiceNumber,
					balanceDue: invoices.balanceDue,
					currency: invoices.currency,
					dueDate: invoices.dueDate,
					contactEmail: invoices.contactEmail,
					companyId: invoices.companyId,
					status: invoices.status,
				})
				.from(invoices)
				.where(eq(invoices.organizationId, ctx.tenant.id)),
		]);

		const dueInvoices = overdueInvoices.filter(
			(i) =>
				i.balanceDue > 0 &&
				(i.status === "SENT" ||
					i.status === "VIEWED" ||
					i.status === "OVERDUE" ||
					i.status === "PARTIALLY_PAID"),
		);

		return {
			reminders: rows,
			dueInvoices,
		};
	}),

	createReminder: tenantProcedure
		.input(
			z.object({
				title: z.string().min(1),
				reminderType: z
					.enum(["PAYMENT", "FOLLOW_UP", "QUOTE_EXPIRY", "RENEWAL"])
					.default("PAYMENT"),
				dueAt: z.string(),
				channel: z.enum(["EMAIL", "IN_APP", "BOTH"]).default("EMAIL"),
				recipientEmail: z.string().email().optional().or(z.literal("")),
				companyId: z.string().optional(),
				invoiceId: z.string().optional(),
				notes: z.string().optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const [created] = await ctx.db
				.insert(reminders)
				.values({
					organizationId: ctx.tenant.id,
					companyId: input.companyId || null,
					invoiceId: input.invoiceId || null,
					title: input.title,
					reminderType: input.reminderType,
					dueAt: new Date(input.dueAt),
					channel: input.channel,
					recipientEmail: input.recipientEmail || null,
					notes: input.notes || null,
					status: "PENDING",
				})
				.returning();
			return created;
		}),

	sendReminderNow: tenantProcedure
		.input(
			z.object({
				id: z.string().optional(),
				recipientEmail: z.string().email(),
				subject: z.string().min(1),
				message: z.string().min(1),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await enqueueOutboxJob(ctx.db, {
				organizationId: ctx.tenant.id,
				jobType: "EMAIL",
				payload: {
					to: input.recipientEmail,
					subject: input.subject,
					html: `<p>${input.message.replace(/\n/g, "<br/>")}</p>`,
				},
			});

			if (input.id) {
				await ctx.db
					.update(reminders)
					.set({ status: "SENT", sentAt: new Date() })
					.where(
						and(
							eq(reminders.id, input.id),
							eq(reminders.organizationId, ctx.tenant.id),
						),
					);
			}

			return { sent: true };
		}),

	updateReminderStatus: tenantProcedure
		.input(
			z.object({
				id: z.string(),
				status: z.enum(["PENDING", "SENT", "COMPLETED", "DISMISSED"]),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const [updated] = await ctx.db
				.update(reminders)
				.set({ status: input.status })
				.where(
					and(
						eq(reminders.id, input.id),
						eq(reminders.organizationId, ctx.tenant.id),
					),
				)
				.returning();
			return updated;
		}),

	deleteReminder: tenantProcedure
		.input(z.object({ id: z.string() }))
		.mutation(async ({ ctx, input }) => {
			await ctx.db
				.delete(reminders)
				.where(
					and(
						eq(reminders.id, input.id),
						eq(reminders.organizationId, ctx.tenant.id),
					),
				);
			return { deleted: true };
		}),
});
