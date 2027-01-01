"use client";

import {
	Check,
	Copy,
	CreditCard,
	KeyRound,
	Loader2,
	ShieldCheck,
	Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { PlanFeatureLock } from "~/components/features/plan-feature-lock";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Switch } from "~/components/ui/switch";
import { api } from "~/trpc/react";

type Provider = "RAZORPAY" | "STRIPE";

interface GatewayFormState {
	publicKey: string;
	secretKey: string;
	webhookSecret: string;
	isActive: boolean;
	isTestMode: boolean;
}

const PROVIDER_META: Record<
	Provider,
	{
		title: string;
		subtitle: string;
		publicLabel: string;
		publicPlaceholder: string;
		secretPlaceholder: string;
		webhookPlaceholder: string;
		slug: string;
	}
> = {
	RAZORPAY: {
		title: "Razorpay",
		subtitle:
			"Accept INR UPI, cards, and netbanking directly into your Razorpay account.",
		publicLabel: "Key ID",
		publicPlaceholder: "rzp_test_...",
		secretPlaceholder: "Razorpay Key Secret",
		webhookPlaceholder: "Razorpay Webhook Secret",
		slug: "razorpay",
	},
	STRIPE: {
		title: "Stripe",
		subtitle: "Accept global cards and Apple/Google Pay via Stripe Checkout.",
		publicLabel: "Publishable Key",
		publicPlaceholder: "pk_test_...",
		secretPlaceholder: "sk_test_...",
		webhookPlaceholder: "whsec_...",
		slug: "stripe",
	},
};

export default function SettingsPaymentsPage() {
	const { data: layoutData } = api.dashboard.getLayoutData.useQuery();
	const isSuperAdmin = layoutData?.user?.systemRole === "SUPER_ADMIN";
	const isLocked =
		!isSuperAdmin &&
		layoutData?.entitlements?.features?.online_invoice_payments === false;

	const utils = api.useUtils();
	const { data, isLoading, error } = api.paymentGateways.list.useQuery(
		undefined,
		{ enabled: !isLocked },
	);
	const upsertMutation = api.paymentGateways.upsert.useMutation({
		onSuccess: () => utils.paymentGateways.list.invalidate(),
	});
	const toggleActiveMutation = api.paymentGateways.toggleActive.useMutation({
		onSuccess: () => utils.paymentGateways.list.invalidate(),
	});
	const toggleTestMutation = api.paymentGateways.toggleTestMode.useMutation({
		onSuccess: () => utils.paymentGateways.list.invalidate(),
	});
	const removeMutation = api.paymentGateways.remove.useMutation({
		onSuccess: () => utils.paymentGateways.list.invalidate(),
	});

	const [forms, setForms] = useState<Record<Provider, GatewayFormState>>({
		RAZORPAY: {
			publicKey: "",
			secretKey: "",
			webhookSecret: "",
			isActive: true,
			isTestMode: true,
		},
		STRIPE: {
			publicKey: "",
			secretKey: "",
			webhookSecret: "",
			isActive: true,
			isTestMode: true,
		},
	});
	const [copiedProvider, setCopiedProvider] = useState<Provider | null>(null);
	const [feedback, setFeedback] = useState<Record<Provider, string | null>>({
		RAZORPAY: null,
		STRIPE: null,
	});
	const [origin, setOrigin] = useState("");

	useEffect(() => {
		setOrigin(window.location.origin);
	}, []);

	useEffect(() => {
		if (!data?.gateways) return;
		setForms((prev) => {
			const next = { ...prev };
			for (const gw of data.gateways) {
				next[gw.provider] = {
					publicKey: gw.publicKey,
					secretKey: "",
					webhookSecret: "",
					isActive: gw.isActive,
					isTestMode: gw.isTestMode,
				};
			}
			return next;
		});
	}, [data]);

	if (isLoading) {
		return (
			<div className="text-muted-foreground flex items-center gap-2 py-10 text-sm">
				<Loader2 className="h-4 w-4 animate-spin" />
				Loading payment gateway settings...
			</div>
		);
	}

	if (error) {
		return (
			<Card className="border-destructive/30 bg-destructive/5">
				<CardHeader>
					<CardTitle className="text-destructive text-base">
						Unable to Load Payment Gateways
					</CardTitle>
					<CardDescription>{error.message}</CardDescription>
				</CardHeader>
			</Card>
		);
	}

	const orgId = data?.organizationId ?? "";

	const handleSave = async (provider: Provider) => {
		setFeedback((f) => ({ ...f, [provider]: null }));
		const form = forms[provider];
		try {
			await upsertMutation.mutateAsync({
				provider,
				publicKey: form.publicKey,
				secretKey: form.secretKey || undefined,
				webhookSecret: form.webhookSecret || undefined,
				isActive: form.isActive,
				isTestMode: form.isTestMode,
			});
			setForms((prev) => ({
				...prev,
				[provider]: { ...prev[provider], secretKey: "", webhookSecret: "" },
			}));
			setFeedback((f) => ({
				...f,
				[provider]: "Credentials encrypted and saved.",
			}));
		} catch (err) {
			setFeedback((f) => ({
				...f,
				[provider]:
					err instanceof Error ? err.message : "Failed to save credentials.",
			}));
		}
	};

	const copyWebhookUrl = async (provider: Provider) => {
		const url = `${origin}/api/webhooks/tenant-payments/${PROVIDER_META[provider].slug}/${orgId}`;
		await navigator.clipboard.writeText(url);
		setCopiedProvider(provider);
		setTimeout(() => setCopiedProvider(null), 2000);
	};

	return (
		<div className="space-y-6">
			<div className="border-border/60 bg-card/60 flex items-start justify-between gap-4 rounded-2xl border p-4 backdrop-blur-sm">
				<div className="flex items-start gap-3">
					<div className="bg-primary/10 text-primary rounded-xl p-2.5">
						<ShieldCheck className="h-5 w-5" />
					</div>
					<div>
						<h2 className="text-foreground text-sm font-semibold sm:text-base">
							Tenant Online Invoice Payments
						</h2>
						<p className="text-muted-foreground text-xs sm:text-sm">
							API secrets and webhook signing keys are encrypted at rest with
							AES-256-GCM. Only masked last-4 characters are ever displayed.
						</p>
					</div>
				</div>
			</div>

			{isLocked && (
				<PlanFeatureLock
					description="Online Invoice Payment Gateways (Razorpay & Stripe) are not included in your current plan. Upgrade to accept online payments on invoices."
					featureKey="online_invoice_payments"
					title="Payment Gateways Locked"
				/>
			)}

			{(isLocked ? [] : (["RAZORPAY", "STRIPE"] as Provider[])).map(
				(provider) => {
					const meta = PROVIDER_META[provider];
					const existing = data?.gateways.find((g) => g.provider === provider);
					const form = forms[provider];
					const webhookPath = `/api/webhooks/tenant-payments/${meta.slug}/${orgId}`;
					const webhookUrl = origin ? `${origin}${webhookPath}` : webhookPath;

					return (
						<Card
							className="border-border/70 bg-card/80 backdrop-blur-sm"
							key={provider}
						>
							<CardHeader className="flex flex-row items-start justify-between gap-4">
								<div className="space-y-1">
									<div className="flex items-center gap-2">
										<CreditCard className="text-primary h-4 w-4" />
										<CardTitle className="text-lg">{meta.title}</CardTitle>
										{existing ? (
											<Badge
												variant={existing.isActive ? "default" : "secondary"}
											>
												{existing.isActive ? "Active" : "Paused"}
											</Badge>
										) : (
											<Badge variant="outline">Not Configured</Badge>
										)}
										{existing && (
											<Badge variant="outline">
												{existing.isTestMode ? "Test Mode" : "Live Mode"}
											</Badge>
										)}
									</div>
									<CardDescription>{meta.subtitle}</CardDescription>
								</div>

								{existing && (
									<div className="flex items-center gap-4">
										<div className="flex items-center gap-2">
											<Label
												className="text-muted-foreground text-xs"
												htmlFor={`${provider}-test`}
											>
												Test Mode
											</Label>
											<Switch
												checked={existing.isTestMode}
												id={`${provider}-test`}
												onCheckedChange={(checked) =>
													toggleTestMutation.mutate({
														provider,
														isTestMode: checked,
													})
												}
											/>
										</div>
										<div className="flex items-center gap-2">
											<Label
												className="text-muted-foreground text-xs"
												htmlFor={`${provider}-active`}
											>
												Enabled
											</Label>
											<Switch
												checked={existing.isActive}
												id={`${provider}-active`}
												onCheckedChange={(checked) =>
													toggleActiveMutation.mutate({
														provider,
														isActive: checked,
													})
												}
											/>
										</div>
									</div>
								)}
							</CardHeader>

							<CardContent className="space-y-4">
								<div className="border-border/60 bg-muted/40 rounded-xl border p-3">
									<div className="mb-1 flex items-center justify-between">
										<span className="text-muted-foreground text-xs font-medium">
											Tenant Webhook Endpoint URL
										</span>
										<Button
											onClick={() => copyWebhookUrl(provider)}
											size="sm"
											type="button"
											variant="ghost"
										>
											{copiedProvider === provider ? (
												<>
													<Check className="mr-1.5 h-3.5 w-3.5 text-emerald-500" />
													Copied
												</>
											) : (
												<>
													<Copy className="mr-1.5 h-3.5 w-3.5" />
													Copy URL
												</>
											)}
										</Button>
									</div>
									<code className="text-foreground block font-mono text-xs break-all">
										{webhookUrl}
									</code>
								</div>

								<div className="grid gap-4 sm:grid-cols-2">
									<div className="space-y-1.5 sm:col-span-2">
										<Label htmlFor={`${provider}-public`}>
											{meta.publicLabel}
										</Label>
										<Input
											id={`${provider}-public`}
											onChange={(e) =>
												setForms((prev) => ({
													...prev,
													[provider]: {
														...prev[provider],
														publicKey: e.target.value,
													},
												}))
											}
											placeholder={meta.publicPlaceholder}
											value={form.publicKey}
										/>
									</div>

									<div className="space-y-1.5">
										<Label htmlFor={`${provider}-secret`}>
											Secret Key{" "}
											{existing?.secretKeyMasked && (
												<span className="text-muted-foreground ml-1 font-mono text-xs">
													({existing.secretKeyMasked})
												</span>
											)}
										</Label>
										<Input
											id={`${provider}-secret`}
											onChange={(e) =>
												setForms((prev) => ({
													...prev,
													[provider]: {
														...prev[provider],
														secretKey: e.target.value,
													},
												}))
											}
											placeholder={
												existing
													? "Leave blank to keep existing"
													: meta.secretPlaceholder
											}
											type="password"
											value={form.secretKey}
										/>
									</div>

									<div className="space-y-1.5">
										<Label htmlFor={`${provider}-webhook`}>
											Webhook Secret{" "}
											{existing?.webhookSecretMasked && (
												<span className="text-muted-foreground ml-1 font-mono text-xs">
													({existing.webhookSecretMasked})
												</span>
											)}
										</Label>
										<Input
											id={`${provider}-webhook`}
											onChange={(e) =>
												setForms((prev) => ({
													...prev,
													[provider]: {
														...prev[provider],
														webhookSecret: e.target.value,
													},
												}))
											}
											placeholder={
												existing
													? "Leave blank to keep existing"
													: meta.webhookPlaceholder
											}
											type="password"
											value={form.webhookSecret}
										/>
									</div>
								</div>

								{feedback[provider] && (
									<p className="text-primary text-xs font-medium">
										{feedback[provider]}
									</p>
								)}

								<div className="flex flex-wrap items-center justify-between gap-2 pt-2">
									<Button
										disabled={upsertMutation.isPending}
										onClick={() => handleSave(provider)}
										type="button"
									>
										{upsertMutation.isPending ? (
											<Loader2 className="mr-2 h-4 w-4 animate-spin" />
										) : (
											<KeyRound className="mr-2 h-4 w-4" />
										)}
										{existing ? "Update Gateway" : "Connect Gateway"}
									</Button>

									{existing && (
										<Button
											disabled={removeMutation.isPending}
											onClick={() => removeMutation.mutate({ provider })}
											size="sm"
											type="button"
											variant="destructive"
										>
											<Trash2 className="mr-1.5 h-3.5 w-3.5" />
											Disconnect
										</Button>
									)}
								</div>
							</CardContent>
						</Card>
					);
				},
			)}
		</div>
	);
}
