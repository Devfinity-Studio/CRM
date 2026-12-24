import type { Metadata } from "next";
import { MarketingShell } from "~/components/marketing/marketing-shell";
import { SITE_CONFIG } from "~/config/site";

export const metadata: Metadata = {
	title: `Privacy Policy — ${SITE_CONFIG.name}`,
	description: `Privacy Policy for ${SITE_CONFIG.name} (${SITE_CONFIG.domain}).`,
};

export default function PrivacyPolicyPage() {
	return (
		<MarketingShell>
			<article className="mx-auto max-w-3xl space-y-6 px-4 py-14 sm:px-6 lg:px-8">
				<header className="border-border/60 space-y-2 border-b pb-6">
					<p className="text-primary font-mono text-xs uppercase">
						Legal &amp; Compliance
					</p>
					<h1 className="text-3xl font-bold tracking-tight">Privacy Policy</h1>
					<p className="text-muted-foreground text-xs">
						Effective Date: December 24, 2026 · {SITE_CONFIG.name} (
						{SITE_CONFIG.domain})
					</p>
				</header>

				<section className="text-muted-foreground space-y-3 text-sm leading-relaxed">
					<h2 className="text-foreground text-base font-semibold">
						1. Information We Collect
					</h2>
					<p>
						{SITE_CONFIG.name} collects account registration details (name,
						business email, organization profile), CRM records you upload
						(companies, contacts, deals, quotes, invoices), and billing metadata
						necessary to operate your isolated multi-tenant workspace.
					</p>

					<h2 className="text-foreground text-base font-semibold">
						2. Tenant Isolation &amp; Credential Security
					</h2>
					<p>
						All workspace data is strictly isolated by organization identifier.
						Third-party payment gateway secrets (Razorpay, Stripe) are encrypted
						at rest using AES-256-GCM and are never exposed in plaintext after
						saving.
					</p>

					<h2 className="text-foreground text-base font-semibold">
						3. Data Portability &amp; Retention
					</h2>
					<p>
						Workspace Owners may export all organization records in JSON or CSV
						format at any time from Organization Settings. Upon workspace
						deletion, tenant records are purged from active systems in
						accordance with applicable tax and accounting retention laws.
					</p>

					<h2 className="text-foreground text-base font-semibold">
						4. Contact
					</h2>
					<p>
						For privacy inquiries or data deletion requests, contact{" "}
						<a
							className="text-primary font-medium underline"
							href={`mailto:${SITE_CONFIG.supportEmail}`}
						>
							{SITE_CONFIG.supportEmail}
						</a>
						.
					</p>
				</section>
			</article>
		</MarketingShell>
	);
}
