import { NextResponse } from "next/server";
import NextAuth from "next-auth";
import {
	AUTH_ROUTES,
	MAINTENANCE_BYPASS_ROUTES,
	PROTECTED_ROUTES,
	PUBLIC_ROUTES,
} from "~/config/routes";
import { SITE_CONFIG } from "~/config/site";
import { checkRateLimit, getClientIp, getMaintenanceMode } from "~/lib/redis";
import authConfig from "~/server/auth.config";

const { auth } = NextAuth(authConfig);

function buildRedirectUrl(
	pathname: string,
	req: { headers: Headers; nextUrl: URL },
): URL {
	const rawHost =
		req.headers.get("x-forwarded-host") ??
		req.headers.get("host") ??
		req.nextUrl.host;
	const isLocal =
		rawHost.startsWith("localhost") || rawHost.startsWith("127.0.0.1");
	if (isLocal) {
		return new URL(pathname, req.nextUrl);
	}
	const proto = req.headers.get("x-forwarded-proto") ?? "https";
	const targetHost =
		rawHost === `www.${SITE_CONFIG.domain}` || rawHost.endsWith(".vercel.app")
			? rawHost
			: SITE_CONFIG.domain;
	return new URL(pathname, `${proto}://${targetHost}`);
}

export default auth(async (req) => {
	const isLoggedIn = !!req.auth;
	const isSuperAdmin = req.auth?.user?.systemRole === "SUPER_ADMIN";
	const { nextUrl } = req;
	const ip = getClientIp(req.headers);

	// 0. Canonical domain enforcement for www.crm.devfinity.net -> crm.devfinity.net
	const requestHost =
		req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "";
	if (requestHost === `www.${SITE_CONFIG.domain}`) {
		return NextResponse.redirect(
			new URL(
				`${nextUrl.pathname}${nextUrl.search}`,
				`https://${SITE_CONFIG.domain}`,
			),
			308,
		);
	}

	// 1. Sliding-window rate limiting on auth POST & public portal routes
	if (nextUrl.pathname.startsWith("/api/auth") && req.method === "POST") {
		const rl = await checkRateLimit(ip, {
			prefix: "auth",
			maxRequests: 20,
			windowMs: 60_000,
			windowLabel: "1 m",
		});
		if (!rl.success) {
			return NextResponse.json(
				{ error: "Too many authentication requests. Please try again later." },
				{ status: 429 },
			);
		}
	}

	if (
		nextUrl.pathname.startsWith("/public/") ||
		nextUrl.pathname.startsWith("/c/")
	) {
		const rl = await checkRateLimit(ip, {
			prefix: "public",
			maxRequests: 60,
			windowMs: 60_000,
			windowLabel: "1 m",
		});
		if (!rl.success) {
			return NextResponse.json(
				{ error: "Rate limit exceeded. Please slow down." },
				{ status: 429 },
			);
		}
	}

	// 2. Edge-compatible Maintenance Mode enforcement
	const inMaintenance = await getMaintenanceMode();
	if (inMaintenance && !isSuperAdmin) {
		const isBypassed = MAINTENANCE_BYPASS_ROUTES.some((route) =>
			nextUrl.pathname.startsWith(route),
		);
		if (!isBypassed) {
			return NextResponse.redirect(buildRedirectUrl("/maintenance", req));
		}
	}

	const isPublicRoute = PUBLIC_ROUTES.some((route) =>
		nextUrl.pathname.startsWith(route),
	);

	if (isPublicRoute) {
		return NextResponse.next();
	}

	const isSuperAdminRoute =
		nextUrl.pathname.startsWith("/superadmin") ||
		nextUrl.pathname.startsWith("/admin");

	const isProtectedRoute = PROTECTED_ROUTES.some((route) =>
		nextUrl.pathname.startsWith(route),
	);

	const isAuthRoute = AUTH_ROUTES.some((route) =>
		nextUrl.pathname.startsWith(route),
	);

	if (isProtectedRoute && !isLoggedIn) {
		return NextResponse.redirect(buildRedirectUrl("/login", req));
	}

	if (isSuperAdminRoute && (!isLoggedIn || !isSuperAdmin)) {
		return NextResponse.redirect(
			buildRedirectUrl(isLoggedIn ? "/dashboard" : "/login", req),
		);
	}

	if (isAuthRoute && isLoggedIn) {
		return NextResponse.redirect(buildRedirectUrl("/dashboard", req));
	}

	return NextResponse.next();
});

export const config = {
	matcher: [
		"/((?!api/trpc|api/cron|api/webhooks|api/leads|api/v1|_next/static|_next/image|favicon.ico).*)",
	],
};
