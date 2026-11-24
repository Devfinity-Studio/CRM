/**
 * Mutable CMS and Content Configuration Layer
 * Drives landing page hero copy, feature capability highlights, announcements,
 * and onboarding tours. Allows future CMS or remote config synchronization
 * without modifying UI template code.
 */

export type FeatureIconIdentifier =
	| "Layers"
	| "DollarSign"
	| "BarChart3"
	| "Shield"
	| "Users"
	| "Sparkles";

export interface FeatureCardContent {
	readonly id: string;
	readonly icon: FeatureIconIdentifier;
	readonly title: string;
	readonly description: string;
	readonly colorVariant: "primary" | "emerald" | "sky" | "amber" | "purple";
}

export interface TrustBadgeItem {
	readonly label: string;
}

export interface HeroSectionContent {
	readonly badgeText: string;
	readonly headlineMain: string;
	readonly headlineHighlight: string;
	readonly description: string;
	readonly primaryCta: {
		readonly label: string;
		readonly href: string;
	};
	readonly secondaryCta: {
		readonly label: string;
		readonly href: string;
	};
	readonly trustBadges: readonly TrustBadgeItem[];
}

export interface FeatureShowcaseContent {
	readonly sectionTitle: string;
	readonly sectionSubtitle: string;
	readonly cards: readonly FeatureCardContent[];
}

export interface AnnouncementBannerContent {
	readonly isEnabled: boolean;
	readonly badge: string;
	readonly message: string;
	readonly link?: {
		readonly label: string;
		readonly href: string;
	};
}

export interface CmsContentConfig {
	readonly hero: HeroSectionContent;
	readonly showcase: FeatureShowcaseContent;
	readonly announcement: AnnouncementBannerContent;
}

export const CMS_CONTENT: CmsContentConfig = {
	announcement: {
		isEnabled: false,
		badge: "New Release",
		message: "Phase 60: Modular architecture baseline and dynamic registry are live.",
		link: {
			label: "View Changelog",
			href: "/dashboard",
		},
	},
	hero: {
		badgeText: "Flagship B2B Revenue Operations Platform",
		headlineMain: "Grow pipeline. Manage quotes.",
		headlineHighlight: "Collect receivables faster.",
		description:
			"DevCRM brings together modern sales deal pipelines, client catalogs, PDF invoicing, customer statements, and multi-tenant ledger control into one glassmorphic workspace.",
		primaryCta: {
			label: "Launch Client Workspace",
			href: "/dashboard",
		},
		secondaryCta: {
			label: "Get Started",
			href: "/register",
		},
		trustBadges: [
			{ label: "Multi-Tenant Architecture" },
			{ label: "Dodo Payments & Svix Ready" },
			{ label: "Zero-Lag tRPC Endpoints" },
		],
	},
	showcase: {
		sectionTitle: "Enterprise Revenue Infrastructure",
		sectionSubtitle:
			"Designed for modern B2B technology agencies, consultancies, and SaaS operators.",
		cards: [
			{
				id: "deals-pipeline",
				icon: "Layers",
				title: "Kanban Deal Pipeline",
				description:
					"Smooth drag-and-drop opportunity tracking, probability weighting, weighted forecast calculators, and client account association.",
				colorVariant: "primary",
			},
			{
				id: "invoicing-retainers",
				icon: "DollarSign",
				title: "Invoicing & Retainers",
				description:
					"Create itemized quotes, convert to invoices, capture signatures, track overdue balances, and monitor recurring client subscriptions.",
				colorVariant: "emerald",
			},
			{
				id: "marketing-attribution",
				icon: "BarChart3",
				title: "Marketing & ROAS Attribution",
				description:
					"Connect ad networks, log campaign spend, evaluate Cost Per Lead (CPL), and calculate customer acquisition cost automatically.",
				colorVariant: "sky",
			},
		],
	},
};
