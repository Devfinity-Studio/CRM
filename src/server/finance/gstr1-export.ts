import { and, eq, gte, lte } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type * as schema from "~/server/db/schema";
import { invoices, organizations } from "~/server/db/schema";

export interface Gstr1OrganizationInput {
	id: string;
	name: string;
	gstin?: string | null;
	addressState?: string | null;
	addressCountry?: string | null;
	baseCurrency?: string | null;
}

export interface Gstr1InvoiceLineItem {
	name?: string;
	hsnSacCode?: string | null;
	quantity?: number;
	unitPrice?: number;
	rate?: number;
	amount?: number;
}

export interface Gstr1InvoiceInput {
	id: string;
	invoiceNumber: string;
	createdAt: Date;
	status: string;
	subtotal: number; // minor units (paise/cents)
	taxPercent: number;
	taxAmount: number;
	totalAmount: number;
	currency?: string | null;
	exchangeRate?: string | number | null;
	baseCurrencyTotal?: string | null;
	creditNoteNumber?: string | null;
	creditNoteReason?: string | null;
	labels?: Record<string, unknown> | null;
	customFields?: Record<string, unknown> | null;
	lineItems?: Gstr1InvoiceLineItem[] | null;
	company?: {
		name?: string | null;
		gstin?: string | null;
		addressState?: string | null;
		addressCountry?: string | null;
		country?: string | null;
	} | null;
}

export interface Gstr1B2BRow {
	gstin: string;
	partyName: string;
	invoiceNumber: string;
	invoiceDate: string;
	placeOfSupply: string;
	reverseCharge: "Y" | "N";
	taxRate: number;
	taxableValue: number;
	cgst: number;
	sgst: number;
	igst: number;
	totalValue: number;
}

export interface Gstr1B2CLRow {
	invoiceNumber: string;
	invoiceDate: string;
	placeOfSupply: string;
	taxRate: number;
	taxableValue: number;
	igst: number;
	totalValue: number;
}

export interface Gstr1B2CSRow {
	placeOfSupply: string;
	taxRate: number;
	taxableValue: number;
	cgst: number;
	sgst: number;
	igst: number;
	totalValue: number;
}

export interface Gstr1ExportRow {
	invoiceNumber: string;
	invoiceDate: string;
	exportType: "WOPAY" | "WPAY";
	withLut: boolean;
	currency: string;
	foreignCurrencyValue: number;
	exchangeRate: number;
	taxableValueInr: number;
	igst: number;
	totalValueInr: number;
}

export interface Gstr1CreditNoteRow {
	creditNoteNumber: string;
	creditNoteDate: string;
	originalInvoiceNumber: string;
	originalInvoiceDate: string;
	gstin: string;
	partyName: string;
	reason: string;
	taxRate: number;
	taxableValue: number;
	cgst: number;
	sgst: number;
	igst: number;
	totalValue: number;
}

export interface Gstr1HsnRow {
	hsnSacCode: string;
	description: string;
	quantity: number;
	taxableValue: number;
	cgst: number;
	sgst: number;
	igst: number;
	totalTax: number;
	totalValue: number;
}

export interface TaxLiabilitySummary {
	cgst: number;
	sgst: number;
	igst: number;
	vat: number;
	salesTax: number;
	totalTax: number;
	taxableTurnover: number;
}

export interface Gstr1Report {
	organizationGstin: string;
	organizationName: string;
	filingPeriod: string;
	startDate: string;
	endDate: string;
	b2b: Gstr1B2BRow[];
	b2cl: Gstr1B2CLRow[];
	b2cs: Gstr1B2CSRow[];
	exports: Gstr1ExportRow[];
	creditNotes: Gstr1CreditNoteRow[];
	hsnSummary: Gstr1HsnRow[];
	taxLiability: TaxLiabilitySummary;
}

function round2(n: number): number {
	return Math.round((n + Number.EPSILON) * 100) / 100;
}

function formatDateIso(d: Date): string {
	return d.toISOString().slice(0, 10);
}

function csvEscape(val: string | number | boolean | null | undefined): string {
	const s = val === null || val === undefined ? "" : String(val);
	if (/[",\n\r]/.test(s)) {
		return `"${s.replace(/"/g, '""')}"`;
	}
	return s;
}

function splitGst(
	taxAmountMajor: number,
	orgState: string,
	posState: string,
): { cgst: number; sgst: number; igst: number; isInterState: boolean } {
	const isInterState =
		Boolean(orgState && posState) &&
		orgState.trim().toLowerCase() !== posState.trim().toLowerCase();

	if (isInterState) {
		return {
			cgst: 0,
			sgst: 0,
			igst: round2(taxAmountMajor),
			isInterState: true,
		};
	}

	const half = round2(taxAmountMajor / 2);
	const otherHalf = round2(taxAmountMajor - half);
	return {
		cgst: half,
		sgst: otherHalf,
		igst: 0,
		isInterState: false,
	};
}

export function classifyGstr1Invoices(params: {
	organization: Gstr1OrganizationInput;
	invoices: Gstr1InvoiceInput[];
	startDate: Date;
	endDate: Date;
}): Gstr1Report {
	const { organization, invoices: rawInvoices, startDate, endDate } = params;
	const orgState = (organization.addressState || "").trim();

	const b2b: Gstr1B2BRow[] = [];
	const b2cl: Gstr1B2CLRow[] = [];
	const b2csMap = new Map<string, Gstr1B2CSRow>();
	const exportsList: Gstr1ExportRow[] = [];
	const creditNotes: Gstr1CreditNoteRow[] = [];
	const hsnMap = new Map<string, Gstr1HsnRow>();

	const taxLiability: TaxLiabilitySummary = {
		cgst: 0,
		sgst: 0,
		igst: 0,
		vat: 0,
		salesTax: 0,
		totalTax: 0,
		taxableTurnover: 0,
	};

	const excludedStatuses = new Set(["DRAFT", "VOID", "CANCELLED"]);

	for (const inv of rawInvoices) {
		if (excludedStatuses.has(inv.status)) continue;

		const rate = Number(inv.exchangeRate || 1);
		const docCurrency = (inv.currency || "INR").toUpperCase();
		const taxableInr = round2((inv.subtotal / 100) * rate);
		const taxInr = round2((inv.taxAmount / 100) * rate);
		const totalInr = inv.baseCurrencyTotal
			? round2(Number(inv.baseCurrencyTotal))
			: round2((inv.totalAmount / 100) * rate);

		const buyerGstin = (inv.company?.gstin || "").trim().toUpperCase();
		const buyerName = (inv.company?.name || "Unregistered Buyer").trim();
		const buyerCountry = (
			inv.company?.addressCountry ||
			inv.company?.country ||
			"India"
		)
			.trim()
			.toLowerCase();
		const posState = (
			inv.company?.addressState ||
			orgState ||
			"Unspecified"
		).trim();
		const dateStr = formatDateIso(new Date(inv.createdAt));

		const labels = (inv.labels ?? {}) as Record<string, unknown>;
		const customFields = (inv.customFields ?? {}) as Record<string, unknown>;
		const reverseCharge: "Y" | "N" =
			labels.reverseCharge === true || customFields.reverseCharge === true
				? "Y"
				: "N";
		const taxType = String(
			labels.taxType || customFields.taxType || "GST",
		).toUpperCase();

		// Credit Notes (Table 9B)
		if (inv.status === "CREDIT_NOTE_ISSUED") {
			const split = splitGst(taxInr, orgState, posState);
			creditNotes.push({
				creditNoteNumber: inv.creditNoteNumber || `CN-${inv.invoiceNumber}`,
				creditNoteDate: dateStr,
				originalInvoiceNumber: inv.invoiceNumber,
				originalInvoiceDate: dateStr,
				gstin: buyerGstin,
				partyName: buyerName,
				reason: inv.creditNoteReason || "Sales Return / Adjustment",
				taxRate: inv.taxPercent,
				taxableValue: taxableInr,
				cgst: split.cgst,
				sgst: split.sgst,
				igst: split.igst,
				totalValue: totalInr,
			});
			continue;
		}

		// Update Tax Liability Summary
		taxLiability.taxableTurnover = round2(
			taxLiability.taxableTurnover + taxableInr,
		);
		if (taxType === "VAT") {
			taxLiability.vat = round2(taxLiability.vat + taxInr);
		} else if (taxType === "SALES_TAX") {
			taxLiability.salesTax = round2(taxLiability.salesTax + taxInr);
		} else {
			const split = splitGst(taxInr, orgState, posState);
			taxLiability.cgst = round2(taxLiability.cgst + split.cgst);
			taxLiability.sgst = round2(taxLiability.sgst + split.sgst);
			taxLiability.igst = round2(taxLiability.igst + split.igst);
		}
		taxLiability.totalTax = round2(taxLiability.totalTax + taxInr);

		// Exports (Table 6A): foreign currency or non-India buyer without domestic GSTIN
		const isExport =
			(docCurrency !== "INR" ||
				(buyerCountry !== "" &&
					buyerCountry !== "india" &&
					buyerCountry !== "in")) &&
			!buyerGstin;

		if (isExport) {
			const withLut = taxInr === 0 || labels.withLut !== false;
			exportsList.push({
				invoiceNumber: inv.invoiceNumber,
				invoiceDate: dateStr,
				exportType: withLut ? "WOPAY" : "WPAY",
				withLut,
				currency: docCurrency,
				foreignCurrencyValue: round2(inv.totalAmount / 100),
				exchangeRate: rate,
				taxableValueInr: taxableInr,
				igst: taxInr,
				totalValueInr: totalInr,
			});
		} else if (buyerGstin) {
			// B2B (Table 4)
			const split = splitGst(taxInr, orgState, posState);
			b2b.push({
				gstin: buyerGstin,
				partyName: buyerName,
				invoiceNumber: inv.invoiceNumber,
				invoiceDate: dateStr,
				placeOfSupply: posState,
				reverseCharge,
				taxRate: inv.taxPercent,
				taxableValue: taxableInr,
				cgst: split.cgst,
				sgst: split.sgst,
				igst: split.igst,
				totalValue: totalInr,
			});
		} else {
			const split = splitGst(taxInr, orgState, posState);
			// B2C Large (Table 5): Inter-state unregistered > ₹1,00,000
			if (split.isInterState && totalInr > 100_000) {
				b2cl.push({
					invoiceNumber: inv.invoiceNumber,
					invoiceDate: dateStr,
					placeOfSupply: posState,
					taxRate: inv.taxPercent,
					taxableValue: taxableInr,
					igst: split.igst,
					totalValue: totalInr,
				});
			} else {
				// B2C Small (Table 7): Consolidated rate-wise summary
				const key = `${posState}::${inv.taxPercent}`;
				const existing = b2csMap.get(key) ?? {
					placeOfSupply: posState,
					taxRate: inv.taxPercent,
					taxableValue: 0,
					cgst: 0,
					sgst: 0,
					igst: 0,
					totalValue: 0,
				};
				existing.taxableValue = round2(existing.taxableValue + taxableInr);
				existing.cgst = round2(existing.cgst + split.cgst);
				existing.sgst = round2(existing.sgst + split.sgst);
				existing.igst = round2(existing.igst + split.igst);
				existing.totalValue = round2(existing.totalValue + totalInr);
				b2csMap.set(key, existing);
			}
		}

		// HSN Summary (Table 12)
		const lineItems = Array.isArray(inv.lineItems) ? inv.lineItems : [];
		const split = splitGst(taxInr, orgState, posState);
		if (lineItems.length === 0) {
			const code = "UNSPECIFIED";
			const existing = hsnMap.get(code) ?? {
				hsnSacCode: code,
				description: "General Services / Goods",
				quantity: 0,
				taxableValue: 0,
				cgst: 0,
				sgst: 0,
				igst: 0,
				totalTax: 0,
				totalValue: 0,
			};
			existing.quantity += 1;
			existing.taxableValue = round2(existing.taxableValue + taxableInr);
			existing.cgst = round2(existing.cgst + split.cgst);
			existing.sgst = round2(existing.sgst + split.sgst);
			existing.igst = round2(existing.igst + split.igst);
			existing.totalTax = round2(existing.totalTax + taxInr);
			existing.totalValue = round2(existing.totalValue + totalInr);
			hsnMap.set(code, existing);
		} else {
			const lineSubtotalSum = lineItems.reduce(
				(sum, li) => sum + Number(li.amount || 0),
				0,
			);
			for (const li of lineItems) {
				const code = (li.hsnSacCode || "UNSPECIFIED").trim();
				const liQty = Number(li.quantity || 1);
				const liShare =
					lineSubtotalSum > 0
						? Number(li.amount || 0) / lineSubtotalSum
						: 1 / lineItems.length;
				const liTaxable = round2(taxableInr * liShare);
				const liTax = round2(taxInr * liShare);
				const liSplit = splitGst(liTax, orgState, posState);

				const existing = hsnMap.get(code) ?? {
					hsnSacCode: code,
					description: li.name || "Item",
					quantity: 0,
					taxableValue: 0,
					cgst: 0,
					sgst: 0,
					igst: 0,
					totalTax: 0,
					totalValue: 0,
				};
				existing.quantity += liQty;
				existing.taxableValue = round2(existing.taxableValue + liTaxable);
				existing.cgst = round2(existing.cgst + liSplit.cgst);
				existing.sgst = round2(existing.sgst + liSplit.sgst);
				existing.igst = round2(existing.igst + liSplit.igst);
				existing.totalTax = round2(existing.totalTax + liTax);
				existing.totalValue = round2(existing.totalValue + liTaxable + liTax);
				hsnMap.set(code, existing);
			}
		}
	}

	const fpMonth = String(startDate.getUTCMonth() + 1).padStart(2, "0");
	const fpYear = String(startDate.getUTCFullYear());

	return {
		organizationGstin: organization.gstin || "",
		organizationName: organization.name,
		filingPeriod: `${fpMonth}${fpYear}`,
		startDate: formatDateIso(startDate),
		endDate: formatDateIso(endDate),
		b2b,
		b2cl,
		b2cs: Array.from(b2csMap.values()),
		exports: exportsList,
		creditNotes,
		hsnSummary: Array.from(hsnMap.values()),
		taxLiability,
	};
}

/**
 * Queries DB for finalized invoices in [startDate, endDate] and builds the GSTR-1 report.
 */
export async function generateGstr1Report(
	db: PostgresJsDatabase<typeof schema>,
	params: { organizationId: string; startDate: Date; endDate: Date },
): Promise<Gstr1Report> {
	const org = await db.query.organizations.findFirst({
		where: eq(organizations.id, params.organizationId),
	});
	if (!org) {
		throw new Error("Organization not found");
	}

	const rows = await db.query.invoices.findMany({
		where: and(
			eq(invoices.organizationId, params.organizationId),
			gte(invoices.createdAt, params.startDate),
			lte(invoices.createdAt, params.endDate),
		),
		with: {
			company: true,
		},
	});

	return classifyGstr1Invoices({
		organization: org,
		invoices: rows as unknown as Gstr1InvoiceInput[],
		startDate: params.startDate,
		endDate: params.endDate,
	});
}

/**
 * Formats GSTR-1 Report into GST Offline Tool JSON schema.
 */
export function toGstr1Json(report: Gstr1Report): string {
	const b2bGrouped = new Map<string, Gstr1B2BRow[]>();
	for (const row of report.b2b) {
		const list = b2bGrouped.get(row.gstin) ?? [];
		list.push(row);
		b2bGrouped.set(row.gstin, list);
	}

	const payload = {
		gstin: report.organizationGstin,
		fp: report.filingPeriod,
		b2b: Array.from(b2bGrouped.entries()).map(([ctin, invs]) => ({
			ctin,
			inv: invs.map((i) => ({
				inum: i.invoiceNumber,
				idt: i.invoiceDate,
				val: i.totalValue,
				pos: i.placeOfSupply,
				rchrg: i.reverseCharge,
				itms: [
					{
						num: 1,
						itm_det: {
							rt: i.taxRate,
							txval: i.taxableValue,
							iamt: i.igst,
							camt: i.cgst,
							samt: i.sgst,
						},
					},
				],
			})),
		})),
		b2cl: report.b2cl.map((i) => ({
			pos: i.placeOfSupply,
			inv: [
				{
					inum: i.invoiceNumber,
					idt: i.invoiceDate,
					val: i.totalValue,
					itms: [
						{
							num: 1,
							itm_det: {
								rt: i.taxRate,
								txval: i.taxableValue,
								iamt: i.igst,
							},
						},
					],
				},
			],
		})),
		b2cs: report.b2cs.map((s) => ({
			sply_ty: s.igst > 0 ? "INTER" : "INTRA",
			pos: s.placeOfSupply,
			rt: s.taxRate,
			txval: s.taxableValue,
			iamt: s.igst,
			camt: s.cgst,
			samt: s.sgst,
		})),
		exp: [
			{
				exp_typ: "WOPAY",
				inv: report.exports.map((e) => ({
					inum: e.invoiceNumber,
					idt: e.invoiceDate,
					val: e.totalValueInr,
					currency: e.currency,
					foreign_val: e.foreignCurrencyValue,
					itms: [
						{
							txval: e.taxableValueInr,
							iamt: e.igst,
						},
					],
				})),
			},
		],
		cdnr: report.creditNotes.map((cn) => ({
			ctin: cn.gstin,
			nt: [
				{
					nt_num: cn.creditNoteNumber,
					nt_dt: cn.creditNoteDate,
					inum: cn.originalInvoiceNumber,
					idt: cn.originalInvoiceDate,
					val: cn.totalValue,
					itms: [
						{
							num: 1,
							itm_det: {
								rt: cn.taxRate,
								txval: cn.taxableValue,
								iamt: cn.igst,
								camt: cn.cgst,
								samt: cn.sgst,
							},
						},
					],
				},
			],
		})),
		hsn: {
			data: report.hsnSummary.map((h, idx) => ({
				num: idx + 1,
				hsn_sc: h.hsnSacCode,
				desc: h.description,
				qty: h.quantity,
				txval: h.taxableValue,
				iamt: h.igst,
				camt: h.cgst,
				samt: h.sgst,
				val: h.totalValue,
			})),
		},
	};

	return JSON.stringify(payload, null, 2);
}

/**
 * Formats GSTR-1 Report as a consolidated multi-section CSV.
 */
export function toGstr1Csv(report: Gstr1Report): string {
	const header = [
		"Section",
		"GSTIN",
		"Party Name",
		"Invoice/Note No",
		"Date",
		"Place of Supply",
		"HSN/SAC",
		"Qty",
		"Tax Rate %",
		"Taxable Value",
		"CGST",
		"SGST",
		"IGST",
		"Total Value",
		"Extra",
	].join(",");

	const lines: string[] = [header];

	for (const r of report.b2b) {
		lines.push(
			[
				"B2B",
				r.gstin,
				r.partyName,
				r.invoiceNumber,
				r.invoiceDate,
				r.placeOfSupply,
				"",
				"",
				r.taxRate,
				r.taxableValue,
				r.cgst,
				r.sgst,
				r.igst,
				r.totalValue,
				`RCM:${r.reverseCharge}`,
			]
				.map(csvEscape)
				.join(","),
		);
	}

	for (const r of report.b2cl) {
		lines.push(
			[
				"B2CL",
				"",
				"Unregistered",
				r.invoiceNumber,
				r.invoiceDate,
				r.placeOfSupply,
				"",
				"",
				r.taxRate,
				r.taxableValue,
				0,
				0,
				r.igst,
				r.totalValue,
				"",
			]
				.map(csvEscape)
				.join(","),
		);
	}

	for (const r of report.b2cs) {
		lines.push(
			[
				"B2CS",
				"",
				"Consolidated",
				"",
				report.endDate,
				r.placeOfSupply,
				"",
				"",
				r.taxRate,
				r.taxableValue,
				r.cgst,
				r.sgst,
				r.igst,
				r.totalValue,
				"",
			]
				.map(csvEscape)
				.join(","),
		);
	}

	for (const r of report.exports) {
		lines.push(
			[
				"EXP",
				"",
				"Export",
				r.invoiceNumber,
				r.invoiceDate,
				"Export",
				"",
				"",
				0,
				r.taxableValueInr,
				0,
				0,
				r.igst,
				r.totalValueInr,
				`${r.exportType}:${r.currency} ${r.foreignCurrencyValue}`,
			]
				.map(csvEscape)
				.join(","),
		);
	}

	for (const r of report.creditNotes) {
		lines.push(
			[
				"CDNR",
				r.gstin,
				r.partyName,
				r.creditNoteNumber,
				r.creditNoteDate,
				"",
				"",
				"",
				r.taxRate,
				r.taxableValue,
				r.cgst,
				r.sgst,
				r.igst,
				r.totalValue,
				`Orig:${r.originalInvoiceNumber}`,
			]
				.map(csvEscape)
				.join(","),
		);
	}

	for (const r of report.hsnSummary) {
		lines.push(
			[
				"HSN",
				"",
				r.description,
				"",
				report.endDate,
				"",
				r.hsnSacCode,
				r.quantity,
				"",
				r.taxableValue,
				r.cgst,
				r.sgst,
				r.igst,
				r.totalValue,
				"",
			]
				.map(csvEscape)
				.join(","),
		);
	}

	return lines.join("\n");
}

/**
 * Generates Tally / Accounting Sales Register CSV:
 * Date, Voucher No, Party Name, GSTIN, Taxable Value, CGST, SGST, IGST, Total, Status
 */
export function toSalesRegisterCsv(
	rawInvoices: Gstr1InvoiceInput[],
	orgState: string,
): string {
	const header = [
		"Date",
		"Voucher No",
		"Party Name",
		"GSTIN",
		"Taxable Value",
		"CGST",
		"SGST",
		"IGST",
		"Total",
		"Status",
	].join(",");

	const lines: string[] = [header];

	for (const inv of rawInvoices) {
		if (inv.status === "DRAFT") continue;
		const rate = Number(inv.exchangeRate || 1);
		const taxable = round2((inv.subtotal / 100) * rate);
		const tax = round2((inv.taxAmount / 100) * rate);
		const total = inv.baseCurrencyTotal
			? round2(Number(inv.baseCurrencyTotal))
			: round2((inv.totalAmount / 100) * rate);
		const posState = (inv.company?.addressState || orgState || "").trim();
		const split = splitGst(tax, orgState, posState);

		lines.push(
			[
				formatDateIso(new Date(inv.createdAt)),
				inv.invoiceNumber,
				inv.company?.name || "Unregistered",
				inv.company?.gstin || "",
				taxable.toFixed(2),
				split.cgst.toFixed(2),
				split.sgst.toFixed(2),
				split.igst.toFixed(2),
				total.toFixed(2),
				inv.status,
			]
				.map(csvEscape)
				.join(","),
		);
	}

	return lines.join("\n");
}
