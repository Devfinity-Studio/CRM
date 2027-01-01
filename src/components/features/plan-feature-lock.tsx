"use client";

import { ArrowRight, Lock } from "lucide-react";
import Link from "next/link";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";

export function ProBadge({
	featureKey,
	className,
}: {
	featureKey?: string;
	className?: string;
}) {
	const badge = (
		<Badge
			className={`gap-1 border-amber-500/40 bg-amber-500/15 text-[10px] font-bold text-amber-600 uppercase dark:text-amber-400 ${className ?? ""}`}
			variant="outline"
		>
			<Lock className="h-2.5 w-2.5" />
			Pro
		</Badge>
	);

	if (featureKey) {
		return (
			<Link
				href={`/upgrade?feature=${encodeURIComponent(featureKey)}`}
				onClick={(e) => e.stopPropagation()}
			>
				{badge}
			</Link>
		);
	}

	return badge;
}

export function PlanFeatureLock({
	featureKey,
	title,
	description,
}: {
	featureKey: string;
	title: string;
	description: string;
}) {
	return (
		<Card className="border-amber-500/30 bg-amber-500/5">
			<CardHeader>
				<div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
					<Lock className="h-4 w-4" />
					<span className="text-xs font-semibold tracking-wider uppercase">
						Plan Feature Locked
					</span>
				</div>
				<CardTitle className="text-lg">{title}</CardTitle>
				<CardDescription>{description}</CardDescription>
			</CardHeader>
			<CardContent>
				<Button asChild className="gap-2" size="sm">
					<Link href={`/upgrade?feature=${encodeURIComponent(featureKey)}`}>
						Upgrade Plan to Unlock
						<ArrowRight className="h-4 w-4" />
					</Link>
				</Button>
			</CardContent>
		</Card>
	);
}
