"use client";

import React, { useState } from "react";
import { Check, Sparkles, X } from "lucide-react";
import { Button } from "~/components/ui/button";
import { PLAN_TIERS } from "~/config/plans";

export interface UpgradeModalProps {
	isOpen: boolean;
	onClose: () => void;
	onSelectPlan?: (planCode: string, currency: "USD" | "INR") => void;
	currentPlanCode?: string;
}

export function UpgradeModal({
	isOpen,
	onClose,
	onSelectPlan,
	currentPlanCode = "FREE",
}: UpgradeModalProps) {
	const [currency, setCurrency] = useState<"USD" | "INR">("USD");

	if (!isOpen) return null;

	const plans = [PLAN_TIERS.PRO!, PLAN_TIERS.ENTERPRISE!];

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
			<div className="border-border/80 bg-card w-full max-w-3xl rounded-3xl border p-6 shadow-2xl sm:p-8">
				<div className="flex items-center justify-between border-b pb-4">
					<div>
						<div className="flex items-center gap-2">
							<Sparkles className="text-primary h-5 w-5" />
							<h3 className="text-foreground text-xl font-bold">Upgrade Your Workspace</h3>
						</div>
						<p className="text-muted-foreground text-xs">
							Scale team seats, invoices, contacts, and custom domain branding.
						</p>
					</div>
					<div className="flex items-center gap-2">
						<div className="bg-muted flex rounded-xl p-1 text-xs font-medium">
							<button
								className={`rounded-lg px-2.5 py-1 ${currency === "USD" ? "bg-background shadow-xs font-semibold" : "text-muted-foreground"}`}
								onClick={() => setCurrency("USD")}
								type="button"
							>
								USD ($)
							</button>
							<button
								className={`rounded-lg px-2.5 py-1 ${currency === "INR" ? "bg-background shadow-xs font-semibold" : "text-muted-foreground"}`}
								onClick={() => setCurrency("INR")}
								type="button"
							>
								INR (₹)
							</button>
						</div>
						<Button className="h-8 w-8 rounded-full p-0" onClick={onClose} variant="ghost">
							<X className="h-4 w-4" />
						</Button>
					</div>
				</div>

				<div className="mt-6 grid gap-6 sm:grid-cols-2">
					{plans.map((tier) => {
						const price = currency === "USD" ? `$${tier.priceMonthlyUsd}` : `₹${tier.priceMonthlyInr}`;
						const isCurrent = currentPlanCode === tier.code;

						return (
							<div
								className="border-border/80 bg-background/50 flex flex-col justify-between rounded-2xl border p-6 shadow-xs"
								key={tier.code}
							>
								<div>
									<div className="flex items-center justify-between">
										<h4 className="text-foreground font-bold">{tier.name}</h4>
										{tier.code === "PRO" && (
											<span className="bg-primary/10 text-primary rounded-full px-2.5 py-0.5 text-[10px] font-bold">
												Popular
											</span>
										)}
									</div>
									<div className="mt-3 flex items-baseline gap-1">
										<span className="text-foreground text-3xl font-extrabold">{price}</span>
										<span className="text-muted-foreground text-xs">/month</span>
									</div>
									<p className="text-muted-foreground mt-2 text-xs leading-relaxed">
										{tier.description}
									</p>

									<ul className="mt-4 space-y-2 text-xs">
										{tier.features.map((f) => (
											<li className="text-muted-foreground flex items-center gap-2" key={f}>
												<Check className="text-primary h-3.5 w-3.5 shrink-0" />
												<span>{f}</span>
											</li>
										))}
									</ul>
								</div>

								<Button
									className="mt-6 w-full rounded-xl font-semibold"
									disabled={isCurrent}
									onClick={() => onSelectPlan?.(tier.code, currency)}
									variant={tier.code === "PRO" ? "default" : "outline"}
								>
									{isCurrent ? "Current Plan" : `Upgrade to ${tier.name}`}
								</Button>
							</div>
						);
					})}
				</div>
			</div>
		</div>
	);
}
