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
	"hasDataExport",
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
		targetPlans: [],
	},
	hasClients: {
		key: "hasClients",
		name: "Clients & Contacts CRM",
		description: "Company accounts, POC directory, and activity timelines.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: [],
	},
	hasTasks: {
		key: "hasTasks",
		name: "Tasks & Follow-up Reminders",
		description:
			"Scheduled follow-ups, priority queues, and deal-linked reminders.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: [],
	},
	hasMarketing: {
		key: "hasMarketing",
		name: "Marketing & Ad Attribution",
		description: "Ad campaign ROI tracking and inbound lead webhooks.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: [],
	},
	hasInventory: {
		key: "hasInventory",
		name: "Inventory & Stock Ledger",
		description:
			"SKU management, soft reservations, and stock movement history.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: [],
	},
	hasSubscriptions: {
		key: "hasSubscriptions",
		name: "Recurring Subscriptions",
		description: "Automated recurring billing cycles and dunning workflows.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: [],
	},
	hasAutomations: {
		key: "hasAutomations",
		name: "Workflow Automations",
		description:
			"Trigger-based actions, scheduled reminders, and event bus rules.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: [],
	},
	hasCustomDomains: {
		key: "hasCustomDomains",
		name: "Custom Tenant Domains & Brand Mark",
		description:
			"White-label portal CNAME routing and custom brand mark uploads.",
		defaultEnabled: false,
		defaultRolloutPercentage: 100,
		targetPlans: [],
	},
	hasDataExport: {
		key: "hasDataExport",
		name: "Data Export & Portability",
		description:
			"Export CRM records, GSTR-1 compliance reports, and full workspace JSON/CSV archives.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: [],
	},
	hasWebhooks: {
		key: "hasWebhooks",
		name: "Outbound Webhooks (Svix)",
		description:
			"Reliable signed outbound webhooks via Svix and durable outbox.",
		defaultEnabled: false,
		defaultRolloutPercentage: 100,
		targetPlans: [],
	},
	hasApiKeys: {
		key: "hasApiKeys",
		name: "Developer API Keys",
		description: "Scoped programmatic REST/tRPC access keys.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: [],
	},
	hasQuotes: {
		key: "hasQuotes",
		name: "Quotations & E-Sign",
		description: "Interactive proposals, line items, and client e-signatures.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: [],
	},
	hasInvoicing: {
		key: "hasInvoicing",
		name: "Multi-Currency Invoicing",
		description: "PDF invoicing, tax breakdowns, and payment reconciliation.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: [],
	},
	hasAiInsights: {
		key: "hasAiInsights",
		name: "AI Deal Insights",
		description: "Generative deal risk analysis and forecasting insights.",
		defaultEnabled: false,
		defaultRolloutPercentage: 0,
		targetPlans: [],
	},
	online_invoice_payments: {
		key: "online_invoice_payments",
		name: "Online Invoice Payments",
		description:
			"Accept online invoice payments via tenant-connected Razorpay or Stripe gateways.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: [],
	},
	accounting_reports: {
		key: "accounting_reports",
		name: "Accounting & GSTR-1 Reports",
		description:
			"GST compliance exports (JSON/CSV), tax liability summary, and Tally sales register.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: [],
	},
	dodo_payments: {
		key: "dodo_payments",
		name: "Dodo Payments Gateway",
		description:
			"Enable Dodo Payments global checkout and customer billing portal for SaaS plans.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: [],
	},
	razorpay_payments: {
		key: "razorpay_payments",
		name: "Razorpay Payments Gateway",
		description:
			"Enable Razorpay UPI/INR/Card checkout and webhook reconciliation for SaaS plans.",
		defaultEnabled: true,
		defaultRolloutPercentage: 100,
		targetPlans: [],
	},
};

export function getFeatureDisplayName(key?: string | null): string {
	if (!key) return "This feature";
	const def = CANONICAL_FEATURES[key as RuntimeFeatureKey];
	return def?.name ?? "This feature";
}
