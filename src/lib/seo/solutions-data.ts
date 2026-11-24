/**
 * Programmatic SEO & Solutions Data Engine
 * Defines industry verticals and dynamic solution content generated
 * by crossing core features with target buyer verticals.
 */

import { BRAND_CONFIG } from "~/config";
import { FEATURE_REGISTRY, getAllFeatures, type FeatureDefinition } from "~/lib/features/registry";

export interface IndustryVertical {
	readonly slug: string;
	readonly name: string;
	readonly badge: string;
	readonly description: string;
	readonly targetPersona: string;
	readonly keyPainPoints: readonly string[];
}

export interface SolutionCapability {
	readonly title: string;
	readonly description: string;
	readonly impact: string;
}

export interface ComparisonCriterion {
	readonly criterion: string;
	readonly devcrm: string;
	readonly spreadsheets: string;
	readonly legacyCrm: string;
}

export interface SolutionFaqItem {
	readonly question: string;
	readonly answer: string;
}

export interface SolutionHowToStep {
	readonly name: string;
	readonly text: string;
}

export interface SolutionContent {
	readonly featureKey: string;
	readonly verticalSlug: string;
	readonly title: string;
	readonly heroBadge: string;
	readonly headline: string;
	readonly definitionBlock: string;
	readonly targetPersona: string;
	readonly capabilities: readonly SolutionCapability[];
	readonly comparisonMatrix: readonly ComparisonCriterion[];
	readonly faqItems: readonly SolutionFaqItem[];
	readonly howToSteps: readonly SolutionHowToStep[];
	readonly ctaText: string;
}

export const INDUSTRY_VERTICALS: readonly IndustryVertical[] = [
	{
		slug: "tech-agencies",
		name: "Tech & Software Agencies",
		badge: "Tailored for Software Development & IT Agencies",
		description:
			"Purpose-built operations for software development houses, digital product teams, and IT staffing firms.",
		targetPersona: "Agency Founders, VP of Operations & Delivery Directors",
		keyPainPoints: [
			"Scope creep and delayed milestone invoicing",
			"Disjointed deal pipelines that don't map to developer sprint capacity",
			"Manual PDF invoice generation that slows down accounts receivable",
		],
	},
	{
		slug: "consultancies",
		name: "Management & Strategic Consultancies",
		badge: "Built for Professional Consultancies & Advisory Firms",
		description:
			"Enterprise billing, quote conversions, and pipeline visibility for management consultancies and strategic advisors.",
		targetPersona: "Managing Partners & Operations Principals",
		keyPainPoints: [
			"Unclear proposal win rates and probability-weighted pipeline tracking",
			"Complex retainer agreements and quarterly client statements",
			"Fragmented client contact history and multi-stakeholder relationships",
		],
	},
	{
		slug: "saas-startups",
		name: "B2B SaaS & Tech Startups",
		badge: "Optimized for Early-Stage & High-Growth SaaS Teams",
		description:
			"Unified sales opportunities, recurring client subscriptions, and automated revenue telemetry.",
		targetPersona: "SaaS Founders, Revenue Operations & Growth Leads",
		keyPainPoints: [
			"Reconciling sales opportunities with active monthly subscriptions",
			"High churn caused by disconnected billing and customer communications",
			"Lack of instant quote-to-paid-subscription conversion flows",
		],
	},
	{
		slug: "freelance-studios",
		name: "Design & Creative Studios",
		badge: "Crafted for Boutique Studios & Creative Collectives",
		description:
			"Frictionless quoting, fast client approvals with e-signatures, and glassmorphic client catalogs.",
		targetPersona: "Studio Directors & Independent Design Leads",
		keyPainPoints: [
			"Slow client quote sign-offs delaying project kickoff",
			"Cluttered invoicing tools with confusing regional tax support",
			"Scattered portfolio proposals without automatic payment follow-ups",
		],
	},
	{
		slug: "b2b-services",
		name: "Professional B2B Services",
		badge: "Designed for Corporate B2B Service Providers",
		description:
			"End-to-end commercial operations, customer ledger control, and automated workflow triggers.",
		targetPersona: "Commercial Directors & Business Unit Managers",
		keyPainPoints: [
			"Uncollected receivables and overdue customer balances",
			"Manual inventory holds and uncoordinated service orders",
			"Siloed communication across sales, operations, and billing teams",
		],
	},
] as const;

export function getAllVerticals(): readonly IndustryVertical[] {
	return INDUSTRY_VERTICALS;
}

export function getVerticalBySlug(slug: string): IndustryVertical | undefined {
	return INDUSTRY_VERTICALS.find((v) => v.slug === slug);
}

/**
 * Returns all active (feature, vertical) parameter pairs for static generation.
 */
export function getAllSolutionParams(): { feature: string; vertical: string }[] {
	const activeFeatures = getAllFeatures().filter((f) => f.defaultEnabled);
	const verticals = getAllVerticals();

	return activeFeatures.flatMap((feat) =>
		verticals.map((vert) => ({
			feature: feat.key,
			vertical: vert.slug,
		})),
	);
}

/**
 * Dynamically constructs rich, AIO-optimized solution content
 * for any registered feature combined with an industry vertical.
 */
export function getSolutionContent(
	featureKey: string,
	verticalSlug: string,
): SolutionContent | null {
	const feature = FEATURE_REGISTRY[featureKey];
	const vertical = getVerticalBySlug(verticalSlug);

	if (!feature || !vertical) {
		return null;
	}

	const title = `${feature.name} for ${vertical.name}`;
	const headline = `Scale your ${vertical.name} with modern ${feature.name}`;
	const definitionBlock = `DevCRM ${feature.name} provides ${vertical.name.toLowerCase()} with a centralized, automated platform to manage operations, eliminate friction, and accelerate cash flow without the overhead of disparate tools or legacy enterprise software.`;

	const capabilities: SolutionCapability[] = [
		{
			title: `Tailored Workflow for ${vertical.name}`,
			description: `Designed specifically to eliminate ${vertical.keyPainPoints[0]?.toLowerCase() ?? "operational friction"}.`,
			impact: "Up to 3x faster delivery and revenue recognition",
		},
		{
			title: `Automated Lifecycle Management`,
			description: `Seamlessly bridge sales pipeline stages, client records, and recurring financial ledger events.`,
			impact: "Zero manual data re-entry across teams",
		},
		{
			title: `Enterprise Tenant Isolation & Security`,
			description: `Session-enforced multi-tenancy with AES-256-GCM data encryption and zero-knowledge client boundaries.`,
			impact: "SOC-ready architectural compliance by default",
		},
	];

	const comparisonMatrix: ComparisonCriterion[] = [
		{
			criterion: "Setup & Deployment Time",
			devcrm: "Instant (zero configuration needed)",
			spreadsheets: "Weeks of fragile formula building",
			legacyCrm: "3–6 months with costly consultants",
		},
		{
			criterion: "Multi-Tenant Isolation",
			devcrm: "Native session-enforced isolation & PII masking",
			spreadsheets: "None (high risk of data leaks)",
			legacyCrm: "Complex siloed database partitions",
		},
		{
			criterion: "Quote-to-Cash Automation",
			devcrm: "Single-click quote conversion & automated invoicing",
			spreadsheets: "Completely manual copy-pasting",
			legacyCrm: "Requires multiple 3rd-party integration add-ons",
		},
		{
			criterion: "Modern Developer Ergonomics",
			devcrm: "Next.js 15 App Router, zero-lag tRPC, and modern UI",
			spreadsheets: "Slow and prone to version conflicts",
			legacyCrm: "Clunky 2000s-era enterprise interfaces",
		},
	];

	const faqItems: SolutionFaqItem[] = [
		{
			question: `Why do ${vertical.name} choose DevCRM over generic CRMs?`,
			answer: `Generic CRMs separate sales pipelines from invoicing and client retainers. DevCRM combines Kanban deal pipelines, instant PDF invoicing, client ledger tracking, and automated workflow triggers into one glassmorphic workspace tailored for ${vertical.name.toLowerCase()}.`,
		},
		{
			question: `How fast can our team migrate to DevCRM?`,
			answer: `Most teams migrate within 15 minutes by importing existing client and contact CSVs or using our REST APIs. Free-tier onboarding allows instant workspace launch without requiring a credit card.`,
		},
		{
			question: `Is our customer data secure and compliant?`,
			answer: `Yes. DevCRM implements strict session-derived multi-tenant isolation, application-level PII encryption (AES-256-GCM), and role-based staff permissions so each organization's data remains strictly quarantined.`,
		},
	];

	const howToSteps: SolutionHowToStep[] = [
		{
			name: "Launch Your Organization Workspace",
			text: "Create a free tenant account with your agency domain in under 60 seconds.",
		},
		{
			name: `Configure ${feature.name}`,
			text: `Import your active accounts and configure customized stages aligned with ${vertical.name.toLowerCase()} workflows.`,
		},
		{
			name: "Automate and Accelerate Revenue",
			text: "Track opportunities, dispatch automated quotes, and collect receivables with instant payment reconciliation.",
		},
	];

	return {
		featureKey,
		verticalSlug,
		title,
		heroBadge: vertical.badge,
		headline,
		definitionBlock,
		targetPersona: vertical.targetPersona,
		capabilities,
		comparisonMatrix,
		faqItems,
		howToSteps,
		ctaText: `Launch ${vertical.name} Workspace`,
	};
}

/**
 * Generates OpenGraph and canonical SEO metadata for a solution route.
 */
export function buildSolutionMetadata(featureKey: string, verticalSlug: string) {
	const feature = FEATURE_REGISTRY[featureKey];
	const vertical = getVerticalBySlug(verticalSlug);
	if (!feature || !vertical || !feature.defaultEnabled) {
		return {
			title: `Solution Not Found | ${BRAND_CONFIG.name}`,
		};
	}
	const content = getSolutionContent(featureKey, verticalSlug);
	if (!content) {
		return {
			title: `Solution Not Found | ${BRAND_CONFIG.name}`,
		};
	}

	const title = `${content.title} | ${BRAND_CONFIG.name}`;
	const description = content.definitionBlock;
	const canonicalUrl = `${BRAND_CONFIG.websiteUrl}/solutions/${featureKey}/${verticalSlug}`;

	return {
		title,
		description,
		alternates: {
			canonical: canonicalUrl,
		},
		openGraph: {
			title,
			description,
			url: canonicalUrl,
			siteName: BRAND_CONFIG.name,
			type: "website" as const,
		},
		twitter: {
			card: "summary_large_image" as const,
			title,
			description,
		},
	};
}
