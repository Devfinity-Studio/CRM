"use client";

import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { formatPlanPrice, resolveDefaultCurrency } from "~/lib/geo-currency";
import type { PublicPlanItem } from "~/server/billing/public-plans";

export function LivePricingSection({
	plans,
	currency,
}: {
	plans: PublicPlanItem[];
	currency?: string;
}) {
	const [annual, setAnnual] = useState(false);

	const resolvedCurrency = resolveDefaultCurrency({
		currency,
		locale: typeof navigator !== "undefined" ? navigator.language : null,
	});

	const formatPrice = (units: number) =>
		formatPlanPrice(units, resolvedCurrency);

	return (
		<section
			className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8"
			id="pricing"
		>
			<div className="mx-auto max-w-2xl text-center">
				<Badge className="mb-3" variant="outline">
					Transparent Live Pricing
				</Badge>
				<h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
					Scale revenue without per-feature surprises
				</h2>
				<p className="text-muted-foreground mt-3 text-sm sm:text-base">
					Start free in seconds. Upgrade when your pipeline, automations, or
					multi-currency billing volume grows.
				</p>

				<div className="border-border bg-muted/50 mt-6 inline-flex items-center gap-1 rounded-full border p-1">
					<button
						className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
							!annual
								? "bg-primary text-primary-foreground shadow-xs"
								: "text-muted-foreground hover:text-foreground"
						}`}
						onClick={() => setAnnual(false)}
						type="button"
					>
						Monthly
					</button>
					<button
						className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
							annual
								? "bg-primary text-primary-foreground shadow-xs"
								: "text-muted-foreground hover:text-foreground"
						}`}
						onClick={() => setAnnual(true)}
						type="button"
					>
						Annual (Save ~17%)
					</button>
				</div>
			</div>

			<div className="mt-12 grid gap-6 lg:grid-cols-3">
				{plans.map((plan, idx) => {
					const isPopular =
						plan.code.toUpperCase() === "PRO" ||
						(plans.length === 3 && idx === 1);
					const priceCents = annual ? plan.priceYearly : plan.priceMonthly;
					const cycle = annual ? "yearly" : "monthly";

					return (
						<div
							className={`relative flex flex-col justify-between rounded-3xl border p-7 transition-all ${
								isPopular
									? "border-primary/60 bg-card ring-primary/20 shadow-lg ring-1"
									: "border-border/70 bg-card/70 shadow-xs"
							}`}
							key={plan.id}
						>
							{isPopular && (
								<Badge className="bg-primary text-primary-foreground absolute -top-3 left-6">
									Most Popular
								</Badge>
							)}

							<div>
								<div className="flex items-center justify-between">
									<h3 className="text-xl font-bold">{plan.name}</h3>
									<span className="text-muted-foreground font-mono text-xs uppercase">
										{plan.code}
									</span>
								</div>
								<p className="text-muted-foreground mt-2 min-h-[40px] text-xs sm:text-sm">
									{plan.description}
								</p>

								<div className="mt-6 flex items-baseline gap-1.5">
									<span className="text-4xl font-extrabold tracking-tight">
										{formatPrice(priceCents)}
									</span>
									{priceCents > 0 && (
										<span className="text-muted-foreground text-xs">
											/ {annual ? "year" : "month"}
										</span>
									)}
								</div>

								<ul className="mt-6 space-y-2.5 text-sm">
									<li className="flex items-center gap-2">
										<Check className="h-4 w-4 text-emerald-500" />
										<span>
											{plan.maxUsers < 0
												? "Unlimited team seats"
												: `Up to ${plan.maxUsers} team seats`}
										</span>
									</li>
									<li className="flex items-center gap-2">
										<Check className="h-4 w-4 text-emerald-500" />
										<span>
											{plan.maxContacts < 0
												? "Unlimited CRM contacts"
												: `Up to ${plan.maxContacts.toLocaleString()} contacts`}
										</span>
									</li>
									<li className="flex items-center gap-2">
										<Check className="h-4 w-4 text-emerald-500" />
										<span>Multi-currency quotes &amp; GSTR-1 exports</span>
									</li>
									<li className="flex items-center gap-2">
										<Check className="h-4 w-4 text-emerald-500" />
										<span>Online Razorpay / Stripe invoice checkout</span>
									</li>
								</ul>
							</div>

							<Link
								className="mt-8 block"
								href={`/register?plan=${encodeURIComponent(plan.code)}&cycle=${cycle}`}
							>
								<Button
									className="w-full gap-2 rounded-xl"
									variant={isPopular ? "default" : "outline"}
								>
									{priceCents === 0
										? "Start Free Workspace"
										: `Choose ${plan.name}`}
									<ArrowRight className="h-4 w-4" />
								</Button>
							</Link>
						</div>
					);
				})}
			</div>
		</section>
	);
}
