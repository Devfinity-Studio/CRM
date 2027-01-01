"use client";

import { Loader2 } from "lucide-react";
import React from "react";
import { PlanFeatureLock } from "~/components/features/plan-feature-lock";
import { api } from "~/trpc/react";

export function WebhooksManager() {
	const { data: layoutData } = api.dashboard.getLayoutData.useQuery();
	const isSuperAdmin = layoutData?.user?.systemRole === "SUPER_ADMIN";
	const isLocked =
		!isSuperAdmin && layoutData?.entitlements?.features?.hasWebhooks === false;

	const { data, isLoading, error } = api.webhooks.getAppPortalUrl.useQuery(
		undefined,
		{
			refetchOnWindowFocus: false,
			enabled: !isLocked,
		},
	);

	if (isLocked) {
		return (
			<PlanFeatureLock
				description="Outbound Webhooks (Svix) are not included in your current plan. Upgrade your workspace to configure real-time event webhooks."
				featureKey="hasWebhooks"
				title="Outbound Webhooks Locked"
			/>
		);
	}

	return (
		<div className="h-[calc(100vh-220px)] min-h-[500px] space-y-6">
			<div>
				<h3 className="text-foreground text-xl font-bold tracking-tight">
					Outbound Webhooks
				</h3>
				<p className="text-muted-foreground text-sm">
					Configure webhook endpoints to receive real-time events from your CRM
					(powered by Svix).
				</p>
			</div>

			{isLoading ? (
				<div className="border-border bg-card/50 flex h-64 items-center justify-center rounded-2xl border border-dashed">
					<div className="text-muted-foreground flex flex-col items-center gap-2">
						<Loader2 className="text-primary h-8 w-8 animate-spin" />
						<p className="text-sm font-medium">
							Provisioning Webhooks Portal...
						</p>
					</div>
				</div>
			) : error ? (
				<div className="border-destructive/50 bg-destructive/10 text-destructive flex h-64 flex-col items-center justify-center rounded-2xl border p-6">
					<p className="font-semibold">Failed to load webhooks portal.</p>
					<p className="text-xs opacity-90 sm:text-sm">{error.message}</p>
				</div>
			) : data?.url ? (
				<div className="border-border h-full w-full overflow-hidden rounded-2xl border shadow-sm">
					<iframe
						allow="clipboard-write"
						className="h-full w-full border-0"
						src={data.url}
						title="Svix Webhooks Portal"
					/>
				</div>
			) : (
				<div className="border-border flex h-64 items-center justify-center rounded-2xl border border-dashed">
					<p className="text-muted-foreground text-sm">
						Could not generate portal URL. Please check Svix configuration.
					</p>
				</div>
			)}
		</div>
	);
}
