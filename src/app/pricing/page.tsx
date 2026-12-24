import type { Metadata } from "next";
import { LivePricingSection } from "~/components/marketing/live-pricing-section";
import { MarketingShell } from "~/components/marketing/marketing-shell";
import { getActivePublicPlans } from "~/server/billing/public-plans";

export const revalidate = 60;

export const metadata: Metadata = {
	title: "Pricing — DevCRM",
	description:
		"Transparent multi-tenant CRM, invoicing, GSTR-1 compliance, and online payment plans.",
};

const PRICING_FAQS = [
	{
		q: "Can I start for free without a credit card?",
		a: "Yes. Every new workspace starts on the Starter tier with instant multi-tenant isolation, quote e-signatures, and invoicing.",
	},
	{
		q: "How do online invoice payments work?",
		a: "Connect your own Razorpay or Stripe credentials in Settings -> Payment Gateways. Customers pay directly on your public invoice link with zero platform markup.",
	},
	{
		q: "Can I switch between Monthly and Annual billing?",
		a: "Yes. You can upgrade, downgrade, or switch billing cycles anytime from Settings -> Subscription & Plans.",
	},
];

export default async function PricingPage() {
	const plans = await getActivePublicPlans();

	return (
		<MarketingShell>
			<div className="mx-auto max-w-4xl px-4 pt-12 text-center sm:px-6 lg:px-8">
				<h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">
					Plans &amp; Live Pricing
				</h1>
			</div>
			<div>
				<LivePricingSection plans={plans} />
			</div>

			<section className="mx-auto max-w-4xl px-4 pb-20 sm:px-6 lg:px-8">
				<h2 className="mb-6 text-center text-2xl font-bold tracking-tight">
					Pricing FAQs
				</h2>
				<div className="space-y-4">
					{PRICING_FAQS.map((item) => (
						<div
							className="border-border/70 bg-card/70 rounded-2xl border p-5"
							key={item.q}
						>
							<h3 className="text-sm font-semibold sm:text-base">{item.q}</h3>
							<p className="text-muted-foreground mt-1.5 text-xs sm:text-sm">
								{item.a}
							</p>
						</div>
					))}
				</div>
			</section>
		</MarketingShell>
	);
}
