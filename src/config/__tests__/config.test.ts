import { describe, expect, it } from "vitest";
import { BRAND_CONFIG } from "../brand";
import { CMS_CONTENT } from "../content";

describe("Brand Configuration", () => {
	it("exposes expected static brand identity constants", () => {
		expect(BRAND_CONFIG.name).toBe("DevCRM");
		expect(BRAND_CONFIG.assets.icon).toBe("/logo-indigo.svg");
		expect(BRAND_CONFIG.primaryNav).toHaveLength(2);
		expect(BRAND_CONFIG.footerNav.length).toBeGreaterThanOrEqual(3);
		expect(BRAND_CONFIG.supportEmail).toContain("@");
	});

	it("computes formatted copyright string", () => {
		const copyright = BRAND_CONFIG.getCopyrightText(2026);
		expect(copyright).toContain("2026");
		expect(copyright).toContain("DevCRM Platform");
	});
});

describe("CMS Content Configuration", () => {
	it("contains required hero section copy and call to actions", () => {
		expect(CMS_CONTENT.hero.badgeText).toBeTruthy();
		expect(CMS_CONTENT.hero.headlineMain).toBeTruthy();
		expect(CMS_CONTENT.hero.headlineHighlight).toBeTruthy();
		expect(CMS_CONTENT.hero.primaryCta.href).toBe("/dashboard");
		expect(CMS_CONTENT.hero.trustBadges.length).toBeGreaterThanOrEqual(3);
	});

	it("contains feature showcase cards with valid icons and color variants", () => {
		expect(CMS_CONTENT.showcase.cards.length).toBe(3);
		for (const card of CMS_CONTENT.showcase.cards) {
			expect(card.id).toBeTruthy();
			expect(card.title).toBeTruthy();
			expect(card.description).toBeTruthy();
			expect(["primary", "emerald", "sky", "amber", "purple"]).toContain(
				card.colorVariant,
			);
		}
	});

	it("defines structured announcement banner state", () => {
		expect(typeof CMS_CONTENT.announcement.isEnabled).toBe("boolean");
		expect(CMS_CONTENT.announcement.badge).toBeTruthy();
		expect(CMS_CONTENT.announcement.message).toBeTruthy();
	});
});
