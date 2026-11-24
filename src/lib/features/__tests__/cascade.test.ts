import { describe, expect, it, vi } from "vitest";
import {
	resolveFeatureActiveState,
	resolveAllFeatures,
	FEATURE_REGISTRY,
} from "../registry";

describe("3-Tier Feature Flag Cascade", () => {
	it("Tier 1: uses ConfigCat remote value when ConfigCat returns a valid non-default flag", async () => {
		const mockClient = {
			getValueDetailsAsync: vi.fn().mockResolvedValue({
				value: false,
				isDefaultValue: false, // Explicit remote flag evaluation
			}),
		};

		const result = await resolveFeatureActiveState(
			"deals",
			{
				organizationId: "org-100",
				dbOverrides: { deals: true }, // DB says true, but Tier 1 ConfigCat says false
			},
			mockClient,
		);

		expect(result.isEnabled).toBe(false);
		expect(result.source).toBe("CONFIGCAT");
		expect(result.defaultEnabled).toBe(true);
	});

	it("Tier 2: falls back to PostgreSQL tenant override when ConfigCat returns default/offline", async () => {
		const mockClient = {
			getValueDetailsAsync: vi.fn().mockResolvedValue({
				value: false,
				isDefaultValue: true, // ConfigCat fell back to default
			}),
		};

		const result = await resolveFeatureActiveState(
			"customDomains",
			{
				organizationId: "org-100",
				dbOverrides: { customDomains: true }, // DB override is true
			},
			mockClient,
		);

		expect(result.isEnabled).toBe(true);
		expect(result.source).toBe("TENANT_OVERRIDE");
		expect(result.defaultEnabled).toBe(false);
	});

	it("Tier 3: falls back to static registry defaultEnabled when neither ConfigCat nor DB override is set", async () => {
		const resultDeals = await resolveFeatureActiveState(
			"deals",
			{ organizationId: "org-100" },
			null, // No ConfigCat client
		);
		expect(resultDeals.isEnabled).toBe(true);
		expect(resultDeals.source).toBe("REGISTRY_DEFAULT");

		const resultDomains = await resolveFeatureActiveState(
			"customDomains",
			{ organizationId: "org-100" },
			null,
		);
		expect(resultDomains.isEnabled).toBe(false);
		expect(resultDomains.source).toBe("REGISTRY_DEFAULT");
	});

	it("Super Admin bypasses all feature flag restrictions and receives enabled = true", async () => {
		const result = await resolveFeatureActiveState(
			"customDomains",
			{
				organizationId: "org-100",
				userRole: "SUPER_ADMIN",
			},
			null,
		);

		expect(result.isEnabled).toBe(true);
		expect(result.source).toBe("CONFIGCAT");
	});

	it("resolves all platform features in parallel", async () => {
		const results = await resolveAllFeatures(
			{
				organizationId: "org-100",
				dbOverrides: { customDomains: true },
			},
			null,
		);

		expect(Object.keys(results).length).toBe(
			Object.keys(FEATURE_REGISTRY).length,
		);
		expect(results.deals?.isEnabled).toBe(true);
		expect(results.customDomains?.isEnabled).toBe(true);
		expect(results.customDomains?.source).toBe("TENANT_OVERRIDE");
	});
});
