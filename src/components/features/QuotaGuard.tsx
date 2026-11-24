"use client";

import React from "react";
import { AlertCircle, ArrowUpRight } from "lucide-react";
import { Button } from "~/components/ui/button";

export interface QuotaGuardProps {
	resource: string;
	currentUsage: number;
	limit: number;
	planName?: string;
	onUpgradeClick?: () => void;
	children: React.ReactNode;
}

/**
 * QuotaGuard UI Component
 * Safely wraps creation actions or lists. When usage exceeds plan limits,
 * renders an upgrade notice and upgrade action button instead of children.
 */
export function QuotaGuard({
	resource,
	currentUsage,
	limit,
	planName = "Free Plan",
	onUpgradeClick,
	children,
}: QuotaGuardProps) {
	const isUnlimited = limit === -1;
	const isExceeded = !isUnlimited && currentUsage >= limit;

	if (!isExceeded) {
		return React.createElement(React.Fragment, null, children);
	}

	return React.createElement(
		"div",
		{
			className:
				"border-amber-500/30 bg-amber-500/10 text-foreground flex flex-col items-center justify-between gap-3 rounded-2xl border p-4 sm:flex-row",
		},
		React.createElement(
			"div",
			{ className: "flex items-center gap-3" },
			React.createElement(AlertCircle, { className: "text-amber-500 h-5 w-5 shrink-0" }),
			React.createElement(
				"div",
				null,
				React.createElement(
					"p",
					{ className: "text-xs font-semibold" },
					`Plan Quota Reached (${currentUsage}/${limit} ${resource})`,
				),
				React.createElement(
					"p",
					{ className: "text-muted-foreground text-xs" },
					`You have reached the maximum allowed ${resource} on your ${planName}. Upgrade to continue creating.`,
				),
			),
		),
		onUpgradeClick &&
			React.createElement(
				Button,
				{
					className: "h-8 shrink-0 rounded-xl text-xs font-semibold",
					onClick: onUpgradeClick,
					size: "sm",
				},
				"Upgrade Plan",
				React.createElement(ArrowUpRight, { className: "ml-1 h-3.5 w-3.5" }),
			),
	);
}
