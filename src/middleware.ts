import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp, getMaintenanceMode } from "~/lib/redis";
import { auth } from "~/server/auth";

const protectedRoutes = [
	"/dashboard",
	"/admin",
	"/superadmin",
	"/deals",
	"/clients",
	"/pipeline",
	"/billing",
	"/products",
	"/inventory",
	"/automations",
	"/marketing",
	"/tasks",
	"/settings",
	"/onboarding",
];

const authRoutes = ["/login", "/register"];
const maintenanceBypassRoutes = [
	"/superadmin",
	"/admin",
	"/api/auth",
	"/maintenance",
	"/login",
];

export default auth(async (req) => {
	const isLoggedIn = !!req.auth;
	const isSuperAdmin = req.auth?.user?.systemRole === "SUPER_ADMIN";
	const { nextUrl } = req;
	const ip = getClientIp(req.headers);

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
		const isBypassed = maintenanceBypassRoutes.some((route) =>
			nextUrl.pathname.startsWith(route),
		);
		if (!isBypassed) {
			return NextResponse.redirect(new URL("/maintenance", nextUrl));
		}
	}

	const isSuperAdminRoute =
		nextUrl.pathname.startsWith("/superadmin") ||
		nextUrl.pathname.startsWith("/admin");

	const isProtectedRoute = protectedRoutes.some((route) =>
		nextUrl.pathname.startsWith(route),
	);

	const isAuthRoute = authRoutes.some((route) =>
		nextUrl.pathname.startsWith(route),
	);

	if (isProtectedRoute && !isLoggedIn) {
		return NextResponse.redirect(new URL("/login", nextUrl));
	}

	if (isSuperAdminRoute && (!isLoggedIn || !isSuperAdmin)) {
		return NextResponse.redirect(
			new URL(isLoggedIn ? "/dashboard" : "/login", nextUrl),
		);
	}

	if (isAuthRoute && isLoggedIn) {
		return NextResponse.redirect(new URL("/dashboard", nextUrl));
	}

	return NextResponse.next();
});

export const config = {
	matcher: [
		"/((?!api/trpc|api/cron|api/webhooks|api/leads|api/v1|_next/static|_next/image|favicon.ico).*)",
	],
};
