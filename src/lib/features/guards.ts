import React from "react";
import { redirect } from "next/navigation";
import {
	resolveFeatureActiveState,
	type FeatureResolutionContext,
} from "./registry";

/**
 * Server-side route guard for feature landing pages and actions.
 * If the feature is disabled for the tenant, redirects to the designated path.
 */
export async function requireFeature(
	featureKey: string,
	organizationId: string,
	redirectTo = "/dashboard",
	dbOverrides?: Record<string, boolean>,
	configCatClientOverride?: any,
): Promise<void> {
	const context: FeatureResolutionContext = {
		organizationId,
		dbOverrides,
	};

	const result = await resolveFeatureActiveState(
		featureKey,
		context,
		configCatClientOverride,
	);

	if (!result.isEnabled) {
		redirect(redirectTo);
	}
}

/**
 * Presentation component displayed when a feature is unavailable.
 */
export function FeatureDisabledNotice({
	featureName,
	customMessage,
}: {
	readonly featureName: string;
	readonly customMessage?: string;
}) {
	return (
		<div className="border-border/70 bg-card/50 flex min-h-[320px] flex-col items-center justify-center rounded-3xl border border-dashed p-8 text-center backdrop-blur-md">
			<div className="bg-muted text-muted-foreground flex h-12 w-12 items-center justify-center rounded-2xl">
				<span className="text-xl font-bold">🔒</span>
			</div>
			<h3 className="text-foreground mt-4 text-lg font-bold">
				{featureName} is Unavailable
			</h3>
			<p className="text-muted-foreground mt-1.5 max-w-md text-sm leading-relaxed">
				{customMessage ??
					"This capability is not currently active for your organization. Contact your administrator or support to enable this feature."}
			</p>
		</div>
	);
}
