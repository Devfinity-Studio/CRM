import { expect, test } from "@playwright/test";
import { E2E_FIXTURES, seedE2EData } from "./helpers/seed";

test.describe("Security Guards & Cron Endpoints", () => {
	test.beforeAll(async () => {
		await seedE2EData();
	});

	test("cron endpoints reject missing token with 401 and accept valid CRON_SECRET with 200", async ({
		request,
	}) => {
		const cronSecret = process.env.CRON_SECRET || "";
		expect(cronSecret.length).toBeGreaterThanOrEqual(32);

		const outboxNoAuth = await request.get("/api/cron/process-outbox");
		expect(outboxNoAuth.status()).toBe(401);

		const outboxWithAuth = await request.get("/api/cron/process-outbox", {
			headers: { Authorization: `Bearer ${cronSecret}` },
		});
		expect(outboxWithAuth.status()).toBe(200);

		const autoNoAuth = await request.get("/api/cron/process-automations");
		expect(autoNoAuth.status()).toBe(401);

		const autoWithAuth = await request.get("/api/cron/process-automations", {
			headers: { Authorization: `Bearer ${cronSecret}` },
		});
		expect(autoWithAuth.status()).toBe(200);
	});

	test("blocks public viewing of DRAFT invoices", async ({ page }) => {
		await page.goto(`/public/invoice/${E2E_FIXTURES.draftInvoiceId}`);
		await expect(
			page.getByText(/This invoice is not ready for viewing yet/i),
		).toBeVisible();
	});
});
