import { expect, test } from "@playwright/test";
import superjson from "superjson";
import { loginViaUI } from "./helpers/auth";
import { E2E_FIXTURES, seedE2EData } from "./helpers/seed";

async function trpcMutate<T>(
	page: import("@playwright/test").Page,
	procedure: string,
	input: Record<string, unknown>,
): Promise<T> {
	const res = await page.request.post(`/api/trpc/${procedure}?batch=1`, {
		data: { "0": superjson.serialize(input) },
		headers: { "Content-Type": "application/json" },
	});
	expect(
		res.ok(),
		`tRPC ${procedure} failed with ${res.status()}`,
	).toBeTruthy();
	const body = (await res.json()) as Array<{
		result?: { data?: { json?: T } };
		error?: { message?: string };
	}>;
	if (body[0]?.error) {
		throw new Error(`tRPC ${procedure} error: ${body[0].error.message}`);
	}
	return body[0]?.result?.data?.json as T;
}

test.describe("CRM-to-Revenue End-to-End Flow", () => {
	test.beforeAll(async () => {
		await seedE2EData();
	});

	test("Company + POC -> Deal w/ SKU -> Quote -> Public E-Sign -> Invoice -> Payment -> $0 Ledger", async ({
		page,
		browser,
	}) => {
		await loginViaUI(page, E2E_FIXTURES.owner.email);

		// 1. Create Company + POC
		const company = await trpcMutate<{ id: string; name: string }>(
			page,
			"crm.createCompany",
			{
				name: "E2E Revenue Client Ltd",
				email: "billing@e2erevenue.test",
				industry: "Technology",
			},
		);
		expect(company.id).toBeTruthy();

		const poc = await trpcMutate<{ id: string }>(page, "crm.createContact", {
			firstName: "Alice",
			lastName: "Buyer",
			email: "alice@e2erevenue.test",
			companyId: company.id,
			isPrimaryPOC: true,
		});
		expect(poc.id).toBeTruthy();

		// 2. Create Deal with Product SKU
		const deal = await trpcMutate<{ id: string }>(page, "deals.createDeal", {
			organizationId: E2E_FIXTURES.owner.orgId,
			pipelineId: E2E_FIXTURES.pipelineId,
			title: "E2E Annual License Deal",
			value: 50000,
			stageId: E2E_FIXTURES.stageLeadId,
			companyId: company.id,
			contactId: poc.id,
		});
		expect(deal.id).toBeTruthy();

		// Verify Deal appears on /deals
		await page.goto("/deals");
		await expect(page.getByText("E2E Annual License Deal")).toBeVisible();

		// 3. Create Quote & mark SENT so public viewer is accessible
		const quote = await trpcMutate<{ id: string; quoteNumber: string }>(
			page,
			"billing.createQuote",
			{
				companyId: company.id,
				quoteNumber: "E2E-QT-001",
				title: "E2E Proposal",
				date: new Date(),
				dueDate: new Date(Date.now() + 14 * 86400_000),
				showTotalInPdf: true,
				showTotalInWords: false,
				lineItems: [
					{
						name: E2E_FIXTURES.productName,
						quantity: 1,
						unitPrice: 50000,
						amount: 50000,
					},
				],
				subtotal: 50000,
				taxPercent: 0,
				taxAmount: 0,
				totalAmount: 50000,
				status: "SENT",
			},
		);

		// 4. Open /public/quote/[id] unauthenticated & submit digital signature
		const publicContext = await browser.newContext();
		const publicPage = await publicContext.newPage();
		await publicPage.goto(`/public/quote/${quote.id}`);
		await expect(publicPage.getByText(quote.quoteNumber)).toBeVisible();

		await publicPage
			.getByRole("button", { name: /Accept & Sign Proposal/i })
			.click();
		await publicPage.locator("#signer-name").fill("Alice Buyer");

		const canvas = publicPage.locator("canvas");
		const box = await canvas.boundingBox();
		if (box) {
			await publicPage.mouse.move(box.x + 20, box.y + 30);
			await publicPage.mouse.down();
			await publicPage.mouse.move(box.x + 120, box.y + 60);
			await publicPage.mouse.up();
		}

		await publicPage.locator("#legal-consent").check();
		await publicPage.getByRole("button", { name: /Confirm & Sign/i }).click();
		await expect(
			publicPage.getByText(/Proposal Accepted & Digitally Signed/i),
		).toBeVisible();
		await publicContext.close();

		// 5. Convert Quote to Invoice & record full payment
		const invoice = await trpcMutate<{ id: string; invoiceNumber: string }>(
			page,
			"billing.convertToInvoice",
			{
				quoteId: quote.id,
			},
		);

		await trpcMutate(page, "billing.updateInvoiceStatus", {
			invoiceId: invoice.id,
			status: "SENT",
		});

		await trpcMutate(page, "billing.recordPayment", {
			invoiceId: invoice.id,
			amount: 50000,
			paymentMethod: "BANK_TRANSFER",
			paymentDate: new Date(),
			referenceNumber: "E2E-WIRE-001",
		});

		// 6. Verify /public/invoice/[id] shows PAID & Party Ledger on /clients/[id] shows $0.00
		await page.goto(`/public/invoice/${invoice.id}`);
		await expect(page.getByText(/^Paid$/i).first()).toBeVisible();

		await page.goto(`/clients/${company.id}`);
		await expect(
			page.getByRole("heading", { name: "E2E Revenue Client Ltd" }),
		).toBeVisible();
		await page.getByRole("tab", { name: /Ledger & Statements/i }).click();
		await expect(page.getByText(/\$0(\.00)?/).first()).toBeVisible();
	});
});
