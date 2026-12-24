import type { Metadata } from "next";
import { MarketingShell } from "~/components/marketing/marketing-shell";
import { SITE_CONFIG } from "~/config/site";

export const metadata: Metadata = {
	title: `Refund & Cancellation Policy — ${SITE_CONFIG.name}`,
	description: `Refund and Cancellation Policy for ${SITE_CONFIG.name} (${SITE_CONFIG.domain}).`,
};

export default function RefundPolicyPage() {
	return (
		<MarketingShell>
			<article className="mx-auto max-w-3xl space-y-6 px-4 py-14 sm:px-6 lg:px-8">
				<header className="border-border/60 space-y-2 border-b pb-6">
					<p className="text-primary font-mono text-xs uppercase">
						Legal &amp; Compliance
					</p>
					<h1 className="text-3xl font-bold tracking-tight">
						Refund &amp; Cancellation Policy
					</h1>
					<p className="text-muted-foreground text-xs">
						Effective Date: December 24, 2026 · {SITE_CONFIG.name} (
						{SITE_CONFIG.domain})
					</p>
				</header>

				<section className="text-muted-foreground space-y-3 text-sm leading-relaxed">
					<h2 className="text-foreground text-base font-semibold">
						1. Subscription Cancellation
					</h2>
					<p>
						You may cancel your {SITE_CONFIG.name} subscription at any time from
						Settings → Subscription &amp; Plans. Your workspace retains paid
						entitlements until the end of the current billing period.
					</p>

					<h2 className="text-foreground text-base font-semibold">
						2. Refund Eligibility
					</h2>
					<p>
						New annual or monthly subscriptions are eligible for a full refund
						within 7 calendar days of initial purchase if requested via{" "}
						<a
							className="text-primary font-medium underline"
							href={`mailto:${SITE_CONFIG.supportEmail}`}
						>
							{SITE_CONFIG.supportEmail}
						</a>
						. Duplicate charges or verified billing errors are refunded in full
						within 5–7 business days to the original payment method.
					</p>

					<h2 className="text-foreground text-base font-semibold">
						3. Tenant End-Customer Payments
					</h2>
					<p>
						Payments collected by tenant businesses from their own clients via
						connected Razorpay or Stripe gateways are governed by that
						merchant&apos;s own refund terms.
					</p>
				</section>
			</article>
		</MarketingShell>
	);
}
