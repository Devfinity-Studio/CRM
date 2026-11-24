import { TRPCError } from "@trpc/server";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { companies, contacts } from "~/server/db/schema";
import {
	decryptPII,
	encryptPII,
	maskAadhaar,
	maskPan,
	maskPassport,
} from "~/server/security/encryption";

export async function getCompaniesForTenant(
	db: any,
	organizationId: string,
	options?: { search?: string; limit?: number; offset?: number },
) {
	const conditions = [eq(companies.organizationId, organizationId)];

	if (options?.search?.trim()) {
		const q = `%${options.search.trim()}%`;
		conditions.push(or(ilike(companies.name, q), ilike(companies.email, q))!);
	}

	return db.query.companies.findMany({
		where: and(...conditions),
		orderBy: [desc(companies.createdAt)],
		limit: options?.limit ?? 50,
		offset: options?.offset ?? 0,
	});
}

export async function getCompanyById(
	db: any,
	organizationId: string,
	companyId: string,
) {
	const company = await db.query.companies.findFirst({
		where: and(
			eq(companies.id, companyId),
			eq(companies.organizationId, organizationId),
		),
	});

	if (!company) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Company not found in current organization.",
		});
	}

	return company;
}

export async function getContactsForTenant(
	db: any,
	organizationId: string,
	options?: {
		companyId?: string;
		search?: string;
		limit?: number;
		offset?: number;
		includeSensitive?: boolean;
	},
) {
	const conditions = [eq(contacts.organizationId, organizationId)];

	if (options?.companyId) {
		conditions.push(eq(contacts.companyId, options.companyId));
	}

	if (options?.search?.trim()) {
		const q = `%${options.search.trim()}%`;
		conditions.push(
			or(
				ilike(contacts.firstName, q),
				ilike(contacts.lastName, q),
				ilike(contacts.email, q),
			)!,
		);
	}

	const rawContacts = await db.query.contacts.findMany({
		where: and(...conditions),
		orderBy: [desc(contacts.createdAt)],
		limit: options?.limit ?? 50,
		offset: options?.offset ?? 0,
	});

	// Transform PII transparently
	return rawContacts.map((c: any) => {
		const panDecrypted = c.pan ? decryptPII(c.pan) : null;
		const aadhaarDecrypted = c.aadhaar ? decryptPII(c.aadhaar) : null;
		const passportDecrypted = c.passport ? decryptPII(c.passport) : null;

		return {
			...c,
			pan: options?.includeSensitive ? panDecrypted : maskPan(panDecrypted),
			aadhaar: options?.includeSensitive
				? aadhaarDecrypted
				: maskAadhaar(aadhaarDecrypted),
			passport: options?.includeSensitive
				? passportDecrypted
				: maskPassport(passportDecrypted),
		};
	});
}

export async function getContactById(
	db: any,
	organizationId: string,
	contactId: string,
	includeSensitive = false,
) {
	const contact = await db.query.contacts.findFirst({
		where: and(
			eq(contacts.id, contactId),
			eq(contacts.organizationId, organizationId),
		),
	});

	if (!contact) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Contact not found in current organization.",
		});
	}

	const panDecrypted = contact.pan ? decryptPII(contact.pan) : null;
	const aadhaarDecrypted = contact.aadhaar ? decryptPII(contact.aadhaar) : null;
	const passportDecrypted = contact.passport
		? decryptPII(contact.passport)
		: null;

	return {
		...contact,
		pan: includeSensitive ? panDecrypted : maskPan(panDecrypted),
		aadhaar: includeSensitive ? aadhaarDecrypted : maskAadhaar(aadhaarDecrypted),
		passport: includeSensitive
			? passportDecrypted
			: maskPassport(passportDecrypted),
	};
}
