import { describe, expect, it } from "vitest";
import { buildSolutionMetadata } from "../solutions-data";
import { BRAND_CONFIG } from "~/config";

describe("Solution Metadata Generator", () => {
	it("generates complete metadata for valid feature and vertical", () => {
		const meta = buildSolutionMetadata("invoicing", "tech-agencies");

		expect(meta.title).toContain("Invoicing for Tech & Software Agencies");
		expect(meta.title).toContain(BRAND_CONFIG.name);
		expect(meta.description).toBeDefined();
		expect(meta.description?.length).toBeGreaterThan(20);

		expect(meta.alternates?.canonical).toBe(
			`${BRAND_CONFIG.websiteUrl}/solutions/invoicing/tech-agencies`,
		);

		expect(meta.openGraph?.title).toBe(meta.title);
		expect(meta.openGraph?.description).toBe(meta.description);
		expect(meta.openGraph?.url).toBe(
			`${BRAND_CONFIG.websiteUrl}/solutions/invoicing/tech-agencies`,
		);
		expect(meta.openGraph?.siteName).toBe(BRAND_CONFIG.name);
		expect(meta.openGraph?.type).toBe("website");

		expect(meta.twitter?.card).toBe("summary_large_image");
		expect(meta.twitter?.title).toBe(meta.title);
	});

	it("returns fallback not found metadata for invalid feature or vertical", () => {
		const invalidFeature = buildSolutionMetadata("nonexistent-feature", "tech-agencies");
		expect(invalidFeature.title).toContain("Solution Not Found");

		const invalidVertical = buildSolutionMetadata("invoicing", "invalid-vertical");
		expect(invalidVertical.title).toContain("Solution Not Found");
	});
});
