import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import {
	createConfigCatUser,
	evaluateFeatureFlag,
	evaluateSetting,
	getConfigCatClient,
	disposeConfigCatClient,
	type TenantTargetingContext,
} from "../configcat";

describe("ConfigCat Evaluation Service", () => {
	beforeEach(async () => {
		await disposeConfigCatClient();
		Reflect.deleteProperty(process.env, "CONFIGCAT_SDK_KEY");
	});

	afterEach(async () => {
		await disposeConfigCatClient();
		vi.restoreAllMocks();
	});

	it("returns null when CONFIGCAT_SDK_KEY is not defined or empty", () => {
		expect(getConfigCatClient()).toBeNull();
		expect(getConfigCatClient("")).toBeNull();
		expect(getConfigCatClient("   ")).toBeNull();
	});

	it("creates a properly targeted User object with tenantId as primary identifier", () => {
		const context: TenantTargetingContext = {
			organizationId: "org-tenant-99",
			userId: "usr-1",
			userEmail: "ops@tenant.io",
			userRole: "ADMIN",
			planCode: "ENTERPRISE",
		};

		const user = createConfigCatUser(context);
		expect(user).toBeDefined();
		expect(user?.identifier).toBe("org-tenant-99");
		expect(user?.email).toBe("ops@tenant.io");
		expect(user?.custom).toMatchObject({
			tenantId: "org-tenant-99",
			role: "ADMIN",
			plan: "ENTERPRISE",
			userId: "usr-1",
		});
	});

	it("returns undefined user when no context or empty organizationId is provided", () => {
		expect(createConfigCatUser()).toBeUndefined();
		expect(createConfigCatUser({ organizationId: "" })).toBeUndefined();
	});

	it("gracefully returns default value when ConfigCat client is unconfigured or offline", async () => {
		const resultDefaultTrue = await evaluateFeatureFlag(
			"feature_deals_pipeline_enabled",
			true,
			{ organizationId: "org-1" },
		);
		expect(resultDefaultTrue).toBe(true);

		const resultDefaultFalse = await evaluateFeatureFlag(
			"feature_marketing_ads_enabled",
			false,
			{ organizationId: "org-1" },
		);
		expect(resultDefaultFalse).toBe(false);
	});

	it("evaluates setting with mock client fallback", async () => {
		const mockClient = {
			getValueAsync: vi.fn().mockResolvedValue("test_banner_value"),
			dispose: vi.fn(),
		} as any;

		const setting = await evaluateSetting(
			"remote_banner_config",
			"default_banner",
			{ organizationId: "org-1" },
			mockClient,
		);

		expect(setting).toBe("test_banner_value");
		expect(mockClient.getValueAsync).toHaveBeenCalledWith(
			"remote_banner_config",
			"default_banner",
			expect.objectContaining({ identifier: "org-1" }),
		);
	});

	it("falls back to default value when mock client throws an error", async () => {
		const mockFailingClient = {
			getValueAsync: vi.fn().mockRejectedValue(new Error("Network timeout")),
			dispose: vi.fn(),
		} as any;

		const result = await evaluateFeatureFlag(
			"feature_deals_pipeline_enabled",
			true,
			{ organizationId: "org-1" },
			mockFailingClient,
		);

		expect(result).toBe(true);
	});
});
