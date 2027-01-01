"use client";

import {
	ArrowRight,
	Check,
	Clock,
	Loader2,
	Lock,
	Sparkles,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { DashboardLayout } from "~/components/layout/dashboard-layout";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import { formatPlanPrice, resolveDefaultCurrency } from "~/lib/geo-currency";
import { api } from "~/trpc/react";

function UpgradeWorkspace() {
	const searchParams = useSearchParams();
	const lockedFeature = searchParams.get("feature");

	const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">(
		"yearly",
	);
	const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
	const [selectedProvider, setSelectedProvider] = useState<
		"DODO" | "RAZORPAY" | null
	>(null);

	const utils = api.useUtils();
	const { data: layoutData } = api.dashboard.getLayoutData.useQuery();
	const {
		data: subData,
		isLoading: subLoading,
		refetch,
	} = api.billing.getPlatformSubscription.useQuery();
	const { data: plans, isLoading: plansLoading } =
		api.billing.getAvailablePlans.useQuery();
	const { data: gatewayConfig } =
		api.billing.getAvailablePlatformGateways.useQuery();

	const effectiveProvider: "DODO" | "RAZORPAY" =
		selectedProvider ?? gatewayConfig?.defaultGateway ?? "DODO";

	const verifyRazorpay = api.billing.verifyRazorpayPlatformPayment.useMutation({
		onSuccess: (res) => {
			toast.success(`Upgraded to ${res.planName} via Razorpay`);
			void utils.billing.getPlatformSubscription.invalidate();
			void utils.dashboard.getLayoutData.invalidate();
			void refetch();
		},
		onError: (err) => {
			toast.error(err.message || "Razorpay payment verification failed");
		},
	});

	const openRazorpayModal = async (
		order: {
			orderId: string;
			amount: number;
			currency: string;
			keyId: string;
			planName: string;
			customerEmail: string;
			customerName: string;
		},
		planId: string,
	) => {
		const loaded = await new Promise<boolean>((resolve) => {
			if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
				resolve(true);
				return;
			}
			const s = document.createElement("script");
			s.src = "https://checkout.razorpay.com/v1/checkout.js";
			s.onload = () => resolve(true);
			s.onerror = () => resolve(false);
			document.body.appendChild(s);
		});
		if (!loaded) {
			toast.error("Failed to load Razorpay Checkout script.");
			return;
		}
		const RazorpayCtor = (
			window as unknown as {
				Razorpay: new (
					opts: Record<string, unknown>,
				) => {
					open: () => void;
				};
			}
		).Razorpay;
		const rzp = new RazorpayCtor({
			key: order.keyId,
			amount: order.amount,
			currency: order.currency,
			name: "DevCRM by Devfinity",
			description: `${order.planName} (${billingCycle})`,
			order_id: order.orderId,
			prefill: {
				name: order.customerName,
				email: order.customerEmail,
			},
			handler: (res: {
				razorpay_order_id: string;
				razorpay_payment_id: string;
				razorpay_signature: string;
			}) => {
				verifyRazorpay.mutate({
					planId,
					billingCycle,
					razorpayOrderId: res.razorpay_order_id,
					razorpayPaymentId: res.razorpay_payment_id,
					razorpaySignature: res.razorpay_signature,
				});
			},
			theme: { color: "#0A84FF" },
		});
		rzp.open();
	};

	const checkoutMutation =
		api.billing.createPlatformCheckoutSession.useMutation({
			onSuccess: (data, vars) => {
				if (data.provider === "RAZORPAY" && data.razorpayOrder) {
					void openRazorpayModal(data.razorpayOrder, vars.planId);
					return;
				}
				if (data.checkoutUrl) {
					window.location.href = data.checkoutUrl;
				}
			},
			onError: (err) => {
				toast.error(err.message || "Checkout initialization failed");
			},
		});

	const handleUpgrade = (planId: string) => {
		setSelectedPlanId(planId);
		checkoutMutation.mutate({
			planId,
			billingCycle,
			provider: effectiveProvider,
			returnUrl: `${window.location.origin}/settings/billing?plan_id=${encodeURIComponent(planId)}`,
		});
	};

	const trialInfo = layoutData?.trialInfo;
	const currentPlanId = subData?.plan?.id;

	return (
		<div className="mx-auto flex max-w-6xl flex-col gap-6 pb-12">
			{/* Hero Upgrade Banner */}
			<section className="border-primary/25 bg-card/85 relative overflow-hidden rounded-3xl border p-6 shadow-sm backdrop-blur-md sm:p-8">
				<div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
					<div className="space-y-2">
						<div className="flex flex-wrap items-center gap-2">
							<Badge className="gap-1 rounded-full" variant="secondary">
								<Sparkles className="text-primary h-3 w-3" />
								Upgrade Workspace
							</Badge>
							{trialInfo?.isTrialing && (
								<Badge className="gap-1 rounded-full" variant="warning">
									<Clock className="h-3 w-3" />
									3-Day Trial · {trialInfo.daysLeft} day(s) remaining
								</Badge>
							)}
						</div>
						<h1 className="text-foreground text-2xl font-extrabold tracking-tight sm:text-3xl">
							Unlock Full Automation, Higher Quotas &amp; Pro Tools
						</h1>
						<p className="text-muted-foreground max-w-2xl text-sm">
							You are currently on{" "}
							<strong className="text-foreground">
								{layoutData?.entitlements?.planName ??
									subData?.plan?.name ??
									"Free Starter Tier"}
							</strong>
							. Upgrade instantly via Dodo Payments or Razorpay.
						</p>
					</div>

					{/* Billing Cycle Toggle */}
					<div className="border-border bg-muted/50 inline-flex shrink-0 items-center rounded-xl border p-1">
						<button
							className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
								billingCycle === "monthly"
									? "bg-background text-foreground shadow-xs"
									: "text-muted-foreground"
							}`}
							onClick={() => setBillingCycle("monthly")}
							type="button"
						>
							Monthly
						</button>
						<button
							className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
								billingCycle === "yearly"
									? "bg-background text-foreground shadow-xs"
									: "text-muted-foreground"
							}`}
							onClick={() => setBillingCycle("yearly")}
							type="button"
						>
							Yearly (Save 20%)
						</button>
					</div>
				</div>

				{lockedFeature && (
					<div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-700 dark:text-amber-300">
						<Lock className="h-4 w-4 shrink-0" />
						<span>
							Feature <strong className="font-mono">{lockedFeature}</strong> is
							locked on your current tier. Choose a Pro or Enterprise plan below
							to unlock it immediately.
						</span>
					</div>
				)}
			</section>

			{/* Payment Gateway Selector */}
			{gatewayConfig && gatewayConfig.gateways.length > 0 && (
				<div className="border-border/70 bg-card/70 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4">
					<div>
						<p className="text-foreground text-sm font-semibold">
							Select Checkout Gateway
						</p>
						<p className="text-muted-foreground text-xs">
							Dodo Payments for global cards, or Razorpay for INR / UPI /
							NetBanking.
						</p>
					</div>
					<div className="flex flex-wrap gap-2">
						{gatewayConfig.gateways.map((gw) => (
							<Button
								disabled={!gatewayConfig.allowGatewaySwitching}
								key={gw.id}
								onClick={() => setSelectedProvider(gw.id)}
								size="sm"
								variant={effectiveProvider === gw.id ? "default" : "outline"}
							>
								{gw.name}
								<Badge className="ml-2 text-[10px]" variant="secondary">
									{gw.badge}
								</Badge>
							</Button>
						))}
					</div>
				</div>
			)}

			{/* Plans Grid */}
			{subLoading || plansLoading ? (
				<div className="flex h-64 items-center justify-center">
					<Loader2 className="text-primary h-8 w-8 animate-spin" />
				</div>
			) : (
				<div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
					{(plans ?? []).map((plan) => {
						const planAny = plan as Record<string, any>;
						const isCurrent = currentPlanId === plan.id;
						const price =
							billingCycle === "yearly" ? plan.priceYearly : plan.priceMonthly;
						const displayCurrency = resolveDefaultCurrency({
							currency:
								(planAny.currency as string | undefined) ||
								layoutData?.activeOrganization?.currency ||
								gatewayConfig?.defaultCurrency,
							locale:
								typeof navigator !== "undefined" ? navigator.language : null,
						});
						const formattedPrice = formatPlanPrice(price, displayCurrency);
						const isFreePlan = price <= 0;
						const isPending =
							checkoutMutation.isPending && selectedPlanId === plan.id;

						return (
							<Card
								className={`flex flex-col justify-between rounded-3xl border ${
									planAny.isPopular
										? "border-primary/50 ring-primary/30 shadow-md ring-1"
										: "border-border/70"
								}`}
								key={plan.id}
							>
								<CardHeader>
									<div className="flex items-center justify-between">
										<CardTitle className="text-xl font-bold">
											{plan.name}
										</CardTitle>
										{planAny.isPopular && <Badge>Most Popular</Badge>}
									</div>
									<CardDescription className="text-xs">
										{plan.description}
									</CardDescription>
									<div className="mt-4 flex items-baseline gap-1">
										<span className="text-3xl font-extrabold">
											{formattedPrice}
										</span>
										<span className="text-muted-foreground text-xs">
											/{billingCycle === "yearly" ? "year" : "mo"}
										</span>
									</div>
								</CardHeader>

								<CardContent className="space-y-2 text-xs">
									<div className="flex items-center gap-2">
										<Check className="text-primary h-4 w-4" />
										<span>
											Up to <strong>{plan.maxContacts.toLocaleString()}</strong>{" "}
											contacts
										</span>
									</div>
									<div className="flex items-center gap-2">
										<Check className="text-primary h-4 w-4" />
										<span>
											<strong>{plan.maxUsers}</strong> team seats
										</span>
									</div>
									<div className="flex items-center gap-2">
										<Check className="text-primary h-4 w-4" />
										<span>
											Up to{" "}
											<strong>
												{(planAny.maxInvoices ?? 100).toLocaleString()}
											</strong>{" "}
											invoices / mo
										</span>
									</div>
									<div className="flex items-center gap-2">
										<Check className="text-primary h-4 w-4" />
										<span>
											<strong>
												{(
													planAny.maxAutomationsMonthly ?? 500
												).toLocaleString()}
											</strong>{" "}
											automations / mo
										</span>
									</div>
								</CardContent>

								<CardFooter>
									<Button
										className="w-full gap-2 rounded-xl"
										disabled={isCurrent || isFreePlan || isPending}
										onClick={() => handleUpgrade(plan.id)}
									>
										{isPending ? (
											<Loader2 className="h-4 w-4 animate-spin" />
										) : isCurrent ? (
											"Current Plan"
										) : isFreePlan ? (
											"Free Starter Tier"
										) : (
											<>
												Upgrade via{" "}
												{effectiveProvider === "RAZORPAY"
													? "Razorpay"
													: "Dodo Payments"}
												<ArrowRight className="h-4 w-4" />
											</>
										)}
									</Button>
								</CardFooter>
							</Card>
						);
					})}
				</div>
			)}
		</div>
	);
}

export default function UpgradePage() {
	return (
		<DashboardLayout>
			<Suspense
				fallback={
					<div className="flex h-64 items-center justify-center">
						<Loader2 className="text-primary h-8 w-8 animate-spin" />
					</div>
				}
			>
				<UpgradeWorkspace />
			</Suspense>
		</DashboardLayout>
	);
}
