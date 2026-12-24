import { expect, type Page } from "@playwright/test";
import { E2E_PASSWORD } from "./seed";

export async function loginViaUI(
	page: Page,
	email: string,
	password = E2E_PASSWORD,
) {
	await page.goto("/login");
	await page.getByPlaceholder("you@example.com").fill(email);
	await page.getByPlaceholder("••••••••").fill(password);
	await page.getByRole("button", { name: /sign in/i }).click();
	await page.waitForURL((url) => !url.pathname.startsWith("/login"), {
		timeout: 20_000,
	});
	await expect(page).not.toHaveURL(/\/login/);
}
