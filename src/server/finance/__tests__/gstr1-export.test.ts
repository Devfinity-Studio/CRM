import { describe, expect, it } from "vitest";
import {
	classifyGstr1Invoices,
	type Gstr1InvoiceInput,
	toGstr1Csv,
	toGstr1Json,
	toSalesRegisterCsv,
} from "~/server/finance/gstr1-export";

describe("Phase 72: GSTR-1 Compliance & Sales Register Export", () => {
	const org = {
		id: "org-in",
		name: "Devfinity India Pvt Ltd",
		gstin: "29ABCDE1234F1Z5",
		addressState: "Karnataka",
		addressCountry: "India",
		baseCurrency: "INR",
	};

	const startDate = new Date("2026-12-01T00:00:00Z");
	const endDate = new Date("2026-12-31T23:59:59Z");

	const sampleInvoices: Gstr1InvoiceInput[] = [
		// 1. B2B Intra-state (CGST + SGST)
		{
			id: "inv-b2b",
			invoiceNumber: "INV-B2B-01",
			createdAt: new Date("2026-12-05T10:00:00Z"),
			status: "SENT",
			subtotal: 1_000_000, // ₹10,000
			taxPercent: 18,
			taxAmount: 180_000, // ₹1,800
			totalAmount: 1_180_000, // ₹11,800
			currency: "INR",
			exchangeRate: "1.000000",
			lineItems: [
				{
					name: "CRM SaaS",
					hsnSacCode: "998314",
					quantity: 2,
					amount: 1_000_000,
				},
			],
			company: {
				name: "Acme Tech India",
				gstin: "29ZZZZZ9999Z1Z1",
				addressState: "Karnataka",
				addressCountry: "India",
			},
		},
		// 2. B2C Large (> ₹1,00,000 inter-state unregistered)
		{
			id: "inv-b2cl",
			invoiceNumber: "INV-B2CL-01",
			createdAt: new Date("2026-12-08T10:00:00Z"),
			status: "PAID",
			subtotal: 12_000_000, // ₹1,20,000
			taxPercent: 18,
			taxAmount: 2_160_000, // ₹21,600 IGST
			totalAmount: 14_160_000, // ₹1,41,600
			currency: "INR",
			exchangeRate: "1.000000",
			lineItems: [
				{
					name: "Enterprise Onboarding",
					hsnSacCode: "998314",
					quantity: 1,
					amount: 12_000_000,
				},
			],
			company: {
				name: "Unregistered Mumbai Client",
				gstin: null,
				addressState: "Maharashtra",
				addressCountry: "India",
			},
		},
		// 3. B2C Small (remaining unregistered)
		{
			id: "inv-b2cs",
			invoiceNumber: "INV-B2CS-01",
			createdAt: new Date("2026-12-10T10:00:00Z"),
			status: "PAID",
			subtotal: 500_000, // ₹5,000
			taxPercent: 18,
			taxAmount: 90_000, // ₹900
			totalAmount: 590_000, // ₹5,900
			currency: "INR",
			exchangeRate: "1.000000",
			lineItems: [
				{
					name: "Support Pack",
					hsnSacCode: "998313",
					quantity: 1,
					amount: 500_000,
				},
			],
			company: {
				name: "Retail Walkin",
				gstin: null,
				addressState: "Karnataka",
				addressCountry: "India",
			},
		},
		// 4. Export with LUT (Table 6A)
		{
			id: "inv-exp",
			invoiceNumber: "INV-EXP-01",
			createdAt: new Date("2026-12-12T10:00:00Z"),
			status: "SENT",
			subtotal: 100_000, // $1,000
			taxPercent: 0,
			taxAmount: 0,
			totalAmount: 100_000,
			currency: "USD",
			exchangeRate: "84.000000",
			baseCurrencyTotal: "84000.00",
			lineItems: [
				{
					name: "Global License",
					hsnSacCode: "998314",
					quantity: 1,
					amount: 100_000,
				},
			],
			company: {
				name: "US Corp",
				gstin: null,
				addressState: "California",
				addressCountry: "United States",
			},
		},
		// 5. Credit Note (Table 9B)
		{
			id: "inv-cn",
			invoiceNumber: "INV-B2B-01",
			creditNoteNumber: "CN-2026-01",
			creditNoteReason: "Partial refund",
			createdAt: new Date("2026-12-15T10:00:00Z"),
			status: "CREDIT_NOTE_ISSUED",
			subtotal: 200_000, // ₹2,000
			taxPercent: 18,
			taxAmount: 36_000, // ₹360
			totalAmount: 236_000, // ₹2,360
			currency: "INR",
			exchangeRate: "1.000000",
			company: {
				name: "Acme Tech India",
				gstin: "29ZZZZZ9999Z1Z1",
				addressState: "Karnataka",
				addressCountry: "India",
			},
		},
		// 6. Draft (must be excluded)
		{
			id: "inv-draft",
			invoiceNumber: "INV-DRAFT",
			createdAt: new Date("2026-12-16T10:00:00Z"),
			status: "DRAFT",
			subtotal: 100_000,
			taxPercent: 18,
			taxAmount: 18_000,
			totalAmount: 118_000,
			currency: "INR",
		},
	];

	it("classifies B2B, B2C Large, B2C Small, Exports LUT, Credit Notes, and HSN Summary accurately", () => {
		const report = classifyGstr1Invoices({
			organization: org,
			invoices: sampleInvoices,
			startDate,
			endDate,
		});

		// B2B Table 4
		expect(report.b2b).toHaveLength(1);
		expect(report.b2b[0]!.cgst).toBe(900);
		expect(report.b2b[0]!.sgst).toBe(900);
		expect(report.b2b[0]!.igst).toBe(0);

		// B2C Large Table 5
		expect(report.b2cl).toHaveLength(1);
		expect(report.b2cl[0]!.totalValue).toBe(141_600);
		expect(report.b2cl[0]!.igst).toBe(21_600);

		// B2C Small Table 7
		expect(report.b2cs).toHaveLength(1);
		expect(report.b2cs[0]!.totalValue).toBe(5_900);

		// Exports Table 6A
		expect(report.exports).toHaveLength(1);
		expect(report.exports[0]!.exportType).toBe("WOPAY");
		expect(report.exports[0]!.withLut).toBe(true);
		expect(report.exports[0]!.foreignCurrencyValue).toBe(1000);
		expect(report.exports[0]!.totalValueInr).toBe(84_000);

		// Credit Notes Table 9B
		expect(report.creditNotes).toHaveLength(1);
		expect(report.creditNotes[0]!.creditNoteNumber).toBe("CN-2026-01");
		expect(report.creditNotes[0]!.originalInvoiceNumber).toBe("INV-B2B-01");

		// HSN Summary Table 12 (998314 = qty 4, 998313 = qty 1)
		const hsn998314 = report.hsnSummary.find((h) => h.hsnSacCode === "998314");
		expect(hsn998314?.quantity).toBe(4);
		expect(hsn998314?.taxableValue).toBe(214_000);

		// Tax Liability Summary
		expect(report.taxLiability.cgst).toBe(1350);
		expect(report.taxLiability.sgst).toBe(1350);
		expect(report.taxLiability.igst).toBe(21_600);
		expect(report.taxLiability.totalTax).toBe(24_300);
	});

	it("exports valid GST Offline JSON, GSTR-1 CSV, and Tally Sales Register CSV", () => {
		const report = classifyGstr1Invoices({
			organization: org,
			invoices: sampleInvoices,
			startDate,
			endDate,
		});

		const json = JSON.parse(toGstr1Json(report)) as Record<string, any>;
		expect(json.gstin).toBe("29ABCDE1234F1Z5");
		expect(json.fp).toBe("122026");
		expect(json.b2b).toHaveLength(1);
		expect(json.hsn.data).toHaveLength(2);

		const csv = toGstr1Csv(report);
		expect(csv).toContain("Section,GSTIN,Party Name");
		expect(csv).toContain("B2B,29ZZZZZ9999Z1Z1");
		expect(csv).toContain("HSN,,CRM SaaS");

		const registerCsv = toSalesRegisterCsv(sampleInvoices, "Karnataka");
		expect(registerCsv).toContain(
			"Date,Voucher No,Party Name,GSTIN,Taxable Value,CGST,SGST,IGST,Total,Status",
		);
		expect(registerCsv).not.toContain("INV-DRAFT");
	});
});
