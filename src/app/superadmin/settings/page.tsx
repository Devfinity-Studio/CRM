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
import {
	DEFAULT_REGION_GATEWAY_MAP,
	PAYMENT_CONFIG_KEYS,
	type PlatformGatewayProvider,
} from "~/config/payments";
import { api } from "~/trpc/react";

const PRESET_REGIONS: Array<{ code: string; label: string }> = [
	{ code: "IN", label: "India (IN)" },
	{ code: "US", label: "United States (US)" },
	{ code: "GB", label: "United Kingdom (GB)" },
	{ code: "EU", label: "European Union (EU)" },
	{ code: "AE", label: "UAE (AE)" },
	{ code: "SG", label: "Singapore (SG)" },
	{ code: "GLOBAL", label: "Rest of World (GLOBAL)" },
];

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
	const [customRegionCode, setCustomRegionCode] = useState("");
	const syncGatewaysMutation = api.superadmin.syncDodoPlans.useMutation({
		onSuccess: (res) => {
			toast.success(
				`Gateways synced (imported: ${res.importedCount}, pushed: ${res.pushedCount})`,
			);
			void utils.superadmin.getSystemConfigs.invalidate();
		},
		onError: (err) => {
			toast.error(err.message || "Gateway sync failed");
		},
	});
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

						{/* Region-Wise Default Payment Gateway */}
						<div className="border-t pt-4 sm:col-span-2 lg:col-span-4">
							<div className="mb-3 flex flex-wrap items-center justify-between gap-2">
								<div>
									<Label className="text-sm font-semibold">
										Region-Wise Default Payment Gateway
									</Label>
									<p className="text-muted-foreground text-xs">
										Automatically select Dodo or Razorpay based on the
										tenant&apos;s country/region, with automatic failover if
										disabled.
									</p>
								</div>
								<Button
									disabled={syncGatewaysMutation.isPending}
									onClick={() => syncGatewaysMutation.mutate()}
									size="sm"
									variant="outline"
								>
									{syncGatewaysMutation.isPending
										? "Syncing Gateways..."
										: "Sync Plans (Dodo ↔ Razorpay)"}
								</Button>
							</div>

							{(() => {
								const regionMap = getVal<
									Record<string, PlatformGatewayProvider>
								>(
									PAYMENT_CONFIG_KEYS.REGION_GATEWAY_MAP,
									DEFAULT_REGION_GATEWAY_MAP,
								);
								const presetCodes = new Set(PRESET_REGIONS.map((r) => r.code));
								const extraCodes = Object.keys(regionMap).filter(
									(c) => !presetCodes.has(c),
								);
								const allRegions = [
									...PRESET_REGIONS,
									...extraCodes.map((code) => ({
										code,
										label: `Region (${code})`,
									})),
								];

								const updateRegion = (
									code: string,
									gw: PlatformGatewayProvider,
								) => {
									upsertConfig.mutate({
										key: PAYMENT_CONFIG_KEYS.REGION_GATEWAY_MAP,
										value: { ...regionMap, [code]: gw },
										valueType: "json",
										category: "billing",
									});
								};

								const removeCustomRegion = (code: string) => {
									const next = { ...regionMap };
									delete next[code];
									upsertConfig.mutate({
										key: PAYMENT_CONFIG_KEYS.REGION_GATEWAY_MAP,
										value: next,
										valueType: "json",
										category: "billing",
									});
								};

								return (
									<div className="space-y-3">
										<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
											{allRegions.map((region) => {
												const activeGw = regionMap[region.code] ?? "DODO";
												const isCustom = !presetCodes.has(region.code);
												return (
													<div
														className="flex flex-col justify-between gap-2 rounded-xl border p-3"
														key={region.code}
													>
														<div className="flex items-center justify-between">
															<Label className="text-xs font-semibold">
																{region.label}
															</Label>
															{isCustom && (
																<button
																	className="text-muted-foreground hover:text-destructive text-[11px]"
																	onClick={() =>
																		removeCustomRegion(region.code)
																	}
																	type="button"
																>
																	Remove
																</button>
															)}
														</div>
														<div className="flex gap-1.5">
															{(["DODO", "RAZORPAY"] as const).map((gw) => (
																<Button
																	className="flex-1 text-xs"
																	key={gw}
																	onClick={() => updateRegion(region.code, gw)}
																	size="sm"
																	variant={
																		activeGw === gw ? "default" : "outline"
																	}
																>
																	{gw}
																</Button>
															))}
														</div>
													</div>
												);
											})}
										</div>

										<div className="flex max-w-sm items-center gap-2 pt-1">
											<Input
												maxLength={6}
												onChange={(e) =>
													setCustomRegionCode(e.target.value.toUpperCase())
												}
												placeholder="Add country code (e.g. AU, CA)"
												value={customRegionCode}
											/>
											<Button
												onClick={() => {
													const code = customRegionCode.trim().toUpperCase();
													if (!code || code.length < 2) {
														toast.error("Enter a valid 2-letter country code");
														return;
													}
													updateRegion(code, "DODO");
													setCustomRegionCode("");
												}}
												size="sm"
												variant="outline"
											>
												Add Region
											</Button>
										</div>
									</div>
								);
							})()}
						</div>
					</CardContent>
				</Card>
			</div>
		</div>
	);
}
