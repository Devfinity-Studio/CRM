/**
 * Remote Content & Banner Configuration Layer
 * Dynamically fetches remote announcement banners and content overrides
 * via ConfigCat remote settings with fallback to local CMS_CONTENT.
 */

import { CMS_CONTENT, type AnnouncementBannerContent } from "./content";
import { evaluateSetting, type TenantTargetingContext } from "~/lib/flags/configcat";

export type BannerVariant = "info" | "warning" | "success" | "primary";

export interface RemoteBannerConfig {
	readonly isEnabled: boolean;
	readonly badge: string;
	readonly message: string;
	readonly variant: BannerVariant;
	readonly link?: {
		readonly label: string;
		readonly href: string;
	};
}

export const DEFAULT_REMOTE_BANNER: RemoteBannerConfig = {
	isEnabled: CMS_CONTENT.announcement.isEnabled,
	badge: CMS_CONTENT.announcement.badge,
	message: CMS_CONTENT.announcement.message,
	variant: "primary",
	link: CMS_CONTENT.announcement.link,
};

/**
 * Fetches dynamic remote banner configuration.
 * Evaluates remote setting `remote_banner_config` (which can be a JSON string or object).
 * Falls back to default CMS announcement if unconfigured or offline.
 */
export async function getRemoteBannerConfig(
	context?: TenantTargetingContext,
	configCatClientOverride?: any,
): Promise<RemoteBannerConfig> {
	try {
		const remoteSetting = await evaluateSetting<string | RemoteBannerConfig | null>(
			"remote_banner_config",
			null,
			context,
			configCatClientOverride,
		);

		if (!remoteSetting) {
			return DEFAULT_REMOTE_BANNER;
		}

		if (typeof remoteSetting === "string") {
			try {
				const parsed = JSON.parse(remoteSetting) as Partial<RemoteBannerConfig>;
				return {
					isEnabled: parsed.isEnabled ?? true,
					badge: parsed.badge ?? DEFAULT_REMOTE_BANNER.badge,
					message: parsed.message ?? DEFAULT_REMOTE_BANNER.message,
					variant: parsed.variant ?? "primary",
					link: parsed.link ?? DEFAULT_REMOTE_BANNER.link,
				};
			} catch {
				return DEFAULT_REMOTE_BANNER;
			}
		}

		if (typeof remoteSetting === "object" && remoteSetting !== null) {
			return {
				isEnabled: remoteSetting.isEnabled ?? true,
				badge: remoteSetting.badge ?? DEFAULT_REMOTE_BANNER.badge,
				message: remoteSetting.message ?? DEFAULT_REMOTE_BANNER.message,
				variant: remoteSetting.variant ?? "primary",
				link: remoteSetting.link ?? DEFAULT_REMOTE_BANNER.link,
			};
		}

		return DEFAULT_REMOTE_BANNER;
	} catch (error) {
		console.warn("[RemoteContent] Failed to resolve remote banner config:", error);
		return DEFAULT_REMOTE_BANNER;
	}
}
