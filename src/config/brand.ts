/**
 * Static Brand Configuration
 * Core brand constants, identity markers, logo paths, and primary navigation definitions.
 * Separated from mutable CMS content so changes to branding remain type-safe and consistent.
 */

export interface BrandLogoAssets {
	readonly icon: string;
	readonly logo: string;
	readonly favicon: string;
	readonly alt: string;
}

export interface NavLinkItem {
	readonly label: string;
	readonly href: string;
	readonly isExternal?: boolean;
}

export interface SocialLinkItem {
	readonly platform: string;
	readonly href: string;
}

export const BRAND_CONFIG = {
	name: "DevCRM",
	shortName: "DevCRM",
	companyName: "DevCRM Platform",
	tagline: "Flagship B2B Revenue Operations Platform",
	description:
		"Modern sales deal pipelines, client catalogs, PDF invoicing, customer statements, and multi-tenant ledger control in one glassmorphic workspace.",
	supportEmail: "support@devfinity.net",
	websiteUrl: "https://crm.devfinity.net",
	assets: {
		icon: "/devfinity.png",
		logo: "/devfinity.png",
		favicon: "/favicon.ico",
		alt: "Devfinity Logo",
	} as BrandLogoAssets,
	primaryNav: [
		{ label: "Sign In", href: "/login" },
		{ label: "Get Started", href: "/register" },
	] as const satisfies readonly NavLinkItem[],
	footerNav: [
		{ label: "Login", href: "/login" },
		{ label: "Sign Up", href: "/register" },
		{ label: "Dashboard", href: "/dashboard" },
	] as const satisfies readonly NavLinkItem[],
	socials: [
		{ platform: "GitHub", href: "https://github.com" },
		{ platform: "Twitter", href: "https://twitter.com" },
	] as const satisfies readonly SocialLinkItem[],
	getCopyrightText: (year: number = new Date().getFullYear()): string =>
		`© ${year} DevCRM Platform. All rights reserved.`,
} as const;

export type BrandConfig = typeof BRAND_CONFIG;
