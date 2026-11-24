import { describe, expect, it } from "vitest";
import {
	buildAttributedRegisterUrl,
	formatAttributionLabel,
	parseSignupAttribution,
} from "../attribution";

describe("Funnel Attribution Engine", () => {
	it("builds correct query parameters for registration URL", () => {
		const url = buildAttributedRegisterUrl("invoicing", "tech-agencies");
		expect(url).toBe("/register?source=seo&feature=invoicing&vertical=tech-agencies");

		const customSource = buildAttributedRegisterUrl("quotations", "consultancies", "organic_search");
		expect(customSource).toBe("/register?source=organic_search&feature=quotations&vertical=consultancies");
	});

	it("parses signup attribution from URLSearchParams", () => {
		const params = new URLSearchParams(
			"source=seo&feature=invoicing&vertical=tech-agencies&utm_campaign=winter26&utm_medium=aio",
		);
		const attribution = parseSignupAttribution(params);

		expect(attribution.source).toBe("seo");
		expect(attribution.feature).toBe("invoicing");
		expect(attribution.vertical).toBe("tech-agencies");
		expect(attribution.campaign).toBe("winter26");
		expect(attribution.medium).toBe("aio");
	});

	it("parses signup attribution from plain object dictionary", () => {
		const dict = {
			source: "google",
			feature: "quotations",
			vertical: "saas-startups",
		};
		const attribution = parseSignupAttribution(dict);

		expect(attribution.source).toBe("google");
		expect(attribution.feature).toBe("quotations");
		expect(attribution.vertical).toBe("saas-startups");
	});

	it("formats user-friendly badge labels", () => {
		const label1 = formatAttributionLabel({
			source: "seo",
			feature: "invoicing",
			vertical: "tech-agencies",
		});
		expect(label1).toBe("Setting up invoicing for tech agencies");

		const label2 = formatAttributionLabel({
			source: "direct",
		});
		expect(label2).toBeNull();
	});
});
