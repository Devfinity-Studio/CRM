import type { MetadataRoute } from "next";
import { BRAND_CONFIG } from "~/config/brand";

export default function robots(): MetadataRoute.Robots {
	const baseUrl = BRAND_CONFIG.websiteUrl;

	return {
		rules: [
			{
				userAgent: "*",
				allow: [
					"/",
					"/pricing",
					"/privacy",
					"/terms",
					"/refund",
					"/solutions/",
					"/login",
					"/register",
				],
				disallow: [
					"/dashboard/",
					"/admin/",
					"/superadmin/",
					"/api/",
					"/public/",
					"/c/",
					"/settings/",
					"/billing/",
					"/deals/",
					"/clients/",
					"/automations/",
					"/inventory/",
					"/marketing/",
				],
			},
			{
				userAgent: [
					"GPTBot",
					"ClaudeBot",
					"PerplexityBot",
					"Google-Extended",
					"Applebot-Extended",
				],
				allow: ["/", "/solutions/"],
				disallow: ["/dashboard/", "/admin/", "/superadmin/", "/api/", "/c/"],
			},
		],
		sitemap: `${baseUrl}/sitemap.xml`,
	};
}
