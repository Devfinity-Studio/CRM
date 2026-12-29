import {
	ArrowRight,
	CheckCircle2,
	CreditCard,
	FileSignature,
	Globe,
	Kanban,
	Receipt,
	Sparkles,
	Zap,
} from "lucide-react";
import Link from "next/link";
import { LivePricingSection } from "~/components/marketing/live-pricing-section";
import { MarketingShell } from "~/components/marketing/marketing-shell";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { getRemoteBannerConfig } from "~/config";
import { getActivePublicPlans } from "~/server/billing/public-plans";

export const revalidate = 60;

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

const FAQS = [
	{
		q: "How does multi-tenant data isolation work?",
		a: "Every query is scoped strictly to your authenticated organizationId in PostgreSQL via our Data Access Layer, ensuring zero cross-tenant leakage.",
	},
	{
		q: "Do I need a separate GST or accounting tool?",
		a: "No. DevCRM generates GST Offline Tool JSON, multi-section GSTR-1 CSVs (Tables 4, 5, 6A, 7, 9B, 12), and Tally-ready Sales Registers directly from your invoices.",
	},
	{
		q: "Are online payment keys stored securely?",
		a: "Yes. Tenant Razorpay and Stripe secrets are encrypted at rest with AES-256-GCM and never exposed back to client browsers.",
	},
	{
		q: "Can we export all our CRM data anytime?",
		a: "Workspace Owners can download a full JSON or CSV archive of Companies, Contacts, Deals, Products, and Invoices in one click from Organization Settings.",
	},
];

export default async function HomePage() {
	const [plans, banner] = await Promise.all([
		getActivePublicPlans(),
		getRemoteBannerConfig().catch(() => null),
	]);

	return (
		<MarketingShell>
			{banner?.isEnabled && banner.message && (
				<div className="border-primary/20 bg-primary/10 text-foreground border-b px-4 py-2 text-center text-xs font-medium">
					<span>{banner.message}</span>
					{banner.link?.href && banner.link?.label && (
						<Link
							className="text-primary ml-2 font-semibold underline underline-offset-4"
							href={banner.link.href}
						>
							{banner.link.label}
						</Link>
					)}
				</div>
			)}

			{/* Hero Section (Devfinity Studio Parity) */}
			<section className="bg-radial-dots border-border/60 relative overflow-hidden border-b">
				<div className="from-primary/10 via-background to-background pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))]" />
				<div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-2 lg:px-8">
					<div className="space-y-6">
						<div className="inline-flex items-center space-x-2 rounded-full border border-blue-200/60 bg-blue-50/80 px-4 py-1.5 font-mono text-xs font-semibold tracking-wider text-blue-600 uppercase shadow-xs dark:border-blue-500/30 dark:bg-blue-950/60 dark:text-blue-300">
							<Sparkles className="h-3.5 w-3.5" />
							<span>[ MULTI-TENANT B2B CRM &amp; REVENUE ENGINE ]</span>
						</div>

						<h1 className="text-4xl font-black tracking-tighter text-zinc-900 sm:text-5xl lg:text-6xl dark:text-white">
							Close deals, sign quotes, and{" "}
							<span className="text-gradient-future inline-block">
								get paid faster
							</span>
							.
						</h1>

						<p className="max-w-xl text-base leading-relaxed text-zinc-600 sm:text-lg dark:text-zinc-300">
							DevCRM unifies your sales pipeline, e-sign proposals,
							multi-currency GST/VAT invoicing, online Razorpay/Stripe
							checkouts, and GSTR-1 exports in one isolated workspace.
						</p>

						<div className="flex flex-wrap items-center gap-3">
							<Link href="/register">
								<Button className="glow-btn-primary hover-shimmer-sweep min-h-[48px] gap-2 rounded-full bg-gradient-to-r from-[#0A84FF] to-indigo-600 px-7 text-sm font-semibold text-white hover:from-blue-600 hover:to-indigo-700">
									Start Free Workspace
									<ArrowRight className="h-4 w-4" />
								</Button>
							</Link>
							<Link href="/pricing">
								<Button
									className="min-h-[48px] rounded-full border-zinc-200 bg-white/80 px-7 font-mono text-sm font-medium text-zinc-700 shadow-sm hover:bg-zinc-900 hover:text-white dark:border-zinc-700 dark:bg-zinc-900/80 dark:text-zinc-200 dark:hover:bg-white dark:hover:text-zinc-900"
									variant="outline"
								>
									View Live Pricing
								</Button>
							</Link>
						</div>

						<div className="border-border/60 grid grid-cols-3 gap-4 border-t pt-6 text-xs">
							<div>
								<p className="text-foreground font-mono text-lg font-bold">
									99.95%
								</p>
								<p className="text-muted-foreground">Outbox Delivery SLA</p>
							</div>
							<div>
								<p className="text-foreground font-mono text-lg font-bold">
									AES-256
								</p>
								<p className="text-muted-foreground">Encrypted Gateways</p>
							</div>
							<div>
								<p className="text-foreground font-mono text-lg font-bold">
									GSTR-1
								</p>
								<p className="text-muted-foreground">1-Click JSON &amp; CSV</p>
							</div>
						</div>
					</div>

					{/* Visual Product Preview */}
					<div className="glass-panel rounded-3xl p-6 shadow-2xl">
						<div className="border-border/60 mb-4 flex items-center justify-between border-b pb-3">
							<div className="flex items-center gap-2">
								<span className="h-3 w-3 rounded-full bg-rose-500/80" />
								<span className="h-3 w-3 rounded-full bg-amber-500/80" />
								<span className="h-3 w-3 rounded-full bg-emerald-500/80" />
							</div>
							<span className="text-muted-foreground font-mono text-[11px]">
								crm.devfinity.net/dashboard
							</span>
						</div>

						<div className="grid gap-3 sm:grid-cols-2">
							<div className="border-border/60 bg-background/70 rounded-2xl border p-4">
								<p className="text-muted-foreground text-xs">Pipeline Value</p>
								<p className="mt-1 text-2xl font-bold">$148,500</p>
								<p className="mt-1 text-xs font-medium text-emerald-500">
									+24% vs last quarter
								</p>
							</div>
							<div className="border-border/60 bg-background/70 rounded-2xl border p-4">
								<p className="text-muted-foreground text-xs">
									Collected (Base INR)
								</p>
								<p className="mt-1 text-2xl font-bold">₹12,45,000</p>
								<p className="text-primary mt-1 text-xs font-medium">
									Locked FX · Zero Drift
								</p>
							</div>
						</div>

						<div className="border-border/60 bg-background/70 mt-4 space-y-2.5 rounded-2xl border p-4 text-xs">
							<div className="flex items-center justify-between">
								<span className="font-semibold">INV-2026-042 · Acme Corp</span>
								<Badge className="bg-emerald-600 text-white">PAID</Badge>
							</div>
							<div className="text-muted-foreground flex items-center justify-between">
								<span>Quote #QT-109 digitally signed</span>
								<CheckCircle2 className="h-4 w-4 text-emerald-500" />
							</div>
							<div className="text-muted-foreground flex items-center justify-between">
								<span>Razorpay Webhook reconciled idempotently</span>
								<CheckCircle2 className="h-4 w-4 text-emerald-500" />
							</div>
						</div>
					</div>
				</div>
			</section>

			{/* Feature Showcase */}
			<section
				className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8"
				id="features"
			>
				<div className="mx-auto max-w-2xl text-center">
					<Badge className="mb-3" variant="outline">
						Complete Revenue Stack
					</Badge>
					<h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
						Every workflow from first lead to tax filing
					</h2>
					<p className="text-muted-foreground mt-3 text-sm sm:text-base">
						Built as modular, feature-flagged capabilities that scale from lean
						startups to multi-currency B2B enterprises.
					</p>
				</div>

				<div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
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
								<h3 className="group-hover:text-primary text-lg font-bold">
									{feat.title}
								</h3>
								<p className="text-muted-foreground mt-2 text-xs leading-relaxed sm:text-sm">
									{feat.description}
								</p>
							</Link>
						);
					})}
				</div>
			</section>

			{/* Live DB-Backed Pricing */}
			<div className="border-border/60 bg-muted/20 border-y">
				<LivePricingSection plans={plans} />
			</div>

			{/* FAQ Accordion */}
			<section className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
				<h2 className="mb-8 text-center text-2xl font-bold tracking-tight sm:text-3xl">
					Frequently Asked Questions
				</h2>
				<div className="space-y-3">
					{FAQS.map((item) => (
						<details className="glass-card group rounded-2xl p-5" key={item.q}>
							<summary className="cursor-pointer list-none text-sm font-semibold sm:text-base">
								{item.q}
							</summary>
							<p className="text-muted-foreground mt-2 text-xs leading-relaxed sm:text-sm">
								{item.a}
							</p>
						</details>
					))}
				</div>
			</section>
		</MarketingShell>
	);
}
