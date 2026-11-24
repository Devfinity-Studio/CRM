import { describe, expect, it } from "vitest";
import { FEATURE_REGISTRY } from "~/lib/features/registry";
import { getVerticalBySlug, getSolutionContent } from "../solutions-data";
import { buildSolutionJsonLd } from "../json-ld";

describe("JSON-LD Schema Generator", () => {
	it("constructs a valid schema.org @graph with required entity types", () => {
		const feature = FEATURE_REGISTRY.invoicing;
		const vertical = getVerticalBySlug("tech-agencies");
		const content = getSolutionContent("invoicing", "tech-agencies");

		expect(feature).toBeDefined();
		expect(vertical).toBeDefined();
		expect(content).toBeDefined();

		const jsonLd = buildSolutionJsonLd(feature!, vertical!, content!);

		expect(jsonLd["@context"]).toBe("https://schema.org");
		expect(jsonLd["@graph"]).toBeDefined();
		expect(jsonLd["@graph"].length).toBe(5);

		const types = jsonLd["@graph"].map((n) => n["@type"]);
		expect(types).toContain("Organization");
		expect(types).toContain("SoftwareApplication");
		expect(types).toContain("BreadcrumbList");
		expect(types).toContain("FAQPage");
		expect(types).toContain("HowTo");
	});

	it("populates FAQPage with question and acceptedAnswer pairs", () => {
		const feature = FEATURE_REGISTRY.deals;
		const vertical = getVerticalBySlug("consultancies");
		const content = getSolutionContent("deals", "consultancies");

		const jsonLd = buildSolutionJsonLd(feature!, vertical!, content!);
		const faqNode = jsonLd["@graph"].find((n) => n["@type"] === "FAQPage") as any;

		expect(faqNode).toBeDefined();
		expect(faqNode.mainEntity.length).toBeGreaterThan(0);
		expect(faqNode.mainEntity[0].name).toBeTruthy();
		expect(faqNode.mainEntity[0].acceptedAnswer.text).toBeTruthy();
	});

	it("includes correct breadcrumb hierarchy positions", () => {
		const feature = FEATURE_REGISTRY.quotes;
		const vertical = getVerticalBySlug("saas-startups");
		const content = getSolutionContent("quotes", "saas-startups");

		const jsonLd = buildSolutionJsonLd(feature!, vertical!, content!);
		const breadcrumbs = jsonLd["@graph"].find(
			(n) => n["@type"] === "BreadcrumbList",
		) as any;

		expect(breadcrumbs).toBeDefined();
		expect(breadcrumbs.itemListElement.length).toBe(3);
		expect(breadcrumbs.itemListElement[0].position).toBe(1);
		expect(breadcrumbs.itemListElement[1].position).toBe(2);
		expect(breadcrumbs.itemListElement[2].position).toBe(3);
	});
});
