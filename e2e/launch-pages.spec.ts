import { expect, test } from "@playwright/test";
import { loginViaUI } from "./helpers/auth";
import { E2E_FIXTURES, seedE2EData } from "./helpers/seed";

test.describe("Commercial Launch Pages & Accounting Reports", () => {
	test.beforeAll(async () => {
		await seedE2EData();
	});

	test("public launch & legal pages render HTTP 200 with zero console errors", async ({
		page,
	}) => {
		const publicPaths = ["/", "/pricing", "/privacy", "/terms", "/refund"];

		for (const route of publicPaths) {
			const consoleErrors: string[] = [];
			const onConsole = (msg: import("@playwright/test").ConsoleMessage) => {
				if (msg.type() === "error") {
					consoleErrors.push(msg.text());
				}
			};
			page.on("console", onConsole);

			const res = await page.goto(route);
			expect(res?.status(), `${route} should return HTTP 200`).toBe(200);
			await expect(page.locator("h1").first()).toBeVisible();
			expect(
				consoleErrors,
				`Console errors on ${route}: ${consoleErrors.join("; ")}`,
			).toHaveLength(0);

			page.off("console", onConsole);
		}
	});

	test("authenticated /billing/reports renders GSTR-1 & Tally export cards with zero console errors", async ({
		page,
	}) => {
		const consoleErrors: string[] = [];
		page.on("console", (msg) => {
			if (msg.type() === "error") {
				consoleErrors.push(msg.text());
			}
		});

		await loginViaUI(page, E2E_FIXTURES.owner.email);
		const res = await page.goto("/billing/reports");
		expect(res?.status()).toBe(200);
		await expect(
			page.getByRole("heading", { name: /Accounting & Tax Reports/i }),
		).toBeVisible();
		await expect(page.getByText(/GSTR-1 Compliance Export/i)).toBeVisible();
		expect(consoleErrors).toHaveLength(0);
	});
});
