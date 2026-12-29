import {
	ArrowRight,
	CreditCard,
	FileSignature,
	Globe,
	Kanban,
	Receipt,
	Sparkles,
	Zap,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { MarketingShell } from "~/components/marketing/marketing-shell";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";

export const metadata: Metadata = {
	title: "Features — DevCRM",
	description:
		"Explore DevCRM's modular B2B revenue capabilities: Sales Pipeline, Quote E-Signatures, Multi-Currency GST/VAT Invoicing, Online Payments, Automations, and Custom Domains.",
};

const FEATURES = [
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
];

export default function FeaturesPage() {
	return (
		<MarketingShell>
			<section className="bg-radial-dots border-border/60 border-b py-16 sm:py-24">
				<div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
					<div className="mb-4 inline-flex items-center space-x-2 rounded-full border border-blue-200/60 bg-blue-50/80 px-4 py-1.5 font-mono text-xs font-semibold tracking-wider text-blue-600 uppercase shadow-xs dark:border-blue-500/30 dark:bg-blue-950/60 dark:text-blue-300">
						<Sparkles className="h-3.5 w-3.5" />
						<span>[ COMPLETE REVENUE STACK ]</span>
					</div>
					<h1 className="text-4xl font-black tracking-tighter text-zinc-900 sm:text-5xl lg:text-6xl dark:text-white">
						Every workflow from{" "}
						<span className="text-gradient-future inline-block">
							first lead to tax filing
						</span>
					</h1>
					<p className="mx-auto mt-4 max-w-2xl text-base text-zinc-600 sm:text-lg dark:text-zinc-300">
						Built as modular, feature-flagged capabilities that scale from lean
						startups to multi-currency B2B enterprises.
					</p>
				</div>
			</section>

			<section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
				<div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
					{FEATURES.map((feat) => {
						const Icon = feat.icon;
						return (
							<Link
								className="glass-card group rounded-3xl p-6"
								href={feat.href}
								key={feat.title}
							>
								<div className="border-primary/20 bg-primary/10 text-primary mb-4 inline-flex rounded-2xl border p-3">
									<Icon className="h-5 w-5" />
								</div>
								<div className="mb-2 flex items-center justify-between">
									<h2 className="group-hover:text-primary text-lg font-bold">
										{feat.title}
									</h2>
									<Badge className="font-mono text-[10px]" variant="outline">
										Explore
									</Badge>
								</div>
								<p className="text-muted-foreground text-xs leading-relaxed sm:text-sm">
									{feat.description}
								</p>
							</Link>
						);
					})}
				</div>

				<div className="glass-panel mt-16 rounded-3xl p-8 text-center sm:p-12">
					<h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
						Ready to launch your isolated workspace?
					</h2>
					<p className="text-muted-foreground mx-auto mt-2 max-w-xl text-sm">
						Start free in seconds with sample pipeline data, quote e-signatures,
						and multi-currency invoicing.
					</p>
					<div className="mt-6 flex flex-wrap justify-center gap-3">
						<Link href="/register">
							<Button className="glow-btn-primary hover-shimmer-sweep min-h-[44px] gap-2 rounded-full bg-gradient-to-r from-[#0A84FF] to-indigo-600 px-7 font-semibold text-white">
								Start Free Workspace
								<ArrowRight className="h-4 w-4" />
							</Button>
						</Link>
						<Link href="/pricing">
							<Button
								className="min-h-[44px] rounded-full px-7"
								variant="outline"
							>
								Compare Plans
							</Button>
						</Link>
					</div>
				</div>
			</section>
		</MarketingShell>
	);
}
