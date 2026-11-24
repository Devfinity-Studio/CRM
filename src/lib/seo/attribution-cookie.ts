/**
 * Cookie-backed Attribution Manager
 * Stores acquisition attribution parameters into an httpOnly, SameSite=Lax cookie
 * that survives Google OAuth and Email OTP verification callbacks where query params are dropped.
 */

import type { SignupAttribution } from "./attribution";

export const ATTRIBUTION_COOKIE_NAME = "devfinity_attr";
export const ATTRIBUTION_COOKIE_MAX_AGE = 60 * 60 * 24; // 24 hours

export interface AttributionCookiePayload {
	source: string;
	feature?: string;
	vertical?: string;
	campaign?: string;
	medium?: string;
	referrer?: string;
	landingPath?: string;
}

/**
 * Serializes attribution data to JSON string for cookie storage.
 */
export function serializeAttributionCookie(payload: AttributionCookiePayload): string {
	return JSON.stringify(payload);
}

/**
 * Parses attribution data from cookie string safely.
 */
export function parseAttributionCookie(
	cookieValue: string | null | undefined,
): AttributionCookiePayload | null {
	if (!cookieValue) return null;
	try {
		const parsed = JSON.parse(cookieValue);
		if (typeof parsed === "object" && parsed !== null) {
			return {
				source: String(parsed.source || "direct"),
				feature: parsed.feature ? String(parsed.feature) : undefined,
				vertical: parsed.vertical ? String(parsed.vertical) : undefined,
				campaign: parsed.campaign ? String(parsed.campaign) : undefined,
				medium: parsed.medium ? String(parsed.medium) : undefined,
				referrer: parsed.referrer ? String(parsed.referrer) : undefined,
				landingPath: parsed.landingPath ? String(parsed.landingPath) : undefined,
			};
		}
	} catch {
		// Ignore corrupted cookie JSON
	}
	return null;
}
