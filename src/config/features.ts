import { z } from "zod";

export const FEATURE_KEYS = [
	"hasInventory",
	"hasSubscriptions",
	"hasAutomations",
	"hasCustomDomains",
	"hasWebhooks",
	"hasApiKeys",
	"hasQuotes",
	"hasInvoicing",
	"hasAiInsights",
	"online_invoice_payments",
	"accounting_reports",
] as const;

export type RuntimeFeatureKey = (typeof FEATURE_KEYS)[number];

export const featureDefinitionSchema = z.object({
	key: z.enum(FEATURE_KEYS),
	name: z.string(),
	description: z.string(),
	defaultEnabled: z.boolean(),
	defaultRolloutPercentage: z.number().int().min(0).max(100),
	targetPlans: z.array(z.string()),
});

export type CanonicalFeatureDefinition = z.infer<
	typeof featureDefinitionSchema
>;

export const CANONICAL_FEATURES: Record<
	RuntimeFeatureKey,
	CanonicalFeatureDefinition
> = {
	hasInventory: {
		key: "hasInventory",
		name: "Inventory & Stock Ledger",
		description:
			"SKU management, soft reservations, and stock movement history.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: ["FREE", "PRO", "ENTERPRISE"],
	},
	hasSubscriptions: {
		key: "hasSubscriptions",
		name: "Recurring Subscriptions",
		description: "Automated recurring billing cycles and dunning workflows.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: ["FREE", "PRO", "ENTERPRISE"],
	},
	hasAutomations: {
		key: "hasAutomations",
		name: "Workflow Automations",
		description:
			"Trigger-based actions, scheduled reminders, and event bus rules.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: ["PRO", "ENTERPRISE"],
	},
	hasCustomDomains: {
		key: "hasCustomDomains",
		name: "Custom Tenant Domains",
		description: "White-label portal CNAME routing for client portals.",
		defaultEnabled: false,
		defaultRolloutPercentage: 100,
		targetPlans: ["PRO", "ENTERPRISE"],
	},
	hasWebhooks: {
		key: "hasWebhooks",
		name: "Outbound Webhooks (Svix)",
		description:
			"Reliable signed outbound webhooks via Svix and durable outbox.",
		defaultEnabled: false,
		defaultRolloutPercentage: 100,
		targetPlans: ["PRO", "ENTERPRISE"],
	},
	hasApiKeys: {
		key: "hasApiKeys",
		name: "Developer API Keys",
		description: "Scoped programmatic REST/tRPC access keys.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: ["FREE", "PRO", "ENTERPRISE"],
	},
	hasQuotes: {
		key: "hasQuotes",
		name: "Quotations & E-Sign",
		description: "Interactive proposals, line items, and client e-signatures.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: ["FREE", "PRO", "ENTERPRISE"],
	},
	hasInvoicing: {
		key: "hasInvoicing",
		name: "Multi-Currency Invoicing",
		description: "PDF invoicing, tax breakdowns, and payment reconciliation.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: ["FREE", "PRO", "ENTERPRISE"],
	},
	hasAiInsights: {
		key: "hasAiInsights",
		name: "AI Deal Insights",
		description: "Generative deal risk analysis and forecasting insights.",
		defaultEnabled: false,
		defaultRolloutPercentage: 0,
		targetPlans: ["ENTERPRISE"],
	},
	online_invoice_payments: {
		key: "online_invoice_payments",
		name: "Online Invoice Payments",
		description:
			"Accept online invoice payments via tenant-connected Razorpay or Stripe gateways.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: ["FREE", "PRO", "ENTERPRISE"],
	},
	accounting_reports: {
		key: "accounting_reports",
		name: "Accounting & GSTR-1 Reports",
		description:
			"GSTR-1 compliance exports, tax liability summaries, and Tally sales register CSV.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: ["FREE", "PRO", "ENTERPRISE"],
	},
};
