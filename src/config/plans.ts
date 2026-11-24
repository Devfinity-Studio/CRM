/**
 * DevCRM Platform Plan & Numerical Quota Matrix
 * Defines subscription tiers, resource thresholds, and feature entitlements.
 */

export type QuotaResourceKey =
	| "maxEmployees"
	| "monthlyInvoices"
	| "monthlyQuotes"
	| "maxContacts"
	| "customDomain"
	| "apiAccess";

export interface PlanQuotaLimits {
	maxEmployees: number; // -1 for unlimited
	monthlyInvoices: number; // -1 for unlimited
	monthlyQuotes: number; // -1 for unlimited
	maxContacts: number; // -1 for unlimited
	customDomain: boolean;
	apiAccess: boolean;
}

export interface PlanDefinition {
	code: string;
	name: string;
	description: string;
	priceMonthlyUsd: number;
	priceMonthlyInr: number;
	quotas: PlanQuotaLimits;
	features: readonly string[];
}

export const PLAN_TIERS: Record<string, PlanDefinition> = {
	FREE: {
		code: "FREE",
		name: "Free Starter Tier",
		description: "Essential CRM, sales pipeline, and invoicing for small studios & freelancers.",
		priceMonthlyUsd: 0,
		priceMonthlyInr: 0,
		quotas: {
			maxEmployees: 3,
			monthlyInvoices: 10,
			monthlyQuotes: 10,
			maxContacts: 100,
			customDomain: false,
			apiAccess: false,
		},
		features: [
			"Up to 3 team members",
			"10 invoices & 10 quotes / mo",
			"100 client contacts",
			"Kanban sales pipeline",
			"Basic PDF export",
		],
	},
	PRO: {
		code: "PRO",
		name: "Pro Growth Tier",
		description: "Full-featured multi-currency invoicing, automation, and expanding agency teams.",
		priceMonthlyUsd: 29,
		priceMonthlyInr: 2499,
		quotas: {
			maxEmployees: 15,
			monthlyInvoices: 250,
			monthlyQuotes: 250,
			maxContacts: 2500,
			customDomain: true,
			apiAccess: true,
		},
		features: [
			"Up to 15 team members",
			"250 invoices & 250 quotes / mo",
			"2,500 client contacts",
			"Custom domain branding",
			"API Keys & Developer Webhooks",
			"Workflow automations",
		],
	},
	ENTERPRISE: {
		code: "ENTERPRISE",
		name: "Enterprise Scale Tier",
		description: "Unlimited scale, dedicated webhook throughput, and custom SLA support.",
		priceMonthlyUsd: 99,
		priceMonthlyInr: 7999,
		quotas: {
			maxEmployees: -1,
			monthlyInvoices: -1,
			monthlyQuotes: -1,
			maxContacts: 25000,
			customDomain: true,
			apiAccess: true,
		},
		features: [
			"Unlimited team members",
			"Unlimited monthly invoices & quotes",
			"25,000 client contacts",
			"Dedicated Svix & Dodo throughput",
			"Custom domain with SSL",
			"Audit trail & export",
		],
	},
};

export const DEFAULT_PLAN = PLAN_TIERS.FREE;
