import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "~/lib/redis";
import { createTRPCContext } from "~/server/api/trpc";

export async function GET(req: Request) {
	const ip = getClientIp(req.headers);
	const ipLimit = await checkRateLimit(ip, {
		prefix: "v1-ip",
		maxRequests: 60,
		windowMs: 60_000,
		windowLabel: "1 m",
	});
	if (!ipLimit.success) {
		return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
	}

	// Use the TRPC Context creation which now handles API keys
	const ctx = await createTRPCContext({ headers: req.headers });

	if (!ctx.session?.user) {
		return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
	}

	if (ctx.maintenanceMode && ctx.session.user.systemRole !== "SUPER_ADMIN") {
		return NextResponse.json(
			{
				error: "MAINTENANCE_MODE: Platform is undergoing scheduled maintenance",
			},
			{ status: 503 },
		);
	}

	if (ctx.session.user.organizationId) {
		const orgLimit = await checkRateLimit(ctx.session.user.organizationId, {
			prefix: "v1-org",
			maxRequests: 120,
			windowMs: 60_000,
			windowLabel: "1 m",
		});
		if (!orgLimit.success) {
			return NextResponse.json(
				{ error: "Organization rate limit exceeded" },
				{ status: 429 },
			);
		}
	}

	return NextResponse.json({
		message: "Authenticated successfully",
		user: {
			id: ctx.session.user.id,
			name: ctx.session.user.name,
			email: ctx.session.user.email,
			organizationId: ctx.session.user.organizationId,
		},
	});
}
