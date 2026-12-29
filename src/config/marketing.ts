import type { LucideIcon } from "lucide-react";
import {
	CreditCard,
	FileSignature,
	Globe,
	Kanban,
	Receipt,
	Zap,
} from "lucide-react";

export interface MarketingFeatureItem {
	title: string;
	description: string;
	icon: LucideIcon;
	href: string;
}

export const MARKETING_FEATURES: readonly MarketingFeatureItem[] = [
	{
		title: "Sales Pipeline & Forecasting",
		description:
			"Drag-and-drop Kanban stages, weighted probability forecasting, and soft SKU inventory holds.",
		icon: Kanban,
		href: "/solutions/deals/saas-startups",
	},
	{
		title: "Quote E-Signatures",
		description:
			"Send branded proposals with a 1-click public digital signature pad that auto-updates deal stages.",
		icon: FileSignature,
		href: "/solutions/quotes/consultancies",
	},
	{
		title: "Multi-Currency GST/VAT Invoicing",
		description:
			"Issue invoices in USD, EUR, GBP, or INR with locked Frankfurter FX rates and GSTR-1 / Tally exports.",
		icon: Receipt,
		href: "/solutions/invoicing/tech-agencies",
	},
	{
		title: "Online Invoice Payments",
		description:
			"Connect your own Razorpay or Stripe keys to accept instant Pay Now checkouts on public invoices.",
		icon: CreditCard,
		href: "/solutions/invoicing/saas-startups",
	},
	{
		title: "Event-Driven Automations",
		description:
			"Trigger Slack/webhook alerts, tasks, and Resend receipt emails on quote acceptance or invoice payment.",
		icon: Zap,
		href: "/solutions/automations/tech-agencies",
	},
	{
		title: "Custom Tenant Domains",
		description:
			"Serve client portals, quotes, and invoices on your own white-label CNAME with strict tenant isolation.",
		icon: Globe,
		href: "/solutions/custom-domains/consultancies",
	},
] as const;
