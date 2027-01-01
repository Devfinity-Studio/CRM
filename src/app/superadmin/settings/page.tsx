"use client";

import { useState } from "react";
import { toast } from "sonner";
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

export default function GlobalSettingsPage() {
	const utils = api.useUtils();
	const { data: settings, isLoading } =
		api.superadmin.getGlobalSettings.useQuery();
	const { data: sysConfigs } = api.superadmin.getSystemConfigs.useQuery();

	const getVal = <T,>(key: string, fallback: T): T => {
		const found = sysConfigs?.find((c) => c.key === key);
		return found ? (found.value as T) : fallback;
	};

	const [bannerEnabled, setBannerEnabled] = useState<boolean | null>(null);
	const [bannerMessage, setBannerMessage] = useState<string | null>(null);
	const [maintenanceMsg, setMaintenanceMsg] = useState<string | null>(null);
	const [signupFreeze, setSignupFreeze] = useState<boolean | null>(null);
	const [trialDays, setTrialDays] = useState<string | null>(null);
	const [maxUploadMb, setMaxUploadMb] = useState<string | null>(null);
	const [rateLimitPerMin, setRateLimitPerMin] = useState<string | null>(null);

	const updateSettings = api.superadmin.updateGlobalSettings.useMutation({
		onSuccess: () => {
			toast.success("Global settings updated");
			utils.superadmin.getGlobalSettings.invalidate();
		},
		onError: (err) => toast.error(err.message),
	});

	const upsertConfig = api.superadmin.upsertSystemConfig.useMutation({
		onSuccess: () => {
			toast.success("System config saved & cache invalidated");
			utils.superadmin.getSystemConfigs.invalidate();
		},
		onError: (err) => toast.error(err.message),
	});

	if (isLoading) {
		return <div className="p-8">Loading global settings...</div>;
	}

	const currentBanner = getVal<{ enabled?: boolean; message?: string }>(
		"announcement_banner",
		{ enabled: false, message: "" },
	);
	const effectiveBannerEnabled =
		bannerEnabled ?? Boolean(currentBanner.enabled);
	const effectiveBannerMsg = bannerMessage ?? (currentBanner.message || "");
	const effectiveMaintenanceMsg =
		maintenanceMsg ??
		getVal<string>(
			"maintenance_message",
			"DevCRM is undergoing scheduled maintenance.",
		);
	const effectiveSignupFreeze =
		signupFreeze ?? getVal<boolean>("signup_freeze", false);
	const effectiveTrialDays =
		trialDays ?? String(getVal<number>("default_trial_days", 3));
	const effectiveMaxUploadMb =
		maxUploadMb ?? String(getVal<number>("max_upload_mb", 10));
	const effectiveRateLimit =
		rateLimitPerMin ?? String(getVal<number>("rate_limit_per_min", 60));

	return (
		<div className="space-y-8">
			<div>
				<h1 className="text-3xl font-bold">Global Settings</h1>
				<p className="text-muted-foreground mt-1">
					Platform-wide configuration, maintenance controls, and dynamic runtime
					limits.
				</p>
			</div>

			<div className="grid gap-6 lg:grid-cols-2">
				<Card>
					<CardHeader>
						<CardTitle>Platform Guardrails</CardTitle>
						<CardDescription>
							Changes here affect all organizations on the platform immediately.
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-6">
						<div className="flex items-center justify-between">
							<div className="space-y-0.5">
								<Label className="text-base">Maintenance Mode</Label>
								<p className="text-muted-foreground text-sm">
									Prevents non-superadmins from accessing the platform.
								</p>
							</div>
							<Switch
								checked={settings?.maintenanceMode ?? false}
								disabled={updateSettings.isPending}
								onCheckedChange={(checked) =>
									updateSettings.mutate({ maintenanceMode: checked })
								}
							/>
						</div>

						<div className="flex items-center justify-between">
							<div className="space-y-0.5">
								<Label className="text-base">Enable Beta Features</Label>
								<p className="text-muted-foreground text-sm">
									Roll out experimental features to all active tenants.
								</p>
							</div>
							<Switch
								checked={settings?.enableBetaFeatures ?? false}
								disabled={updateSettings.isPending}
								onCheckedChange={(checked) =>
									updateSettings.mutate({ enableBetaFeatures: checked })
								}
							/>
						</div>

						<div className="flex items-center justify-between">
							<div className="space-y-0.5">
								<Label className="text-base">Freeze New Signups</Label>
								<p className="text-muted-foreground text-sm">
									Temporarily block self-serve tenant registration.
								</p>
							</div>
							<Switch
								checked={effectiveSignupFreeze}
								disabled={upsertConfig.isPending}
								onCheckedChange={(checked) => {
									setSignupFreeze(checked);
									upsertConfig.mutate({
										key: "signup_freeze",
										value: checked,
										valueType: "boolean",
										category: "security",
									});
								}}
							/>
						</div>

						<div className="space-y-2 border-t pt-4">
							<Label>Maintenance Message</Label>
							<div className="flex gap-2">
								<Input
									onChange={(e) => setMaintenanceMsg(e.target.value)}
									value={effectiveMaintenanceMsg}
								/>
								<Button
									disabled={upsertConfig.isPending}
									onClick={() =>
										upsertConfig.mutate({
											key: "maintenance_message",
											value: effectiveMaintenanceMsg,
											valueType: "string",
											category: "maintenance",
										})
									}
									variant="secondary"
								>
									Save
								</Button>
							</div>
						</div>
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle>Dynamic Runtime Config</CardTitle>
						<CardDescription>
							Cached in Redis (60s TTL) and invalidated immediately on save.
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-5">
						<div className="border-border/70 space-y-3 rounded-2xl border p-4">
							<div className="flex items-center justify-between">
								<Label className="text-sm font-semibold">
									Global Announcement Banner
								</Label>
								<Switch
									checked={effectiveBannerEnabled}
									onCheckedChange={(checked) => setBannerEnabled(checked)}
								/>
							</div>
							<Input
								onChange={(e) => setBannerMessage(e.target.value)}
								placeholder="e.g. New GST e-invoicing integration is now live!"
								value={effectiveBannerMsg}
							/>
							<Button
								disabled={upsertConfig.isPending}
								onClick={() =>
									upsertConfig.mutate({
										key: "announcement_banner",
										value: {
											enabled: effectiveBannerEnabled,
											message: effectiveBannerMsg,
											variant: "info",
										},
										valueType: "json",
										category: "banner",
									})
								}
								size="sm"
							>
								Save Banner
							</Button>
						</div>

						<div className="grid gap-4 sm:grid-cols-3">
							<div className="space-y-1.5">
								<Label className="text-xs">Trial Days</Label>
								<Input
									onChange={(e) => setTrialDays(e.target.value)}
									type="number"
									value={effectiveTrialDays}
								/>
								<Button
									className="w-full"
									onClick={() =>
										upsertConfig.mutate({
											key: "default_trial_days",
											value: Number(effectiveTrialDays) || 3,
											valueType: "number",
											category: "billing",
										})
									}
									size="sm"
									variant="outline"
								>
									Save
								</Button>
							</div>
							<div className="space-y-1.5">
								<Label className="text-xs">Max Upload (MB)</Label>
								<Input
									onChange={(e) => setMaxUploadMb(e.target.value)}
									type="number"
									value={effectiveMaxUploadMb}
								/>
								<Button
									className="w-full"
									onClick={() =>
										upsertConfig.mutate({
											key: "max_upload_mb",
											value: Number(effectiveMaxUploadMb) || 10,
											valueType: "number",
											category: "limits",
										})
									}
									size="sm"
									variant="outline"
								>
									Save
								</Button>
							</div>
							<div className="space-y-1.5">
								<Label className="text-xs">Rate Limit / Min</Label>
								<Input
									onChange={(e) => setRateLimitPerMin(e.target.value)}
									type="number"
									value={effectiveRateLimit}
								/>
								<Button
									className="w-full"
									onClick={() =>
										upsertConfig.mutate({
											key: "rate_limit_per_min",
											value: Number(effectiveRateLimit) || 60,
											valueType: "number",
											category: "limits",
										})
									}
									size="sm"
									variant="outline"
								>
									Save
								</Button>
							</div>
						</div>
					</CardContent>
				</Card>

				<Card className="lg:col-span-2">
					<CardHeader>
						<CardTitle>
							Payment Gateway Controls (Dodo &amp; Razorpay)
						</CardTitle>
						<CardDescription>
							Dodo Payments is the default checkout gateway with automatic
							failover to Razorpay if Dodo is disabled or unavailable.
						</CardDescription>
					</CardHeader>
					<CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
						<div className="space-y-2">
							<Label className="text-xs">Default Platform Gateway</Label>
							<div className="flex gap-2">
								{(["DODO", "RAZORPAY"] as const).map((gw) => {
									const active =
										getVal<string>(
											"billing.default_platform_gateway",
											"DODO",
										) === gw;
									return (
										<Button
											className="flex-1"
											key={gw}
											onClick={() =>
												upsertConfig.mutate({
													key: "billing.default_platform_gateway",
													value: gw,
													valueType: "string",
													category: "billing",
												})
											}
											size="sm"
											variant={active ? "default" : "outline"}
										>
											{gw}
										</Button>
									);
								})}
							</div>
						</div>

						<div className="space-y-2">
							<Label className="text-xs">Default Platform Currency</Label>
							<div className="flex gap-2">
								{(["INR", "USD"] as const).map((curr) => {
									const active =
										getVal<string>(
											"billing.default_platform_currency",
											"INR",
										) === curr;
									return (
										<Button
											className="flex-1"
											key={curr}
											onClick={() =>
												upsertConfig.mutate({
													key: "billing.default_platform_currency",
													value: curr,
													valueType: "string",
													category: "billing",
												})
											}
											size="sm"
											variant={active ? "default" : "outline"}
										>
											{curr}
										</Button>
									);
								})}
							</div>
						</div>

						<div className="flex items-center justify-between rounded-xl border p-3">
							<div>
								<Label className="text-xs font-semibold">
									Enable Dodo Payments
								</Label>
								<p className="text-muted-foreground text-[11px]">
									Disable to auto-route to Razorpay
								</p>
							</div>
							<Switch
								checked={getVal<boolean>("billing.dodo_enabled", true)}
								onCheckedChange={(checked) =>
									upsertConfig.mutate({
										key: "billing.dodo_enabled",
										value: checked,
										valueType: "boolean",
										category: "billing",
									})
								}
							/>
						</div>

						<div className="flex items-center justify-between rounded-xl border p-3">
							<div>
								<Label className="text-xs font-semibold">Enable Razorpay</Label>
								<p className="text-muted-foreground text-[11px]">
									Backup &amp; INR/UPI gateway
								</p>
							</div>
							<Switch
								checked={getVal<boolean>("billing.razorpay_enabled", true)}
								onCheckedChange={(checked) =>
									upsertConfig.mutate({
										key: "billing.razorpay_enabled",
										value: checked,
										valueType: "boolean",
										category: "billing",
									})
								}
							/>
						</div>
					</CardContent>
				</Card>
			</div>
		</div>
	);
}
