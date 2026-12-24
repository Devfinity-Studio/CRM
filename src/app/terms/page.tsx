import type { Metadata } from "next";
import { MarketingShell } from "~/components/marketing/marketing-shell";
import { SITE_CONFIG } from "~/config/site";

export const metadata: Metadata = {
	title: `Terms of Service — ${SITE_CONFIG.name}`,
	description: `Terms of Service for ${SITE_CONFIG.name} (${SITE_CONFIG.domain}).`,
};

export default function TermsOfServicePage() {
	return (
		<MarketingShell>
			<article className="mx-auto max-w-3xl space-y-6 px-4 py-14 sm:px-6 lg:px-8">
				<header className="border-border/60 space-y-2 border-b pb-6">
					<p className="text-primary font-mono text-xs uppercase">
						Legal &amp; Compliance
					</p>
					<h1 className="text-3xl font-bold tracking-tight">
						Terms of Service
					</h1>
					<p className="text-muted-foreground text-xs">
						Effective Date: December 24, 2026 · {SITE_CONFIG.name} (
						{SITE_CONFIG.domain})
					</p>
				</header>

				<section className="text-muted-foreground space-y-3 text-sm leading-relaxed">
					<h2 className="text-foreground text-base font-semibold">
						1. Acceptance of Terms
					</h2>
					<p>
						By accessing or using {SITE_CONFIG.name} ({SITE_CONFIG.domain}), you
						agree to these Terms of Service on behalf of yourself and your
						organization.
					</p>

					<h2 className="text-foreground text-base font-semibold">
						2. Workspace Accounts &amp; Acceptable Use
					</h2>
					<p>
						You are responsible for maintaining the confidentiality of your
						credentials, API keys, and connected payment gateway keys. Automated
						abuse, unauthorized scraping, or unlawful invoicing is prohibited.
					</p>

					<h2 className="text-foreground text-base font-semibold">
						3. Subscriptions &amp; Billing
					</h2>
					<p>
						Paid plans are billed monthly or annually in advance via Dodo
						Payments or Razorpay. Quotas and feature entitlements apply per
						active subscription tier.
					</p>

					<h2 className="text-foreground text-base font-semibold">
						4. Limitation of Liability &amp; Contact
					</h2>
					<p>
						{SITE_CONFIG.name} provides compliance exports (including GSTR-1 and
						Sales Registers) on an as-is basis; organizations remain responsible
						for verifying tax filings. Contact{" "}
						<a
							className="text-primary font-medium underline"
							href={`mailto:${SITE_CONFIG.supportEmail}`}
						>
							{SITE_CONFIG.supportEmail}
						</a>{" "}
						with any questions.
					</p>
				</section>
			</article>
		</MarketingShell>
	);
}
