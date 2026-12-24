import { expect, test } from "@playwright/test";
import { loginViaUI } from "./helpers/auth";
import {
	E2E_FIXTURES,
	seedE2EData,
	setIncompleteUserOnboarded,
} from "./helpers/seed";

test.describe("Auth & Onboarding Gating", () => {
	test.beforeAll(async () => {
		await seedE2EData();
	});

	test("redirects unauthenticated users to /login", async ({ page }) => {
		await page.goto("/dashboard");
		await expect(page).toHaveURL(/\/login/);
	});

	test("shows incomplete onboarding banner on /dashboard, blocks /deals, and unlocks after onboarding", async ({
		page,
	}) => {
		await setIncompleteUserOnboarded(false);
		await loginViaUI(page, E2E_FIXTURES.incomplete.email);

		// Dashboard shows warning banner
		await page.goto("/dashboard");
		await expect(
			page.getByText(/Onboarding Incomplete — Features Restricted/i),
		).toBeVisible();
		await expect(
			page.getByRole("link", { name: /Complete Onboarding/i }),
		).toBeVisible();

		// /deals is locked while onboarding is incomplete
		await page.goto("/deals");
		await expect(
			page.getByText(
				/This feature is locked\. You need to complete your organization onboarding/i,
			),
		).toBeVisible();

		// Complete onboarding via DB state transition and verify routes unlock
		await setIncompleteUserOnboarded(true);
		await page.goto("/deals");
		await expect(
			page.getByText(
				/This feature is locked\. You need to complete your organization onboarding/i,
			),
		).toHaveCount(0);
	});
});
