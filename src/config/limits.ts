import { z } from "zod";

export const limitsConfigSchema = z.object({
	defaultPageSize: z.number().int().min(1).max(100),
	maxPageSize: z.number().int().min(1).max(500),
	cronBatchSize: z.number().int().min(1).max(500),
	maxUploadSizeBytes: z.number().int().min(1024),
	allowedMimeTypes: z.array(z.string()),
	rateLimits: z.object({
		authPerMin: z.number().int().min(1),
		publicPerMin: z.number().int().min(1),
		leadsPerMinIp: z.number().int().min(1),
		leadsPerMinOrg: z.number().int().min(1),
	}),
	defaultTrialDays: z.number().int().min(0).max(90),
});

export type LimitsConfig = z.infer<typeof limitsConfigSchema>;

export const DEFAULT_LIMITS: LimitsConfig = limitsConfigSchema.parse({
	defaultPageSize: 50,
	maxPageSize: 100,
	cronBatchSize: 100,
	maxUploadSizeBytes: 10 * 1024 * 1024, // 10 MB
	allowedMimeTypes: [
		"image/png",
		"image/jpeg",
		"image/webp",
		"application/pdf",
		"text/csv",
	],
	rateLimits: {
		authPerMin: 20,
		publicPerMin: 60,
		leadsPerMinIp: 60,
		leadsPerMinOrg: 120,
	},
	defaultTrialDays: 14,
});
