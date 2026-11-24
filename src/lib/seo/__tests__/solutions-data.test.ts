import { describe, expect, it } from "vitest";
import {
	getAllVerticals,
	getVerticalBySlug,
	getAllSolutionParams,
	getSolutionContent,
} from "../solutions-data";

describe("Programmatic Solutions Data Engine", () => {
	it("exposes 5 defined industry verticals", () => {
		const verticals = getAllVerticals();
		expect(verticals.length).toBe(5);
		const slugs = verticals.map((v) => v.slug);
		expect(slugs).toContain("tech-agencies");
		expect(slugs).toContain("consultancies");
		expect(slugs).toContain("saas-startups");
		expect(slugs).toContain("freelance-studios");
		expect(slugs).toContain("b2b-services");
	});

	it("retrieves individual vertical by slug", () => {
		const agency = getVerticalBySlug("tech-agencies");
		expect(agency).toBeDefined();
		expect(agency?.name).toContain("Agencies");
		expect(agency?.keyPainPoints.length).toBeGreaterThan(0);

		expect(getVerticalBySlug("non-existent-vertical")).toBeUndefined();
	});

	it("generates parameter matrix for all enabled features x verticals", () => {
		const params = getAllSolutionParams();
		expect(params.length).toBeGreaterThanOrEqual(25);
		for (const p of params) {
			expect(p.feature).toBeTruthy();
			expect(p.vertical).toBeTruthy();
		}
	});

	it("constructs AIO-optimized solution content with definition block, comparison matrix, and FAQs", () => {
		const content = getSolutionContent("invoicing", "tech-agencies");
		expect(content).not.toBeNull();
		expect(content?.title).toBe("Multi-Currency Invoicing for Tech & Software Agencies");
		expect(content?.definitionBlock.length).toBeGreaterThan(50);
		expect(content?.capabilities.length).toBe(3);
		expect(content?.comparisonMatrix.length).toBe(4);
		expect(content?.faqItems.length).toBe(3);
		expect(content?.howToSteps.length).toBe(3);
	});

	it("returns null for invalid feature or vertical", () => {
		expect(getSolutionContent("invalid_feat", "tech-agencies")).toBeNull();
		expect(getSolutionContent("invoicing", "invalid_vertical")).toBeNull();
	});
});
