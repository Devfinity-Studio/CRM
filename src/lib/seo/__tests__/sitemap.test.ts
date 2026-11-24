import { describe, expect, it } from "vitest";
import sitemap from "~/app/sitemap";
import robots from "~/app/robots";

describe("Dynamic Sitemap & Robots Configuration", () => {
	it("generates dynamic sitemap with core routes and programmatic solution URLs", () => {
		const entries = sitemap();

		expect(entries.length).toBeGreaterThanOrEqual(25);
		const urls = entries.map((e) => e.url);

		// Core routes
		expect(urls.some((u) => u.endsWith("/login"))).toBe(true);
		expect(urls.some((u) => u.endsWith("/register"))).toBe(true);

		// Programmatic solution pages
		expect(
			urls.some((u) => u.includes("/solutions/invoicing/tech-agencies")),
		).toBe(true);
		expect(
			urls.some((u) => u.includes("/solutions/deals/consultancies")),
		).toBe(true);

		// Must not include authenticated or backend api routes
		expect(urls.some((u) => u.includes("/dashboard"))).toBe(false);
		expect(urls.some((u) => u.includes("/admin"))).toBe(false);
		expect(urls.some((u) => u.includes("/api/"))).toBe(false);
	});

	it("generates robots.txt rules that allow crawlers on solutions and disallow internal paths", () => {
		const rules = robots();

		expect(rules.rules).toBeDefined();
		expect(rules.sitemap).toContain("sitemap.xml");

		const allAgentsRule = (rules.rules as any[]).find((r) => r.userAgent === "*");
		expect(allAgentsRule).toBeDefined();
		expect(allAgentsRule.allow).toContain("/solutions/");
		expect(allAgentsRule.disallow).toContain("/dashboard/");
		expect(allAgentsRule.disallow).toContain("/admin/");
		expect(allAgentsRule.disallow).toContain("/api/");

		// AI Bot explicit indexing rule
		const aiRule = (rules.rules as any[]).find(
			(r) => Array.isArray(r.userAgent) && r.userAgent.includes("GPTBot"),
		);
		expect(aiRule).toBeDefined();
		expect(aiRule.allow).toContain("/solutions/");
	});
});
