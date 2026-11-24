import { describe, expect, it, vi } from "vitest";
import {
	getRemoteBannerConfig,
	DEFAULT_REMOTE_BANNER,
	type RemoteBannerConfig,
} from "../remote-content";

describe("Remote Content & Banner Configuration", () => {
	it("returns DEFAULT_REMOTE_BANNER when ConfigCat setting is null or offline", async () => {
		const config = await getRemoteBannerConfig(
			{ organizationId: "org-1" },
			null, // No client
		);

		expect(config).toEqual(DEFAULT_REMOTE_BANNER);
		expect(config.badge).toBeTruthy();
		expect(config.message).toBeTruthy();
	});

	it("parses and applies remote JSON string banner setting", async () => {
		const remoteJson = JSON.stringify({
			isEnabled: true,
			badge: "LIVE NOTICE",
			message: "System maintenance scheduled for Sunday at 02:00 UTC",
			variant: "warning",
			link: {
				label: "Status Page",
				href: "https://status.devcrm.io",
			},
		});

		const mockClient = {
			getValueAsync: vi.fn().mockResolvedValue(remoteJson),
		};

		const config = await getRemoteBannerConfig(
			{ organizationId: "org-1" },
			mockClient,
		);

		expect(config.isEnabled).toBe(true);
		expect(config.badge).toBe("LIVE NOTICE");
		expect(config.message).toContain("maintenance");
		expect(config.variant).toBe("warning");
		expect(config.link?.href).toBe("https://status.devcrm.io");
	});

	it("gracefully falls back when remote JSON string is corrupted or invalid", async () => {
		const mockClient = {
			getValueAsync: vi.fn().mockResolvedValue("invalid json string{{{"),
		};

		const config = await getRemoteBannerConfig(
			{ organizationId: "org-1" },
			mockClient,
		);

		expect(config).toEqual(DEFAULT_REMOTE_BANNER);
	});

	it("supports direct object remote banner payload", async () => {
		const remoteObj: RemoteBannerConfig = {
			isEnabled: true,
			badge: "PROMO",
			message: "50% off Annual Plans this week!",
			variant: "success",
			link: {
				label: "Upgrade Now",
				href: "/settings/billing",
			},
		};

		const mockClient = {
			getValueAsync: vi.fn().mockResolvedValue(remoteObj),
		};

		const config = await getRemoteBannerConfig(
			{ organizationId: "org-1" },
			mockClient,
		);

		expect(config.isEnabled).toBe(true);
		expect(config.badge).toBe("PROMO");
		expect(config.variant).toBe("success");
	});
});
