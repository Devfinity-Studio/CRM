import { z } from "zod";

export const navItemConfigSchema = z.object({
	label: z.string(),
	href: z.string(),
	featureKey: z
		.enum([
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
		])
		.optional(),
});

export type NavItemConfig = z.infer<typeof navItemConfigSchema>;

export const PROTECTED_ROUTES = [
	"/dashboard",
	"/admin",
	"/superadmin",
	"/deals",
	"/clients",
	"/pipeline",
	"/billing",
	"/products",
	"/inventory",
	"/automations",
	"/marketing",
	"/tasks",
	"/settings",
	"/onboarding",
] as const;

export const AUTH_ROUTES = ["/login", "/register"] as const;

export const PUBLIC_ROUTES = [
	"/features",
	"/pricing",
	"/privacy",
	"/terms",
	"/refund",
	"/maintenance",
] as const;

export const MAINTENANCE_BYPASS_ROUTES = [
	"/superadmin",
	"/admin",
	"/api/auth",
	"/maintenance",
	"/login",
] as const;

export const ALLOWED_UNONBOARDED_ROUTES = [
	"/dashboard",
	"/settings/profile",
] as const;

export const DASHBOARD_NAV_CONFIG: NavItemConfig[] = [
	{ label: "Dashboard", href: "/dashboard" },
	{ label: "Deals", href: "/deals" },
	{ label: "Contacts", href: "/clients" },
	{
		label: "Invoices & Quotes",
		href: "/billing/invoices",
		featureKey: "hasInvoicing",
	},
	{
		label: "Accounting Reports",
		href: "/billing/reports",
		featureKey: "accounting_reports",
	},
	{
		label: "Inventory",
		href: "/inventory/products",
		featureKey: "hasInventory",
	},
	{
		label: "Subscriptions",
		href: "/billing/subscriptions",
		featureKey: "hasSubscriptions",
	},
	{ label: "Automations", href: "/automations", featureKey: "hasAutomations" },
	{ label: "Settings", href: "/settings/profile" },
];
