import { describe, expect, it } from "vitest";
import {
	FEATURE_REGISTRY,
	getAccessibleNavItems,
	getAllFeatures,
	getFeature,
	getFeaturesByCategory,
	isFeatureAvailable,
} from "../registry";

describe("Central Feature Registry", () => {
	it("should retrieve all registered features", () => {
		const features = getAllFeatures();
		expect(features.length).toBeGreaterThanOrEqual(10);
		expect(features.some((f) => f.key === "deals")).toBe(true);
		expect(features.some((f) => f.key === "invoicing")).toBe(true);
		expect(features.some((f) => f.key === "automations")).toBe(true);
	});

	it("should find individual features by key", () => {
		const deals = getFeature("deals");
		expect(deals).toBeDefined();
		expect(deals?.name).toBe("Deals & Pipelines");
		expect(deals?.route).toBe("/deals");
		expect(deals?.category).toBe("sales");

		const nonExistent = getFeature("nonExistentKey");
		expect(nonExistent).toBeUndefined();
	});

	it("should filter features by category", () => {
		const salesFeatures = getFeaturesByCategory("sales");
		expect(salesFeatures.every((f) => f.category === "sales")).toBe(true);
		expect(salesFeatures.some((f) => f.key === "deals")).toBe(true);

		const financeFeatures = getFeaturesByCategory("finance");
		expect(financeFeatures.every((f) => f.category === "finance")).toBe(true);
		expect(financeFeatures.some((f) => f.key === "invoicing")).toBe(true);
	});

	describe("Feature Availability & Entitlement Evaluation", () => {
		it("should return default enabled state when no entitlements are provided", () => {
			expect(isFeatureAvailable("deals")).toBe(true);
			// customDomains defaults to false
			expect(isFeatureAvailable("customDomains")).toBe(false);
		});

		it("should disable a feature when explicitly disabled in tenant entitlements", () => {
			const entitlements = {
				features: {
					deals: false,
					invoicing: true,
				},
			};

			expect(isFeatureAvailable("deals", entitlements)).toBe(false);
			expect(isFeatureAvailable("invoicing", entitlements)).toBe(true);
		});

		it("should enforce minimum role requirements", () => {
			// webhooks requires ADMIN
			expect(isFeatureAvailable("webhooks", null, "MEMBER")).toBe(false);
			expect(isFeatureAvailable("webhooks", null, "VIEWER")).toBe(false);
			expect(isFeatureAvailable("webhooks", null, "ADMIN")).toBe(true);
			expect(isFeatureAvailable("webhooks", null, "OWNER")).toBe(true);
		});

		it("should allow SUPER_ADMIN to bypass entitlement and role restrictions", () => {
			const disabledEntitlements = {
				features: {
					deals: false,
					invoicing: false,
				},
			};

			expect(isFeatureAvailable("deals", disabledEntitlements, "SUPER_ADMIN")).toBe(true);
			expect(isFeatureAvailable("customDomains", null, "SUPER_ADMIN")).toBe(true);
		});
	});

	describe("getAccessibleNavItems", () => {
		it("should filter nav items based on user role and entitlements", () => {
			const memberNav = getAccessibleNavItems(null, "MEMBER");
			expect(memberNav.some((f) => f.key === "deals")).toBe(true);
			expect(memberNav.some((f) => f.key === "webhooks")).toBe(false); // requires ADMIN

			const adminNav = getAccessibleNavItems(null, "ADMIN");
			expect(adminNav.some((f) => f.key === "webhooks")).toBe(true);

			const disabledNav = getAccessibleNavItems(
				{ features: { deals: false } },
				"ADMIN",
			);
			expect(disabledNav.some((f) => f.key === "deals")).toBe(false);
		});
	});
});
