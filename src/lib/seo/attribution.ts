/**
 * Self-Serve Conversion Funnel Attribution Engine
 * Parses and builds campaign attribution query parameters
 * for programmatic landing pages and organic conversion tracking.
 */

export interface SignupAttribution {
	readonly source: string;
	readonly feature?: string;
	readonly vertical?: string;
	readonly campaign?: string;
	readonly medium?: string;
}

/**
 * Builds an attributed registration URL with query parameters.
 */
export function buildAttributedRegisterUrl(
	featureKey: string,
	verticalSlug: string,
	source = "seo",
): string {
	const params = new URLSearchParams({
		source,
		feature: featureKey,
		vertical: verticalSlug,
	});
	return `/register?${params.toString()}`;
}

/**
 * Parses signup attribution from query parameters or URL search params.
 */
export function parseSignupAttribution(
	params: Record<string, string | null | undefined> | URLSearchParams,
): SignupAttribution {
	const get = (key: string): string | undefined => {
		if (params instanceof URLSearchParams) {
			return params.get(key) ?? undefined;
		}
		return params[key] ?? undefined;
	};

	return {
		source: get("source") || "direct",
		feature: get("feature") || undefined,
		vertical: get("vertical") || undefined,
		campaign: get("utm_campaign") || get("campaign") || undefined,
		medium: get("utm_medium") || get("medium") || undefined,
	};
}

/**
 * Formats a user-friendly badge label from attribution parameters.
 */
export function formatAttributionLabel(attribution: SignupAttribution): string | null {
	if (attribution.feature && attribution.vertical) {
		const cleanFeature = attribution.feature.replace(/([A-Z])/g, " $1").toLowerCase();
		const cleanVertical = attribution.vertical.replace(/-/g, " ");
		return `Setting up ${cleanFeature} for ${cleanVertical}`;
	}
	if (attribution.feature) {
		return `Setting up ${attribution.feature}`;
	}
	return null;
}
