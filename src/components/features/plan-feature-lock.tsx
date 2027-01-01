"use client";

import { ArrowRight, Lock } from "lucide-react";
import Link from "next/link";
import { Button } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";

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
