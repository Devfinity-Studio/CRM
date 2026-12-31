import { z } from "zod";

export const FEATURE_KEYS = [
	"hasDeals",
	"hasClients",
	"hasTasks",
	"hasMarketing",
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
	"dodo_payments",
	"razorpay_payments",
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
	hasDeals: {
		key: "hasDeals",
		name: "Deals & Sales Pipeline",
		description: "Kanban deal boards, stage forecasting, and pipeline metrics.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: ["FREE", "PRO", "ENTERPRISE"],
	},
	hasClients: {
		key: "hasClients",
		name: "Clients & Contacts CRM",
		description: "Company accounts, POC directory, and activity timelines.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: ["FREE", "PRO", "ENTERPRISE"],
	},
	hasTasks: {
		key: "hasTasks",
		name: "Tasks & Follow-up Reminders",
		description:
			"Scheduled follow-ups, priority queues, and deal-linked reminders.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: ["FREE", "PRO", "ENTERPRISE"],
	},
	hasMarketing: {
		key: "hasMarketing",
		name: "Marketing & Ad Attribution",
		description: "Ad campaign ROI tracking and inbound lead webhooks.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: ["FREE", "PRO", "ENTERPRISE"],
	},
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
			"GST compliance exports (JSON/CSV), tax liability summary, and Tally sales register.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: ["FREE", "PRO", "ENTERPRISE"],
	},
	dodo_payments: {
		key: "dodo_payments",
		name: "Dodo Payments Gateway",
		description:
			"Enable Dodo Payments global checkout and customer billing portal for SaaS plans.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: ["FREE", "PRO", "ENTERPRISE"],
	},
	razorpay_payments: {
		key: "razorpay_payments",
		name: "Razorpay Payments Gateway",
		description:
			"Enable Razorpay UPI/INR/Card checkout and webhook reconciliation for SaaS plans.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: ["FREE", "PRO", "ENTERPRISE"],
	},
};
