import { TRPCError } from "@trpc/server";
import { and, desc, eq } from "drizzle-orm";
import {
	clientSubscriptions,
	invoices,
	payments,
	products,
	quotes,
} from "~/server/db/schema";

export async function getInvoicesForTenant(
	db: any,
	organizationId: string,
	options?: { status?: string; limit?: number; offset?: number },
) {
	const conditions = [eq(invoices.organizationId, organizationId)];

	if (options?.status) {
		conditions.push(eq(invoices.status, options.status as any));
	}

	return db.query.invoices.findMany({
		where: and(...conditions),
		orderBy: [desc(invoices.createdAt)],
		limit: options?.limit ?? 50,
		offset: options?.offset ?? 0,
		with: {
			company: true,
			deal: true,
		},
	});
}

export async function getInvoiceById(
	db: any,
	organizationId: string,
	invoiceId: string,
) {
	const invoice = await db.query.invoices.findFirst({
		where: and(
			eq(invoices.id, invoiceId),
			eq(invoices.organizationId, organizationId),
		),
		with: {
			company: true,
			deal: true,
		},
	});

	if (!invoice) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Invoice not found in current organization.",
		});
	}

	return invoice;
}

export async function getQuotesForTenant(
	db: any,
	organizationId: string,
	options?: { limit?: number; offset?: number },
) {
	return db.query.quotes.findMany({
		where: eq(quotes.organizationId, organizationId),
		orderBy: [desc(quotes.createdAt)],
		limit: options?.limit ?? 50,
		offset: options?.offset ?? 0,
		with: {
			company: true,
		},
	});
}

export async function getQuoteById(
	db: any,
	organizationId: string,
	quoteId: string,
) {
	const quote = await db.query.quotes.findFirst({
		where: and(
			eq(quotes.id, quoteId),
			eq(quotes.organizationId, organizationId),
		),
		with: {
			company: true,
		},
	});

	if (!quote) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Quote not found in current organization.",
		});
	}

	return quote;
}

export async function getProductsForTenant(
	db: any,
	organizationId: string,
	options?: { isPublicOnly?: boolean; limit?: number; offset?: number },
) {
	const conditions = [eq(products.organizationId, organizationId)];

	if (options?.isPublicOnly) {
		conditions.push(eq(products.isPublic, true));
	}

	return db.query.products.findMany({
		where: and(...conditions),
		orderBy: [desc(products.createdAt)],
		limit: options?.limit ?? 100,
		offset: options?.offset ?? 0,
	});
}

export async function getClientSubscriptionsForTenant(
	db: any,
	organizationId: string,
) {
	return db.query.clientSubscriptions.findMany({
		where: eq(clientSubscriptions.organizationId, organizationId),
		orderBy: [desc(clientSubscriptions.createdAt)],
		with: {
			company: true,
			product: true,
		},
	});
}
