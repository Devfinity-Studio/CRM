/**
 * JSON-LD Schema.org Generator
 * Produces structured linked @graph metadata for Google AI Overviews,
 * rich search results (Rich Snippets, FAQ, Breadcrumbs), and LLM citation indexing.
 */

import { BRAND_CONFIG } from "~/config/brand";
import type { FeatureDefinition } from "~/lib/features/registry";
import type { IndustryVertical, SolutionContent } from "./solutions-data";

export interface JsonLdGraph {
	readonly "@context": "https://schema.org";
	readonly "@graph": readonly Record<string, unknown>[];
}

export function buildSolutionJsonLd(
	feature: FeatureDefinition,
	vertical: IndustryVertical,
	content: SolutionContent,
	siteUrl: string = BRAND_CONFIG.websiteUrl,
): JsonLdGraph {
	const canonicalUrl = `${siteUrl}/solutions/${feature.key}/${vertical.slug}`;

	const organizationNode = {
		"@type": "Organization",
		"@id": `${siteUrl}/#organization`,
		name: BRAND_CONFIG.name,
		url: siteUrl,
		logo: `${siteUrl}${BRAND_CONFIG.assets.logo}`,
		sameAs: BRAND_CONFIG.socials.map((s) => s.href),
		contactPoint: {
			"@type": "ContactPoint",
			email: BRAND_CONFIG.supportEmail,
			contactType: "customer support",
		},
	};

	const softwareNode = {
		"@type": "SoftwareApplication",
		"@id": `${siteUrl}/#software`,
		name: `${BRAND_CONFIG.name} — ${feature.name}`,
		applicationCategory: "BusinessApplication",
		operatingSystem: "Cloud, Web browser",
		description: content.definitionBlock,
		url: canonicalUrl,
		author: {
			"@id": `${siteUrl}/#organization`,
		},
		offers: {
			"@type": "Offer",
			price: "0",
			priceCurrency: "USD",
			category: "Free Tier Available",
		},
	};

	const breadcrumbNode = {
		"@type": "BreadcrumbList",
		"@id": `${canonicalUrl}/#breadcrumbs`,
		itemListElement: [
			{
				"@type": "ListItem",
				position: 1,
				name: "Home",
				item: siteUrl,
			},
			{
				"@type": "ListItem",
				position: 2,
				name: "Solutions",
				item: `${siteUrl}/solutions`,
			},
			{
				"@type": "ListItem",
				position: 3,
				name: `${feature.name} for ${vertical.name}`,
				item: canonicalUrl,
			},
		],
	};

	const faqNode = {
		"@type": "FAQPage",
		"@id": `${canonicalUrl}/#faq`,
		mainEntity: content.faqItems.map((item) => ({
			"@type": "Question",
			name: item.question,
			acceptedAnswer: {
				"@type": "Answer",
				text: item.answer,
			},
		})),
	};

	const howToNode = {
		"@type": "HowTo",
		"@id": `${canonicalUrl}/#howto`,
		name: `How ${vertical.name} Get Started with ${feature.name}`,
		description: `Step-by-step guide to deploying ${feature.name.toLowerCase()} in DevCRM.`,
		step: content.howToSteps.map((s, idx) => ({
			"@type": "HowToStep",
			position: idx + 1,
			name: s.name,
			text: s.text,
		})),
	};

	return {
		"@context": "https://schema.org",
		"@graph": [
			organizationNode,
			softwareNode,
			breadcrumbNode,
			faqNode,
			howToNode,
		],
	};
}
