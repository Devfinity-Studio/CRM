import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "~/lib/redis";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";
import {
	clientSubscriptions,
	companies,
	contacts,
	deals,
	invoices,
	notifications,
	organizationMembers,
	organizations,
	payments,
	productCatalogues,
	products,
	quotes,
	statements,
	tenantPaymentGateways,
} from "~/server/db/schema";
import { emitDomainEvent } from "~/server/events/event-bus";
import {
	createTenantRazorpayOrder,
	createTenantStripeCheckoutSession,
} from "~/server/payments/tenant-gateway";
import { decryptSecret } from "~/server/security/encryption";

export const publicRouter = createTRPCRouter({
	signQuote: publicProcedure
		.input(
			z.object({
				id: z.string(),
				signatureData: z.string().min(1),
				signatureName: z.string().min(1),
				signerEmail: z.string().email().optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const quote = await ctx.db.query.quotes.findFirst({
				where: eq(quotes.id, input.id),
			});

			if (!quote) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Quote not found",
				});
			}

			if (quote.status === "ACCEPTED" || quote.status === "SIGNED") {
				return { success: true, message: "Quote already signed", quote };
			}

			const now = new Date();
			const [signed] = await ctx.db
				.update(quotes)
				.set({
					status: "ACCEPTED",
					signatureType: "DIGITAL_CANVAS",
					signatureData: input.signatureData,
					signatureName: input.signatureName,
					signerEmail: input.signerEmail,
					signedAt: now,
				})
				.where(eq(quotes.id, input.id))
				.returning();

			if (quote.dealId) {
				await ctx.db
					.update(deals)
					.set({ status: "WON", updatedAt: now })
					.where(eq(deals.id, quote.dealId));
			}

			await emitDomainEvent(ctx.db, {
				type: "quote.accepted",
				organizationId: quote.organizationId,
				targetEntityId: quote.id,
				payload: {
					quoteId: quote.id,
					quoteNumber: quote.quoteNumber,
					totalAmount: quote.totalAmount,
					signatureName: input.signatureName,
					companyId: quote.companyId,
					dealId: quote.dealId,
				},
			});

			return { success: true, quote: signed };
		}),

	getPublicQuote: publicProcedure
		.input(z.object({ id: z.string() }))
		.query(async ({ ctx, input }) => {
			const quote = await ctx.db.query.quotes.findFirst({
				where: eq(quotes.id, input.id),
				with: {
					company: true,
				},
			});

			if (!quote) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Quote not found",
				});
			}

			if (quote.status === "DRAFT") {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "This quote is not ready for viewing yet.",
				});
			}

			return quote;
		}),

	getPublicInvoice: publicProcedure
		.input(z.object({ id: z.string() }))
		.query(async ({ ctx, input }) => {
			const invoice = await ctx.db.query.invoices.findFirst({
				where: eq(invoices.id, input.id),
				with: {
					company: true,
				},
			});

			if (!invoice) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Invoice not found",
				});
			}

			const org = await ctx.db.query.organizations.findFirst({
				where: eq(organizations.id, invoice.organizationId),
			});

			const paymentsList = await ctx.db.query.payments.findMany({
				where: eq(payments.invoiceId, invoice.id),
			});

			if (invoice.status === "DRAFT") {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "This invoice is not ready for viewing yet.",
				});
			}

			const activeGatewayRows =
				await ctx.db.query.tenantPaymentGateways.findMany({
					where: and(
						eq(tenantPaymentGateways.organizationId, invoice.organizationId),
						eq(tenantPaymentGateways.isActive, true),
					),
				});

			return {
				...invoice,
				organization: org
					? {
							id: org.id,
							name: org.name,
							logoUrl: org.logoUrl,
							currency: org.currency,
							baseCurrency: org.baseCurrency,
						}
					: undefined,
				payments: paymentsList,
				activeGateways: activeGatewayRows.map((gw) => ({
					provider: gw.provider,
					publicKey: gw.publicKey,
					isTestMode: gw.isTestMode,
				})),
			};
		}),

	createInvoiceCheckout: publicProcedure
		.input(
			z.object({
				invoiceId: z.string(),
				provider: z.enum(["RAZORPAY", "STRIPE"]).optional(),
				amountCents: z.number().int().positive().optional(),
				returnUrl: z.string().url().optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const ip = getClientIp(ctx.headers ?? new Headers());
			const rl = await checkRateLimit(ip, {
				prefix: "public-invoice-checkout",
				maxRequests: 20,
				windowMs: 60_000,
				windowLabel: "1 m",
			});
			if (!rl.success) {
				throw new TRPCError({
					code: "TOO_MANY_REQUESTS",
					message: "Too many payment attempts. Please try again shortly.",
				});
			}

			const invoice = await ctx.db.query.invoices.findFirst({
				where: eq(invoices.id, input.invoiceId),
			});

			if (!invoice) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Invoice not found",
				});
			}

			const org = await ctx.db.query.organizations.findFirst({
				where: eq(organizations.id, invoice.organizationId),
			});

			const payableStatuses = ["SENT", "VIEWED", "PARTIALLY_PAID", "OVERDUE"];
			if (
				!payableStatuses.includes(invoice.status) ||
				invoice.balanceDue <= 0
			) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: `Invoice in status ${invoice.status} with balance ${invoice.balanceDue} is not payable.`,
				});
			}

			const chargeAmount = input.amountCents ?? invoice.balanceDue;
			if (chargeAmount <= 0 || chargeAmount > invoice.balanceDue) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message:
						"Payment amount must be greater than 0 and at most balance due.",
				});
			}

			const activeGateways = await ctx.db.query.tenantPaymentGateways.findMany({
				where: and(
					eq(tenantPaymentGateways.organizationId, invoice.organizationId),
					eq(tenantPaymentGateways.isActive, true),
				),
			});

			const gateway = input.provider
				? activeGateways.find((g) => g.provider === input.provider)
				: activeGateways[0];

			if (!gateway) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message:
						"No active online payment gateway configured for this merchant.",
				});
			}

			const secretKey = decryptSecret(gateway.encryptedSecretKey);
			const currency =
				org?.currency || (gateway.provider === "RAZORPAY" ? "INR" : "USD");

			if (gateway.provider === "RAZORPAY") {
				return createTenantRazorpayOrder({
					keyId: gateway.publicKey,
					keySecret: secretKey,
					amountCents: chargeAmount,
					currency,
					invoiceId: invoice.id,
					organizationId: invoice.organizationId,
					invoiceNumber: invoice.invoiceNumber,
					isTestMode: gateway.isTestMode,
				});
			}

			const baseUrl =
				input.returnUrl ||
				`${process.env.NEXTAUTH_URL || "http://localhost:3000"}/public/invoice/${invoice.id}`;

			return createTenantStripeCheckoutSession({
				publicKey: gateway.publicKey,
				secretKey,
				amountCents: chargeAmount,
				currency,
				invoiceId: invoice.id,
				organizationId: invoice.organizationId,
				invoiceNumber: invoice.invoiceNumber,
				successUrl: baseUrl,
				cancelUrl: baseUrl,
				customerEmail: invoice.contactEmail,
				isTestMode: gateway.isTestMode,
			});
		}),

	getPublicStatement: publicProcedure
		.input(z.object({ id: z.string() }))
		.query(async ({ ctx, input }) => {
			const statement = await ctx.db.query.statements.findFirst({
				where: eq(statements.id, input.id),
				with: {
					organization: true,
					company: true,
				},
			});

			if (!statement) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Statement not found",
				});
			}

			return statement;
		}),

	getCatalogue: publicProcedure
		.input(z.object({ orgId: z.string() }))
		.query(async ({ ctx, input }) => {
			const org = await ctx.db.query.organizations.findFirst({
				where: eq(organizations.id, input.orgId),
			});
			if (!org) throw new TRPCError({ code: "NOT_FOUND" });

			const catalogProducts = await ctx.db.query.products.findMany({
				where: and(
					eq(products.organizationId, input.orgId),
					eq(products.isPublic, true),
				),
			});

			return {
				organization: org,
				products: catalogProducts,
			};
		}),

	submitQuoteRequest: publicProcedure
		.input(
			z.object({
				orgId: z.string(),
				name: z.string().min(1),
				email: z.string().email(),
				phone: z.string().optional(),
				items: z
					.array(
						z.object({
							productId: z.string(),
							quantity: z.number().int().min(1),
							price: z.number().optional(),
						}),
					)
					.min(1),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const { orgId, name, email, phone, items } = input;

			// Verify organization exists and is active
			const org = await ctx.db.query.organizations.findFirst({
				where: eq(organizations.id, orgId),
			});
			if (!org || !org.isActive) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Organization not found or inactive",
				});
			}

			// Upsert contact based on email
			let contact = await ctx.db.query.contacts.findFirst({
				where: and(
					eq(contacts.organizationId, orgId),
					eq(contacts.email, email),
				),
			});

			if (!contact) {
				const parts = name.trim().split(" ");
				const [newContact] = await ctx.db
					.insert(contacts)
					.values({
						organizationId: orgId,
						firstName: parts[0] || name,
						lastName: parts.slice(1).join(" "),
						email: email,
						phone: phone,
					})
					.returning();
				contact = newContact;
			}

			// Fetch authentic products from database to prevent price manipulation
			const productIds = items.map((i) => i.productId);
			const dbProducts = await ctx.db.query.products.findMany({
				where: and(
					eq(products.organizationId, orgId),
					inArray(products.id, productIds),
				),
			});
			const productMap = new Map(dbProducts.map((p) => [p.id, p]));

			let totalAmount = 0;
			for (const item of items) {
				const product = productMap.get(item.productId);
				// If product exists in database, use its authentic unitPrice; otherwise fallback to non-negative item price
				const unitPrice = product
					? product.unitPrice
					: Math.max(0, item.price || 0);
				totalAmount += unitPrice * item.quantity;
			}

			const quoteNumber = `QTR-${Date.now().toString().slice(-6)}`;

			// Create Quote
			const [quote] = await ctx.db
				.insert(quotes)
				.values({
					organizationId: orgId,
					quoteNumber,
					companyId: contact?.companyId ?? null,
					status: "REQUESTED",
					date: new Date(),
					totalAmount: totalAmount,
				})
				.returning();

			if (!quote) {
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message: "Failed to create quote request",
				});
			}

			// Create Notification for the org
			const orgUsers = await ctx.db.query.organizationMembers.findMany({
				where: eq(organizationMembers.organizationId, orgId),
			});

			for (const member of orgUsers) {
				await ctx.db.insert(notifications).values({
					organizationId: orgId,
					userId: member.userId,
					title: "New Quote Request",
					message: `${name} requested a quote for ${items.length} items.`,
					link: `/crm/quotes/${quote.id}`,
				});
			}

			return { success: true, quoteId: quote.id };
		}),

	getClientPortalOverview: publicProcedure
		.input(
			z.object({
				orgId: z.string().min(1),
				email: z.string().email(),
			}),
		)
		.query(async ({ ctx, input }) => {
			const ip = getClientIp(ctx.headers ?? new Headers());
			const rl = await checkRateLimit(ip, {
				prefix: "public-portal-overview",
				maxRequests: 30,
				windowMs: 60_000,
				windowLabel: "1 m",
			});
			if (!rl.success) {
				throw new TRPCError({
					code: "TOO_MANY_REQUESTS",
					message: "Too many portal requests. Please try again shortly.",
				});
			}

			const org = await ctx.db.query.organizations.findFirst({
				where: eq(organizations.id, input.orgId),
			});
			if (!org || !org.isActive) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Workspace not found",
				});
			}

			const normalizedEmail = input.email.trim().toLowerCase();
			let company = await ctx.db.query.companies.findFirst({
				where: and(
					eq(companies.organizationId, input.orgId),
					eq(companies.email, normalizedEmail),
				),
			});

			if (!company) {
				const contact = await ctx.db.query.contacts.findFirst({
					where: and(
						eq(contacts.organizationId, input.orgId),
						eq(contacts.email, normalizedEmail),
					),
				});
				if (contact?.companyId) {
					company = await ctx.db.query.companies.findFirst({
						where: and(
							eq(companies.id, contact.companyId),
							eq(companies.organizationId, input.orgId),
						),
					});
				}
			}

			if (!company) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "No client account found for that email in this workspace.",
				});
			}

			const [subs, clientInvoices] = await Promise.all([
				ctx.db.query.clientSubscriptions.findMany({
					where: and(
						eq(clientSubscriptions.organizationId, input.orgId),
						eq(clientSubscriptions.companyId, company.id),
					),
					with: {
						product: true,
					},
					orderBy: [desc(clientSubscriptions.createdAt)],
				}),
				ctx.db.query.invoices.findMany({
					where: and(
						eq(invoices.organizationId, input.orgId),
						eq(invoices.companyId, company.id),
					),
					orderBy: [desc(invoices.createdAt)],
				}),
			]);

			const visibleInvoices = clientInvoices.filter(
				(i) => i.status !== "DRAFT",
			);
			const invoiceIds = visibleInvoices.map((i) => i.id);

			const clientPayments =
				invoiceIds.length > 0
					? await ctx.db.query.payments.findMany({
							where: and(
								eq(payments.organizationId, input.orgId),
								inArray(payments.invoiceId, invoiceIds),
							),
							orderBy: [desc(payments.paymentDate)],
						})
					: [];

			return {
				organization: {
					id: org.id,
					name: org.name,
					logoUrl: org.logoUrl,
					baseCurrency: org.baseCurrency,
				},
				company: {
					id: company.id,
					name: company.name,
					email: company.email || normalizedEmail,
				},
				subscriptions: subs.map((s) => ({
					id: s.id,
					productName: s.product?.name || "Recurring Plan",
					status: s.status,
					billingCycle: s.billingCycle,
					price: s.price,
					nextRenewalDate: s.nextRenewalDate,
					dunningStatus: s.dunningStatus,
				})),
				invoices: visibleInvoices.map((inv) => ({
					id: inv.id,
					invoiceNumber: inv.invoiceNumber,
					status: inv.status,
					totalAmount: inv.totalAmount,
					amountPaid: inv.amountPaid,
					balanceDue: inv.balanceDue,
					currency: inv.currency,
					dueDate: inv.dueDate,
					paidAt: inv.paidAt,
				})),
				payments: clientPayments.map((p) => ({
					id: p.id,
					invoiceId: p.invoiceId,
					amount: p.amount,
					currency: p.currency,
					paymentMethod: p.paymentMethod,
					referenceNumber: p.referenceNumber,
					paymentDate: p.paymentDate,
				})),
			};
		}),

	updateClientSubscriptionStatus: publicProcedure
		.input(
			z.object({
				orgId: z.string().min(1),
				email: z.string().email(),
				subscriptionId: z.string().min(1),
				action: z.enum(["CANCEL", "REACTIVATE"]),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const ip = getClientIp(ctx.headers ?? new Headers());
			const rl = await checkRateLimit(ip, {
				prefix: "public-portal-sub-toggle",
				maxRequests: 20,
				windowMs: 60_000,
				windowLabel: "1 m",
			});
			if (!rl.success) {
				throw new TRPCError({
					code: "TOO_MANY_REQUESTS",
					message: "Too many requests. Please try again shortly.",
				});
			}

			const normalizedEmail = input.email.trim().toLowerCase();
			let company = await ctx.db.query.companies.findFirst({
				where: and(
					eq(companies.organizationId, input.orgId),
					eq(companies.email, normalizedEmail),
				),
			});
			if (!company) {
				const contact = await ctx.db.query.contacts.findFirst({
					where: and(
						eq(contacts.organizationId, input.orgId),
						eq(contacts.email, normalizedEmail),
					),
				});
				if (contact?.companyId) {
					company = await ctx.db.query.companies.findFirst({
						where: and(
							eq(companies.id, contact.companyId),
							eq(companies.organizationId, input.orgId),
						),
					});
				}
			}

			if (!company) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Unauthorized client email.",
				});
			}

			const sub = await ctx.db.query.clientSubscriptions.findFirst({
				where: and(
					eq(clientSubscriptions.id, input.subscriptionId),
					eq(clientSubscriptions.organizationId, input.orgId),
					eq(clientSubscriptions.companyId, company.id),
				),
			});

			if (!sub) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Subscription not found.",
				});
			}

			const nextStatus = input.action === "CANCEL" ? "CANCELLED" : "ACTIVE";

			const [updated] = await ctx.db
				.update(clientSubscriptions)
				.set({
					status: nextStatus,
					updatedAt: new Date(),
				})
				.where(eq(clientSubscriptions.id, sub.id))
				.returning();

			await emitDomainEvent(ctx.db, {
				type:
					nextStatus === "CANCELLED"
						? "subscription.cancelled"
						: "subscription.active",
				organizationId: input.orgId,
				targetEntityId: sub.id,
				payload: {
					subscriptionId: sub.id,
					companyId: company.id,
					action: input.action,
					status: nextStatus,
				},
			}).catch(() => {});

			return { success: true, status: updated?.status ?? nextStatus };
		}),

	getPublicPaymentReceipt: publicProcedure
		.input(z.object({ paymentId: z.string().min(1) }))
		.query(async ({ ctx, input }) => {
			const payment = await ctx.db.query.payments.findFirst({
				where: eq(payments.id, input.paymentId),
			});
			if (!payment) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Payment receipt not found",
				});
			}

			const [invoice, org] = await Promise.all([
				ctx.db.query.invoices.findFirst({
					where: eq(invoices.id, payment.invoiceId),
					with: { company: true },
				}),
				ctx.db.query.organizations.findFirst({
					where: eq(organizations.id, payment.organizationId),
				}),
			]);

			return {
				payment,
				invoice: invoice
					? {
							id: invoice.id,
							invoiceNumber: invoice.invoiceNumber,
							totalAmount: invoice.totalAmount,
							balanceDue: invoice.balanceDue,
							status: invoice.status,
							company: invoice.company,
						}
					: null,
				organization: org
					? {
							id: org.id,
							name: org.name,
							logoUrl: org.logoUrl,
							gstin: org.gstin,
							addressStreet: org.addressStreet,
							addressCity: org.addressCity,
							addressState: org.addressState,
							addressCountry: org.addressCountry,
						}
					: null,
			};
		}),

	getPublicCatalogue: publicProcedure
		.input(z.object({ id: z.string() }))
		.query(async ({ ctx, input }) => {
			const catalogue = await ctx.db.query.productCatalogues.findFirst({
				where: eq(productCatalogues.id, input.id),
			});
			if (!catalogue || !catalogue.isPublic) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Catalogue not found or private",
				});
			}

			const ids = Array.isArray(catalogue.productIds)
				? (catalogue.productIds as string[])
				: [];
			const [org, items] = await Promise.all([
				ctx.db.query.organizations.findFirst({
					where: eq(organizations.id, catalogue.organizationId),
				}),
				ids.length > 0
					? ctx.db
							.select()
							.from(products)
							.where(
								and(
									eq(products.organizationId, catalogue.organizationId),
									inArray(products.id, ids),
								),
							)
					: Promise.resolve([]),
			]);

			return {
				catalogue,
				products: items,
				organization: org
					? {
							id: org.id,
							name: org.name,
							logoUrl: org.logoUrl,
							website: org.website,
							phone: org.phone,
							baseCurrency: org.baseCurrency,
						}
					: null,
			};
		}),
});
