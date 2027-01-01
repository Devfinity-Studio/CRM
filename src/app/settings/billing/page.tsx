"use client";

import {
	ArrowRight,
	Check,
	CheckCircle2,
	CreditCard,
	ExternalLink,
	Loader2,
	ShieldCheck,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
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
import { Progress } from "~/components/ui/progress";
import { formatPlanPrice, resolveDefaultCurrency } from "~/lib/geo-currency";
import { api } from "~/trpc/react";

export default function SettingsBillingPage() {
	const router = useRouter();
	const searchParams = useSearchParams();
	const utils = api.useUtils();
	const isSuccessRedirect =
		searchParams.get("status") === "success" ||
		searchParams.get("status") === "succeeded" ||
		searchParams.get("status") === "active";
	const reconciledRef = useRef(false);

	const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">(
		"yearly",
	);
	const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
	const [selectedProvider, setSelectedProvider] = useState<
		"DODO" | "RAZORPAY" | null
	>(null);

	const {
		data: subData,
		isLoading: isLoadingSub,
		refetch: refetchSub,
	} = api.billing.getPlatformSubscription.useQuery();

	const { data: availablePlans, isLoading: isLoadingPlans } =
		api.billing.getAvailablePlans.useQuery();

	const { data: gatewayConfig } =
		api.billing.getAvailablePlatformGateways.useQuery();

	const effectiveProvider: "DODO" | "RAZORPAY" =
		selectedProvider ?? gatewayConfig?.defaultGateway ?? "DODO";

	const verifyRazorpayMutation =
		api.billing.verifyRazorpayPlatformPayment.useMutation({
			onSuccess: (res) => {
				toast.success(`Upgraded to ${res.planName} via Razorpay`);
				void utils.billing.getPlatformSubscription.invalidate();
				void utils.dashboard.getLayoutData.invalidate();
				void refetchSub();
			},
			onError: (err) => {
				toast.error(err.message || "Razorpay payment verification failed");
			},
		});

	const reconcileDodoMutation = api.billing.reconcileDodoReturn.useMutation({
		onSuccess: (res) => {
			if (res.reconciled && res.planName) {
				toast.success(`Plan upgraded to ${res.planName}`);
				void utils.billing.getPlatformSubscription.invalidate();
				void utils.dashboard.getLayoutData.invalidate();
				void refetchSub();
				router.replace("/settings/billing");
			}
		},
		onError: (err) => {
			toast.error(err.message || "Could not verify Dodo payment status");
		},
	});

	useEffect(() => {
		if (reconciledRef.current) return;
		const sessionId = searchParams.get("session_id") ?? undefined;
		const paymentId = searchParams.get("payment_id") ?? undefined;
		const subscriptionId = searchParams.get("subscription_id") ?? undefined;
		const planId = searchParams.get("plan_id") ?? undefined;
		const status = searchParams.get("status") ?? undefined;

		if (paymentId || subscriptionId || sessionId) {
			reconciledRef.current = true;
			reconcileDodoMutation.mutate({
				sessionId,
				paymentId,
				subscriptionId,
				planId,
				status,
			});
		}
	}, [searchParams, reconcileDodoMutation]);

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
		const loadScript = () =>
			new Promise<boolean>((resolve) => {
				if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
					resolve(true);
					return;
				}
				const script = document.createElement("script");
				script.src = "https://checkout.razorpay.com/v1/checkout.js";
				script.onload = () => resolve(true);
				script.onerror = () => resolve(false);
				document.body.appendChild(script);
			});

		const loaded = await loadScript();
		if (!loaded) {
			toast.error("Could not load Razorpay Checkout script.");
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
			handler: (response: {
				razorpay_order_id: string;
				razorpay_payment_id: string;
				razorpay_signature: string;
			}) => {
				verifyRazorpayMutation.mutate({
					planId,
					billingCycle,
					razorpayOrderId: response.razorpay_order_id,
					razorpayPaymentId: response.razorpay_payment_id,
					razorpaySignature: response.razorpay_signature,
				});
			},
			theme: { color: "#0A84FF" },
		});
		rzp.open();
	};

	const checkoutMutation =
		api.billing.createPlatformCheckoutSession.useMutation({
			onSuccess: (data, variables) => {
				if (data.provider === "RAZORPAY" && data.razorpayOrder) {
					void openRazorpayModal(data.razorpayOrder, variables.planId);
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

	const portalMutation = api.billing.createCustomerPortalSession.useMutation({
		onSuccess: (data) => {
			if (data.portalUrl) {
				window.location.href = data.portalUrl;
			}
		},
	});

	const handleUpgrade = (planId: string) => {
		setSelectedPlanId(planId);
		checkoutMutation.mutate({
			planId,
			billingCycle,
			provider: effectiveProvider,
			returnUrl: `${window.location.origin}/settings/billing`,
		});
	};

	const handleOpenPortal = () => {
		portalMutation.mutate({
			returnUrl: window.location.href,
		});
	};

	if (isLoadingSub || isLoadingPlans) {
		return (
			<div className="flex h-96 items-center justify-center">
				<div className="flex flex-col items-center gap-3">
					<Loader2 className="text-primary h-8 w-8 animate-spin" />
					<p className="text-muted-foreground text-sm">
						Loading billing & subscription details...
					</p>
				</div>
			</div>
		);
	}

	const org = subData?.organization;
	const currentPlan = subData?.plan;
	const subscription = subData?.subscription;
	const usage = subData?.usage;

	const calculatePercentage = (used: number, max: number) => {
		if (!max || max <= 0) return 0;
		return Math.min(100, Math.round((used / max) * 100));
	};

	return (
		<div className="space-y-8">
			{/* Success Alert Banner on Return from Checkout */}
			{isSuccessRedirect && (
				<div className="flex items-center gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-emerald-900 dark:text-emerald-200">
					<CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
					<div className="flex-1 text-sm">
						<span className="font-semibold">Checkout completed!</span> Your
						subscription transaction was submitted to the payment gateway.
						Entitlements and quotas are synchronized in real time.
					</div>
					<Button
						className="rounded-xl border-emerald-500/30 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
						onClick={() => refetchSub()}
						size="sm"
						variant="outline"
					>
						Refresh Status
					</Button>
				</div>
			)}

			{/* Current Subscription Hero */}
			<Card className="border-border/70 from-card to-card/60 rounded-3xl border bg-gradient-to-br shadow-xs">
				<CardHeader className="pb-4">
					<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
						<div>
							<div className="flex items-center gap-2">
								<Badge
									className="border-primary/30 bg-primary/10 text-primary rounded-lg font-semibold"
									variant="outline"
								>
									Current Plan
								</Badge>
								<Badge
									className={`rounded-lg ${
										subscription?.status === "ACTIVE"
											? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
											: "border-amber-500/30 bg-amber-500/10 text-amber-600"
									}`}
									variant="outline"
								>
									{subscription?.status || org?.status || "ACTIVE"}
								</Badge>
							</div>
							<CardTitle className="text-foreground mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
								{currentPlan?.name || org?.plan || "Free Tier"}
							</CardTitle>
							<CardDescription className="text-muted-foreground mt-1 text-xs sm:text-sm">
								{subscription?.currentPeriodEnd
									? `Renews on ${new Date(
											subscription.currentPeriodEnd,
										).toLocaleDateString("en-US", {
											month: "short",
											day: "numeric",
											year: "numeric",
										})} via Dodo Payments`
									: "Standard usage tier with baseline capacity limits."}
							</CardDescription>
						</div>

						<div className="flex items-center gap-2">
							<Button
								className="border-border/80 text-foreground hover:bg-muted rounded-2xl text-xs font-medium sm:text-sm"
								disabled={portalMutation.isPending}
								onClick={handleOpenPortal}
								variant="outline"
							>
								{portalMutation.isPending ? (
									<Loader2 className="mr-2 h-4 w-4 animate-spin" />
								) : (
									<CreditCard className="text-primary mr-2 h-4 w-4" />
								)}
								Manage in Customer Portal
								<ExternalLink className="ml-1.5 h-3.5 w-3.5 opacity-60" />
							</Button>
						</div>
					</div>
				</CardHeader>

				<CardContent className="pt-2">
					<div className="border-border/50 border-t pt-4">
						<h4 className="text-muted-foreground mb-4 text-xs font-semibold tracking-wider uppercase">
							Resource & Quota Usage
						</h4>
						<div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
							{/* Contacts Meter */}
							<div className="border-border/60 bg-background/50 space-y-2 rounded-2xl border p-4">
								<div className="flex justify-between text-xs font-medium">
									<span className="text-muted-foreground">Contacts</span>
									<span className="text-foreground font-semibold">
										{usage?.contacts.used} / {usage?.contacts.max}
									</span>
								</div>
								<Progress
									className="h-2 rounded-full"
									value={calculatePercentage(
										usage?.contacts.used ?? 0,
										usage?.contacts.max ?? 100,
									)}
								/>
								<div className="text-muted-foreground text-[11px]">
									{calculatePercentage(
										usage?.contacts.used ?? 0,
										usage?.contacts.max ?? 100,
									)}
									% capacity
								</div>
							</div>

							{/* Invoices Meter */}
							<div className="border-border/60 bg-background/50 space-y-2 rounded-2xl border p-4">
								<div className="flex justify-between text-xs font-medium">
									<span className="text-muted-foreground">
										Monthly Invoices
									</span>
									<span className="text-foreground font-semibold">
										{usage?.invoices.used} / {usage?.invoices.max}
									</span>
								</div>
								<Progress
									className="h-2 rounded-full"
									value={calculatePercentage(
										usage?.invoices.used ?? 0,
										usage?.invoices.max ?? 50,
									)}
								/>
								<div className="text-muted-foreground text-[11px]">
									{calculatePercentage(
										usage?.invoices.used ?? 0,
										usage?.invoices.max ?? 50,
									)}
									% capacity
								</div>
							</div>

							{/* Team Seats Meter */}
							<div className="border-border/60 bg-background/50 space-y-2 rounded-2xl border p-4">
								<div className="flex justify-between text-xs font-medium">
									<span className="text-muted-foreground">Team Seats</span>
									<span className="text-foreground font-semibold">
										{usage?.teamSeats.used} / {usage?.teamSeats.max}
									</span>
								</div>
								<Progress
									className="h-2 rounded-full"
									value={calculatePercentage(
										usage?.teamSeats.used ?? 1,
										usage?.teamSeats.max ?? 3,
									)}
								/>
								<div className="text-muted-foreground text-[11px]">
									{calculatePercentage(
										usage?.teamSeats.used ?? 1,
										usage?.teamSeats.max ?? 3,
									)}
									% capacity
								</div>
							</div>

							{/* Automations Meter */}
							<div className="border-border/60 bg-background/50 space-y-2 rounded-2xl border p-4">
								<div className="flex justify-between text-xs font-medium">
									<span className="text-muted-foreground">
										Monthly Automations
									</span>
									<span className="text-foreground font-semibold">
										{usage?.automations.used} / {usage?.automations.max}
									</span>
								</div>
								<Progress
									className="h-2 rounded-full"
									value={calculatePercentage(
										usage?.automations.used ?? 0,
										usage?.automations.max ?? 500,
									)}
								/>
								<div className="text-muted-foreground text-[11px]">
									{calculatePercentage(
										usage?.automations.used ?? 0,
										usage?.automations.max ?? 500,
									)}
									% capacity
								</div>
							</div>
						</div>
					</div>
				</CardContent>
			</Card>

			{/* Available Plans & Upgrade Grid */}
			<div className="space-y-6">
				<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
					<div>
						<h3 className="text-foreground text-xl font-bold tracking-tight sm:text-2xl">
							Upgrade or Change Your Plan
						</h3>
						<p className="text-muted-foreground mt-0.5 text-xs sm:text-sm">
							Choose the plan that fits your business volume. Quotas and team
							seats scale immediately upon payment.
						</p>
					</div>

					{/* Billing Cycle Switcher */}
					<div className="border-border/80 bg-muted/60 flex items-center self-start rounded-2xl border p-1 sm:self-auto">
						<button
							className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-all ${
								billingCycle === "monthly"
									? "bg-background text-foreground shadow-xs"
									: "text-muted-foreground hover:text-foreground"
							}`}
							onClick={() => setBillingCycle("monthly")}
							type="button"
						>
							Monthly
						</button>
						<button
							className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-all ${
								billingCycle === "yearly"
									? "bg-background text-foreground shadow-xs"
									: "text-muted-foreground hover:text-foreground"
							}`}
							onClick={() => setBillingCycle("yearly")}
							type="button"
						>
							Annual
							<span className="py-0.2 rounded-full bg-emerald-500/20 px-1.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
								Save ~20%
							</span>
						</button>
					</div>
				</div>

				<div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
					{/* Gateway Selector Strip */}
					{gatewayConfig && gatewayConfig.gateways.length > 0 && (
						<div className="border-border/70 bg-card/70 col-span-full flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4">
							<div>
								<p className="text-foreground text-sm font-semibold">
									Checkout Payment Gateway
								</p>
								<p className="text-muted-foreground text-xs">
									Choose Dodo Payments for global cards or Razorpay for INR /
									UPI / NetBanking.
								</p>
							</div>
							<div className="flex flex-wrap items-center gap-2">
								{gatewayConfig.gateways.map((gw) => (
									<Button
										disabled={!gatewayConfig.allowGatewaySwitching}
										key={gw.id}
										onClick={() => setSelectedProvider(gw.id)}
										size="sm"
										variant={
											effectiveProvider === gw.id ? "default" : "outline"
										}
									>
										<span>{gw.name}</span>
										<Badge className="ml-2 text-[10px]" variant="secondary">
											{gw.badge}
										</Badge>
									</Button>
								))}
							</div>
						</div>
					)}
					{availablePlans?.map((plan) => {
						const planAny = plan as Record<string, any>;
						const isCurrent =
							currentPlan?.id === plan.id ||
							(org as Record<string, any>)?.planId === plan.id;
						const price =
							billingCycle === "yearly" ? plan.priceYearly : plan.priceMonthly;
						const displayCurrency = resolveDefaultCurrency({
							currency:
								(planAny.currency as string | undefined) ||
								gatewayConfig?.defaultCurrency,
							locale:
								typeof navigator !== "undefined" ? navigator.language : null,
						});
						const formattedPrice = formatPlanPrice(price, displayCurrency);

						const isPendingThisPlan =
							checkoutMutation.isPending && selectedPlanId === plan.id;

						return (
							<Card
								className={`flex flex-col justify-between rounded-3xl border transition-all ${
									planAny.isPopular
										? "border-primary/50 ring-primary/30 shadow-md ring-1"
										: "border-border/70 hover:border-border"
								}`}
								key={plan.id}
							>
								<CardHeader className="pb-4">
									<div className="flex items-center justify-between">
										<CardTitle className="text-foreground text-xl font-bold">
											{plan.name}
										</CardTitle>
										{planAny.isPopular && (
											<Badge className="bg-primary text-primary-foreground rounded-lg text-xs font-semibold">
												Most Popular
											</Badge>
										)}
									</div>
									<CardDescription className="text-muted-foreground mt-1 line-clamp-2 text-xs">
										{plan.description ||
											"Empower your sales, inventory, and billing operations."}
									</CardDescription>

									<div className="mt-4 flex items-baseline gap-1">
										<span className="text-foreground text-3xl font-extrabold tracking-tight">
											{formattedPrice}
										</span>
										<span className="text-muted-foreground text-xs">
											/{billingCycle === "yearly" ? "year" : "mo"}
										</span>
									</div>
								</CardHeader>

								<CardContent className="space-y-3 pt-2 pb-6">
									<div className="text-muted-foreground mb-2 text-xs font-semibold tracking-wider uppercase">
										Included Quotas:
									</div>
									<ul className="text-foreground/90 space-y-2 text-xs">
										<li className="flex items-center gap-2">
											<Check className="text-primary h-4 w-4 shrink-0" />
											<span>
												Up to{" "}
												<strong>{plan.maxContacts.toLocaleString()}</strong>{" "}
												contacts
											</span>
										</li>
										<li className="flex items-center gap-2">
											<Check className="text-primary h-4 w-4 shrink-0" />
											<span>
												Up to{" "}
												<strong>
													{(planAny.maxInvoices ?? 100).toLocaleString()}
												</strong>{" "}
												invoices
											</span>
										</li>
										<li className="flex items-center gap-2">
											<Check className="text-primary h-4 w-4 shrink-0" />
											<span>
												<strong>{planAny.maxTeamSeats ?? plan.maxUsers}</strong>{" "}
												team seats included
											</span>
										</li>
										<li className="flex items-center gap-2">
											<Check className="text-primary h-4 w-4 shrink-0" />
											<span>
												<strong>
													{(
														planAny.maxAutomationsMonthly ?? 500
													).toLocaleString()}
												</strong>{" "}
												monthly automations
											</span>
										</li>
										<li className="flex items-center gap-2">
											<Check className="text-primary h-4 w-4 shrink-0" />
											<span>Standard Webhooks & domain event bus</span>
										</li>
									</ul>
								</CardContent>

								<CardFooter className="pt-2">
									<Button
										className="w-full rounded-2xl py-5 text-xs font-semibold sm:text-sm"
										disabled={isCurrent || checkoutMutation.isPending}
										onClick={() => handleUpgrade(plan.id)}
										type="button"
										variant={
											isCurrent
												? "outline"
												: planAny.isPopular
													? "default"
													: "secondary"
										}
									>
										{isPendingThisPlan ? (
											<>
												<Loader2 className="mr-2 h-4 w-4 animate-spin" />
												Opening Checkout...
											</>
										) : isCurrent ? (
											"Active Plan"
										) : (
											<>
												Upgrade to {plan.name}
												<ArrowRight className="ml-1.5 h-4 w-4" />
											</>
										)}
									</Button>
								</CardFooter>
							</Card>
						);
					})}
				</div>
			</div>

			{/* Dodo Payments Trust & Merchant of Record Note */}
			<div className="border-border/60 bg-muted/30 text-muted-foreground flex flex-col items-center gap-4 rounded-3xl border p-6 text-xs sm:flex-row">
				<ShieldCheck className="text-primary h-8 w-8 shrink-0" />
				<div className="space-y-1">
					<p className="text-foreground text-sm font-semibold">
						Enterprise-Grade Payment Security & Compliance
					</p>
					<p>
						Transactions are securely processed by{" "}
						<strong>Dodo Payments</strong> (acting as Merchant of Record). All
						major credit/debit cards, Apple Pay, Google Pay, and localized bank
						rails are supported. Regional sales taxes, VAT, and compliant tax
						receipts are issued automatically.
					</p>
				</div>
			</div>
		</div>
	);
}
