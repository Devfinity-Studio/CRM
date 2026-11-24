import { notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import {
	ArrowRight,
	CheckCircle2,
	Layers,
	Shield,
	Sparkles,
	HelpCircle,
	Check,
	X,
} from "lucide-react";
import { Button } from "~/components/ui/button";
import { BRAND_CONFIG } from "~/config";
import { FEATURE_REGISTRY } from "~/lib/features/registry";
import {
	buildSolutionMetadata,
	getAllSolutionParams,
	getSolutionContent,
	getVerticalBySlug,
} from "~/lib/seo/solutions-data";
import { buildSolutionJsonLd } from "~/lib/seo/json-ld";
import { buildAttributedRegisterUrl } from "~/lib/seo/attribution";

export const revalidate = 3600;

interface PageProps {
	params: Promise<{
		feature: string;
		vertical: string;
	}>;
}

export async function generateStaticParams() {
	return getAllSolutionParams();
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
	const { feature, vertical } = await params;
	return buildSolutionMetadata(feature, vertical);
}

export default async function ProgrammaticSolutionPage({ params }: PageProps) {
	const { feature: featureKey, vertical: verticalSlug } = await params;

	const feature = FEATURE_REGISTRY[featureKey];
	const vertical = getVerticalBySlug(verticalSlug);

	if (!feature || !vertical || !feature.defaultEnabled) {
		notFound();
	}

	const content = getSolutionContent(featureKey, verticalSlug);
	if (!content) {
		notFound();
	}

	const jsonLd = buildSolutionJsonLd(feature, vertical, content);

	const registerUrl = buildAttributedRegisterUrl(featureKey, verticalSlug);

	return (
		<div className="bg-background text-foreground flex min-h-dvh flex-col">
			{/* Structured Data for Search & AI Overviews */}
			<script
				dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
				type="application/ld+json"
			/>
			{/* Top Navigation */}
			<header className="border-border/70 bg-card/85 sticky top-0 z-30 border-b backdrop-blur-md">
				<div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
					<Link
						className="flex items-center gap-2.5 text-lg font-bold tracking-tight"
						href="/"
					>
						<span>
							Dev<span className="text-primary">CRM</span>
						</span>
						<span className="bg-primary/10 text-primary border-primary/20 rounded-md border px-2 py-0.5 text-xs font-semibold">
							Solutions
						</span>
					</Link>

					<div className="flex items-center gap-3">
						<Button asChild className="rounded-xl" variant="ghost">
							<Link href="/login">Sign In</Link>
						</Button>
						<Button asChild className="rounded-xl font-semibold">
							<Link href={registerUrl}>
								<span>Get Started</span>
								<ArrowRight className="ml-1.5 h-4 w-4" />
							</Link>
						</Button>
					</div>
				</div>
			</header>

			{/* Semantic Content Structure */}
			<main className="flex-1">
				<article className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:py-24">
					{/* Hero Section */}
					<header className="space-y-6 text-center">
						<div className="border-primary/20 bg-primary/10 text-primary inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold">
							<Sparkles className="h-3.5 w-3.5" />
							<span>{content.heroBadge}</span>
						</div>

						<h1 className="text-foreground text-3xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
							{content.headline}
						</h1>

						{/* Direct AIO Definition Block */}
						<div className="border-border/70 bg-card/60 mx-auto max-w-3xl rounded-2xl border p-6 text-left shadow-xs backdrop-blur-md">
							<div className="text-muted-foreground mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
								<Layers className="text-primary h-4 w-4" />
								<span>Executive Overview</span>
							</div>
							<p className="text-foreground/90 text-sm leading-relaxed sm:text-base">
								{content.definitionBlock}
							</p>
						</div>

						<div className="flex flex-col items-center justify-center gap-3 pt-4 sm:flex-row">
							<Button asChild className="h-11 rounded-xl px-6 font-semibold shadow-md">
								<Link href={registerUrl}>
									{content.ctaText}
									<ArrowRight className="ml-2 h-4 w-4" />
								</Link>
							</Button>
						</div>
					</header>

					{/* Capabilities Grid */}
					<section aria-labelledby="capabilities-heading" className="pt-20">
						<h2
							className="text-foreground text-center text-2xl font-bold tracking-tight sm:text-3xl"
							id="capabilities-heading"
						>
							Core Capabilities for {vertical.name}
						</h2>
						<div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-3">
							{content.capabilities.map((cap) => (
								<div
									className="border-border/70 bg-card/85 space-y-3 rounded-3xl border p-6 shadow-xs backdrop-blur-md"
									key={cap.title}
								>
									<CheckCircle2 className="text-primary h-6 w-6" />
									<h3 className="text-foreground font-bold">{cap.title}</h3>
									<p className="text-muted-foreground text-xs leading-relaxed">
										{cap.description}
									</p>
									<div className="text-primary pt-2 text-xs font-semibold">
										&rarr; {cap.impact}
									</div>
								</div>
							))}
						</div>
					</section>

					{/* Comparison Matrix */}
					<section aria-labelledby="matrix-heading" className="pt-20">
						<h2
							className="text-foreground text-center text-2xl font-bold tracking-tight sm:text-3xl"
							id="matrix-heading"
						>
							DevCRM vs. Alternative Approaches
						</h2>
						<p className="text-muted-foreground mt-2 text-center text-xs sm:text-sm">
							Why {vertical.name.toLowerCase()} switch from fragmented spreadsheets.
						</p>

						<div className="border-border/70 bg-card/85 mt-8 overflow-x-auto rounded-3xl border shadow-xs">
							<table className="w-full text-left text-xs">
								<thead>
									<tr className="border-border/70 border-b bg-muted/40">
										<th className="p-4 font-semibold">Criterion</th>
										<th className="text-primary p-4 font-bold">DevCRM</th>
										<th className="text-muted-foreground p-4 font-medium">Spreadsheets</th>
										<th className="text-muted-foreground p-4 font-medium">Legacy CRMs</th>
									</tr>
								</thead>
								<tbody className="divide-border/50 divide-y">
									{content.comparisonMatrix.map((row) => (
										<tr key={row.criterion}>
											<td className="text-foreground p-4 font-medium">
												{row.criterion}
											</td>
											<td className="text-foreground p-4 font-semibold">
												<div className="flex items-center gap-1.5">
													<Check className="h-4 w-4 text-emerald-500" />
													<span>{row.devcrm}</span>
												</div>
											</td>
											<td className="text-muted-foreground p-4">
												<div className="flex items-center gap-1.5">
													<X className="h-4 w-4 text-rose-500" />
													<span>{row.spreadsheets}</span>
												</div>
											</td>
											<td className="text-muted-foreground p-4">
												<div className="flex items-center gap-1.5">
													<X className="h-4 w-4 text-rose-500" />
													<span>{row.legacyCrm}</span>
												</div>
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					</section>

					{/* Step-by-Step How-To */}
					<section aria-labelledby="howto-heading" className="pt-20">
						<h2
							className="text-foreground text-center text-2xl font-bold tracking-tight sm:text-3xl"
							id="howto-heading"
						>
							How to Get Started in Minutes
						</h2>
						<div className="mt-8 space-y-4">
							{content.howToSteps.map((step, idx) => (
								<div
									className="border-border/70 bg-card/85 flex items-start gap-4 rounded-2xl border p-5 shadow-xs"
									key={step.name}
								>
									<div className="bg-primary/10 text-primary flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-bold">
										{idx + 1}
									</div>
									<div>
										<h3 className="text-foreground font-bold">{step.name}</h3>
										<p className="text-muted-foreground mt-1 text-xs">
											{step.text}
										</p>
									</div>
								</div>
							))}
						</div>
					</section>

					{/* Frequently Asked Questions */}
					<section aria-labelledby="faq-heading" className="pt-20">
						<h2
							className="text-foreground text-center text-2xl font-bold tracking-tight sm:text-3xl"
							id="faq-heading"
						>
							Frequently Asked Questions
						</h2>
						<div className="mt-8 space-y-4">
							{content.faqItems.map((faq) => (
								<div
									className="border-border/70 bg-card/85 space-y-2 rounded-2xl border p-6 shadow-xs"
									key={faq.question}
								>
									<div className="flex items-center gap-2">
										<HelpCircle className="text-primary h-4 w-4" />
										<h3 className="text-foreground font-bold">{faq.question}</h3>
									</div>
									<p className="text-muted-foreground pl-6 text-xs leading-relaxed">
										{faq.answer}
									</p>
								</div>
							))}
						</div>
					</section>

					{/* Bottom Conversion CTA */}
					<section className="mt-20 rounded-3xl border border-primary/20 bg-primary/5 p-8 text-center sm:p-12">
						<h2 className="text-foreground text-2xl font-extrabold sm:text-3xl">
							Ready to transform your {vertical.name.toLowerCase()}?
						</h2>
						<p className="text-muted-foreground mx-auto mt-2 max-w-xl text-xs sm:text-sm">
							Join forward-thinking agencies managing pipelines, quotes, and customer accounts in DevCRM.
						</p>
						<div className="mt-6 flex justify-center">
							<Button asChild className="h-11 rounded-xl px-8 font-semibold shadow-md">
								<Link href={registerUrl}>
									{content.ctaText}
									<ArrowRight className="ml-2 h-4 w-4" />
								</Link>
							</Button>
						</div>
					</section>
				</article>
			</main>

			{/* Footer */}
			<footer className="border-border/70 bg-card/85 border-t py-8">
				<div className="text-muted-foreground mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs sm:flex-row sm:px-6">
					<p>{BRAND_CONFIG.getCopyrightText()}</p>
					<div className="flex items-center gap-4">
						<Link className="hover:text-foreground" href="/login">
							Login
						</Link>
						<Link className="hover:text-foreground" href={registerUrl}>
							Sign Up
						</Link>
						<Link className="hover:text-foreground" href="/dashboard">
							Dashboard
						</Link>
					</div>
				</div>
			</footer>
		</div>
	);
}
