import type { MetadataRoute } from "next";
import { BRAND_CONFIG } from "~/config/brand";
import { getAllSolutionParams } from "~/lib/seo/solutions-data";

export default function sitemap(): MetadataRoute.Sitemap {
	const baseUrl = BRAND_CONFIG.websiteUrl;
	const now = new Date();

	// Core marketing & legal routes
	const coreRoutes: MetadataRoute.Sitemap = [
		{
			url: baseUrl,
			lastModified: now,
			changeFrequency: "daily",
			priority: 1.0,
		},
		{
			url: `${baseUrl}/features`,
			lastModified: now,
			changeFrequency: "weekly",
			priority: 0.9,
		},
		{
			url: `${baseUrl}/pricing`,
			lastModified: now,
			changeFrequency: "weekly",
			priority: 0.9,
		},
		{
			url: `${baseUrl}/privacy`,
			lastModified: now,
			changeFrequency: "monthly",
			priority: 0.5,
		},
		{
			url: `${baseUrl}/terms`,
			lastModified: now,
			changeFrequency: "monthly",
			priority: 0.5,
		},
		{
			url: `${baseUrl}/refund`,
			lastModified: now,
			changeFrequency: "monthly",
			priority: 0.5,
		},
		{
			url: `${baseUrl}/login`,
			lastModified: now,
			changeFrequency: "monthly",
			priority: 0.8,
		},
		{
			url: `${baseUrl}/register`,
			lastModified: now,
			changeFrequency: "monthly",
			priority: 0.8,
		},
	];

	// Programmatic solution pages for active features
	const solutionParams = getAllSolutionParams();
	const solutionRoutes: MetadataRoute.Sitemap = solutionParams.map(
		({ feature, vertical }) => ({
			url: `${baseUrl}/solutions/${feature}/${vertical}`,
			lastModified: now,
			changeFrequency: "weekly",
			priority: 0.7,
		}),
	);

	return [...coreRoutes, ...solutionRoutes];
}
