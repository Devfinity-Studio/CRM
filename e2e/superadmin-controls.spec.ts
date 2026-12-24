import { expect, test } from "@playwright/test";
import { loginViaUI } from "./helpers/auth";
import {
	E2E_FIXTURES,
	ensureMaintenanceModeOff,
	seedE2EData,
} from "./helpers/seed";

test.describe("SuperAdmin Control Plane & Maintenance Mode", () => {
	test.beforeAll(async () => {
		await seedE2EData();
	});

	test.afterAll(async () => {
		await ensureMaintenanceModeOff();
	});

	test("toggles feature flags, seeds tax rules, verifies audit log, and toggles maintenance mode", async ({
		page,
		browser,
	}) => {
		await loginViaUI(page, E2E_FIXTURES.superadmin.email);

		// 1. Toggle a feature flag in /superadmin/features
		await page.goto("/superadmin/features");
		await expect(page.getByText(/Feature Flags/i).first()).toBeVisible();
		const firstSwitch = page.locator('[role="switch"]').first();
		await expect(firstSwitch).toBeEnabled();
		await Promise.all([
			page.waitForResponse(
				(r) =>
					r.url().includes("superadmin.updateGlobalFeatureFlags") &&
					r.status() === 200,
			),
			firstSwitch.click(),
		]);
		// Restore it back after reload so mutation/refetch state is clean
		await page.reload();
		const restoreSwitch = page.locator('[role="switch"]').first();
		await expect(restoreSwitch).toBeEnabled();
		await Promise.all([
			page.waitForResponse(
				(r) =>
					r.url().includes("superadmin.updateGlobalFeatureFlags") &&
					r.status() === 200,
			),
			restoreSwitch.click(),
		]);

		// 2. Seed tax rules in /superadmin/taxes
		await page.goto("/superadmin/taxes");
		await page.getByRole("button", { name: /Seed Static Defaults/i }).click();
		await expect(page.getByText(/IN/i).first()).toBeVisible();

		// 3. Verify audit log entry in /superadmin/audit
		await page.goto("/superadmin/audit");
		await expect(
			page.getByText(/SEED_TAX_RULES|TOGGLE/i).first(),
		).toBeVisible();

		// 4. Prepare a logged-in regular user context BEFORE enabling maintenance mode
		const regularContext = await browser.newContext();
		const regularPage = await regularContext.newPage();
		await loginViaUI(regularPage, E2E_FIXTURES.owner.email);

		// Toggle Maintenance Mode ON -> regular user redirected to /maintenance, /superadmin stays accessible
		await page.goto("/superadmin/settings");
		const targetSwitch = page.locator('[role="switch"]').first();
		await expect(targetSwitch).toBeEnabled();
		const wasChecked =
			(await targetSwitch.getAttribute("aria-checked")) === "true";
		if (!wasChecked) {
			await Promise.all([
				page.waitForResponse(
					(r) =>
						r.url().includes("superadmin.updateGlobalSettings") &&
						r.status() === 200,
				),
				targetSwitch.click(),
			]);
		}

		await regularPage.goto("/dashboard");
		await expect(regularPage).toHaveURL(/\/maintenance/);
		await regularContext.close();

		// Verify /superadmin remains accessible for Super Admin
		await page.goto("/superadmin");
		await expect(page).toHaveURL(/\/superadmin/);

		// Toggle Maintenance Mode back OFF
		await page.goto("/superadmin/settings");
		const resetSwitch = page.locator('[role="switch"]').first();
		await expect(resetSwitch).toBeEnabled();
		if ((await resetSwitch.getAttribute("aria-checked")) === "true") {
			await Promise.all([
				page.waitForResponse(
					(r) =>
						r.url().includes("superadmin.updateGlobalSettings") &&
						r.status() === 200,
				),
				resetSwitch.click(),
			]);
		}
		await ensureMaintenanceModeOff();
	});
});
