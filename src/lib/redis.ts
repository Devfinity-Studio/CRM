import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const MAINTENANCE_KEY = "devcrm:global:maintenance_mode";

// Dev/test-only in-memory fallback state (never used in production)
const globalForRedisFallback = globalThis as unknown as {
	__devcrmMaintenanceMode?: boolean;
};
const devRateLimitStore = new Map<string, number[]>();
const devLocks = new Set<string>();

let redisClient: Redis | null = null;
const rateLimiters = new Map<string, Ratelimit>();

export function getRedisClient(): Redis | null {
	if (redisClient) return redisClient;

	const rawUrl = process.env.UPSTASH_REDIS_REST_URL;
	const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
	const url = rawUrl
		?.trim()
		.replace(/^["']|["']$/g, "")
		.trim();

	if (url && token) {
		try {
			new URL(url);
			redisClient = new Redis({ url, token });
			return redisClient;
		} catch (err) {
			console.error("[Redis] Invalid UPSTASH_REDIS_REST_URL:", err);
			return null;
		}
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
		globalForRedisFallback.__devcrmMaintenanceMode = enabled;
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
		return Boolean(globalForRedisFallback.__devcrmMaintenanceMode);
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

		try {
			const res = await limiter.limit(identifier);
			return {
				success: res.success,
				limit: res.limit,
				remaining: res.remaining,
				reset: res.reset,
			};
		} catch (err) {
			console.error(`[RateLimit] Redis error for ${config.prefix}:`, err);
			return {
				success: true,
				limit: config.maxRequests,
				remaining: config.maxRequests,
				reset: Date.now() + config.windowMs,
			};
		}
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
	devLocks.clear();
	globalForRedisFallback.__devcrmMaintenanceMode = false;
}

/**
 * Acquires a distributed lock with TTL using Upstash Redis SET NX EX
 * (with in-memory dev/test fallback).
 */
export async function acquireDistributedLock(
	key: string,
	ttlSeconds = 60,
): Promise<boolean> {
	const lockKey = `devcrm:lock:${key}`;
	const redis = getRedisClient();

	if (redis) {
		const result = await redis.set(lockKey, "1", { nx: true, ex: ttlSeconds });
		return result === "OK";
	}

	if (process.env.NODE_ENV !== "production") {
		if (devLocks.has(lockKey)) return false;
		devLocks.add(lockKey);
		return true;
	}

	return false;
}

export async function releaseDistributedLock(key: string): Promise<void> {
	const lockKey = `devcrm:lock:${key}`;
	const redis = getRedisClient();

	if (redis) {
		await redis.del(lockKey);
		return;
	}

	if (process.env.NODE_ENV !== "production") {
		devLocks.delete(lockKey);
	}
}

export function getClientIp(headers: Headers): string {
	const forwarded = headers.get("x-forwarded-for");
	if (forwarded) {
		return forwarded.split(",")[0]?.trim() || "unknown";
	}
	return headers.get("x-real-ip") || "unknown";
}
