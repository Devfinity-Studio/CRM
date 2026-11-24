"use server";

import { cookies } from "next/headers";
import {
	ATTRIBUTION_COOKIE_MAX_AGE,
	ATTRIBUTION_COOKIE_NAME,
	serializeAttributionCookie,
	type AttributionCookiePayload,
} from "~/lib/seo/attribution-cookie";

/**
 * Server action to save acquisition attribution in a secure cookie.
 * Survives OAuth callbacks and OTP email verification round-trips.
 */
export async function saveAttributionCookieAction(
	payload: AttributionCookiePayload,
): Promise<{ success: boolean }> {
	try {
		const cookieStore = await cookies();
		cookieStore.set({
			name: ATTRIBUTION_COOKIE_NAME,
			value: serializeAttributionCookie(payload),
			httpOnly: true,
			sameSite: "lax",
			secure: process.env.NODE_ENV === "production",
			path: "/",
			maxAge: ATTRIBUTION_COOKIE_MAX_AGE,
		});
		return { success: true };
	} catch (error) {
		console.warn("[Attribution] Failed to set attribution cookie:", error);
		return { success: false };
	}
}

/**
 * Clears the attribution cookie once persisted into the database.
 */
export async function clearAttributionCookieAction(): Promise<{ success: boolean }> {
	try {
		const cookieStore = await cookies();
		cookieStore.set({
			name: ATTRIBUTION_COOKIE_NAME,
			value: "",
			httpOnly: true,
			sameSite: "lax",
			secure: process.env.NODE_ENV === "production",
			path: "/",
			maxAge: 0,
		});
		return { success: true };
	} catch {
		return { success: false };
	}
}
