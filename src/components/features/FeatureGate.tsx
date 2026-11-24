"use client";

import React from "react";
import type { FeatureKey } from "~/server/api/services/entitlements";

export interface FeatureGateProps {
	readonly feature: FeatureKey | string;
	readonly children: React.ReactNode;
	readonly fallback?: React.ReactNode;
	readonly activeFeatures?: readonly (FeatureKey | string)[] | null;
}

/**
 * FeatureGate Component
 * Conditionally renders children if the target feature is enabled.
 * If activeFeatures is provided, evaluates membership; otherwise renders children.
 */
export function FeatureGate({
	feature,
	children,
	fallback = null,
	activeFeatures,
}: FeatureGateProps) {
	if (activeFeatures !== undefined && activeFeatures !== null) {
		const isEnabled = activeFeatures.includes(feature);
		return isEnabled
			? React.createElement(React.Fragment, null, children)
			: React.createElement(React.Fragment, null, fallback);
	}

	return React.createElement(React.Fragment, null, children);
}
