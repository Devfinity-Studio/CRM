import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const MAINTENANCE_KEY = "devcrm:global:maintenance_mode";

// Dev/test-only in-memory fallback state (never used in production)
let devMaintenanceMode = false;
const devRateLimitStore = new Map<string, number[]>();

let redisClient: Redis | null = null;
const rateLimiters = new Map<string, Ratelimit>();

export function getRedisClient(): Redis | null {
	if (redisClient) return redisClient;

	const url = process.env.UPSTASH_REDIS_REST_URL;
	const token = process.env.UPSTASH_REDIS_REST_TOKEN;

	if (url && token) {
		redisClient = new Redis({ url, token });
		return redisClient;
	}

	return null;
}

/**
 * Syncs maintenance mode state to Edge-compatible Upstash Redis
 * (with in-memory fallback in non-production environments).
 */
export async function setMaintenanceMode(enabled: boolean): Promise<void> {
	const redis = getRedisClient();
	if (redis) {
		await redis.set(MAINTENANCE_KEY, enabled ? "1" : "0");
		return;
	}

	if (process.env.NODE_ENV !== "production") {
		devMaintenanceMode = enabled;
	}
}

/**
 * Reads maintenance mode state from Edge-compatible Upstash Redis
 * (with in-memory fallback in non-production environments).
 */
export async function getMaintenanceMode(): Promise<boolean> {
	const redis = getRedisClient();
	if (redis) {
		try {
			const val = await redis.get<string | number | boolean>(MAINTENANCE_KEY);
			return val === "1" || val === 1 || val === true;
		} catch (err) {
			console.error("[Redis] Failed to read maintenance mode:", err);
			return false;
		}
	}

	if (process.env.NODE_ENV !== "production") {
		return devMaintenanceMode;
	}

	return false;
}

export interface RateLimitConfig {
	prefix: string;
	maxRequests: number;
	windowMs: number;
	windowLabel: `${number} s` | `${number} m` | `${number} h`;
}

export interface RateLimitResult {
	success: boolean;
	limit: number;
	remaining: number;
	reset: number;
}

/**
 * Sliding-window rate limiter backed by Upstash Ratelimit in production,
 * with an in-memory sliding-window fallback ONLY when NODE_ENV !== "production".
 */
export async function checkRateLimit(
	identifier: string,
	config: RateLimitConfig,
): Promise<RateLimitResult> {
	const redis = getRedisClient();

	if (redis) {
		let limiter = rateLimiters.get(config.prefix);
		if (!limiter) {
			limiter = new Ratelimit({
				redis,
				limiter: Ratelimit.slidingWindow(
					config.maxRequests,
					config.windowLabel,
				),
				analytics: false,
				prefix: `devcrm:rl:${config.prefix}`,
			});
			rateLimiters.set(config.prefix, limiter);
		}

		const res = await limiter.limit(identifier);
		return {
			success: res.success,
			limit: res.limit,
			remaining: res.remaining,
			reset: res.reset,
		};
	}

	// Fail closed in production if Redis is not configured
	if (process.env.NODE_ENV === "production") {
		console.error(
			`[RateLimit] UPSTASH_REDIS_REST_URL/TOKEN missing in production for ${config.prefix}`,
		);
		return {
			success: false,
			limit: config.maxRequests,
			remaining: 0,
			reset: Date.now() + config.windowMs,
		};
	}

	// In-memory sliding-window fallback for development & Vitest
	const now = Date.now();
	const key = `${config.prefix}:${identifier}`;
	const windowStart = now - config.windowMs;
	const timestamps = (devRateLimitStore.get(key) ?? []).filter(
		(t) => t > windowStart,
	);

	if (timestamps.length >= config.maxRequests) {
		devRateLimitStore.set(key, timestamps);
		return {
			success: false,
			limit: config.maxRequests,
			remaining: 0,
			reset: (timestamps[0] ?? now) + config.windowMs,
		};
	}

	timestamps.push(now);
	devRateLimitStore.set(key, timestamps);

	return {
		success: true,
		limit: config.maxRequests,
		remaining: Math.max(0, config.maxRequests - timestamps.length),
		reset: now + config.windowMs,
	};
}

export function resetDevRateLimitStore(): void {
	devRateLimitStore.clear();
	devMaintenanceMode = false;
}

export function getClientIp(headers: Headers): string {
	const forwarded = headers.get("x-forwarded-for");
	if (forwarded) {
		return forwarded.split(",")[0]?.trim() || "unknown";
	}
	return headers.get("x-real-ip") || "unknown";
}
