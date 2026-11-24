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
