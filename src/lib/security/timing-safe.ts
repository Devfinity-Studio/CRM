import crypto from "crypto";

/**
 * Constant-time string comparison using crypto.timingSafeEqual.
 * Pads/hashes inputs to fixed length via SHA-256 to prevent length-leakage
 * while avoiding Buffer length mismatch errors.
 */
export function timingSafeCompare(
	a: string | null | undefined,
	b: string | null | undefined,
): boolean {
	if (!a || !b) return false;
	const hashA = crypto.createHash("sha256").update(a).digest();
	const hashB = crypto.createHash("sha256").update(b).digest();
	return crypto.timingSafeEqual(hashA, hashB);
}
