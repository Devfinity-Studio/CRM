"use client";

import { Activity, Building, DollarSign, Sparkles, TrendingUp, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { api } from "~/trpc/react";

function MetricCard({
	title,
	value,
	icon: Icon,
	description,
}: {
	title: string;
	value: string | number;
	icon: any;
	description?: string;
}) {
	return (
		<Card>
			<CardHeader className="flex flex-row items-center justify-between pb-2">
				<CardTitle className="font-medium text-muted-foreground text-sm">
					{title}
				</CardTitle>
				<Icon className="h-4 w-4 text-muted-foreground" />
			</CardHeader>
			<CardContent>
				<div className="font-bold text-2xl text-foreground">{value}</div>
				{description && (
					<p className="mt-1 text-muted-foreground text-xs">{description}</p>
				)}
			</CardContent>
		</Card>
	);
}

export default function SuperAdminPage() {
	const { data: health, isLoading } =
		api.superadmin.getPlatformHealth.useQuery();
	const { data: attributionData, isLoading: isAttrLoading } =
		api.superadmin.getAttributionMetrics.useQuery();

	return (
		<div className="space-y-8">
			<div>
				<h1 className="font-bold text-3xl">Platform Overview</h1>
				<p className="mt-1 text-muted-foreground">
					High-level metrics across all DevCRM tenants.
				</p>
			</div>

			<div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
				<MetricCard
					description="Active tenants on the platform"
					icon={Building}
					title="Total Organizations"
					value={isLoading ? "..." : (health?.totalOrganizations ?? 0)}
				/>
				<MetricCard
					description="Global registered users"
					icon={Users}
					title="Total Users"
					value={isLoading ? "..." : (health?.totalUsers ?? 0)}
				/>
				<MetricCard
					description="Total invoice volume processed"
					icon={DollarSign}
					title="Global Processed Volume"
					value={
						isLoading
							? "..."
							: `$${((health?.globalRevenue ?? 0) / 100).toFixed(2)}`
					}
				/>
				<MetricCard
					description={`${health?.activeSessions ?? 0} Active Sessions`}
					icon={Activity}
					title="System Error Rate"
					value={isLoading ? "..." : (health?.errorRate ?? "0%")}
				/>
			</div>

			{/* Organic Acquisition & SEO Conversion Dashboard */}
			<div className="border-border/80 bg-card rounded-3xl border p-6 shadow-xs">
				<div className="flex items-center justify-between border-b pb-4">
					<div className="flex items-center gap-2">
						<TrendingUp className="text-primary h-5 w-5" />
						<h2 className="text-foreground text-lg font-bold">
							Acquisition Attribution & Paid Conversion Funnel
						</h2>
					</div>
					<span className="bg-primary/10 text-primary rounded-full px-3 py-1 text-xs font-semibold">
						{isAttrLoading ? "..." : `${attributionData?.conversionRatePercent ?? 0}% Conversion Rate`}
					</span>
				</div>

				<div className="mt-6 grid gap-4 sm:grid-cols-3">
					<div className="bg-muted/40 rounded-2xl p-4">
						<p className="text-muted-foreground text-xs">Total Attributed Signups</p>
						<p className="text-foreground mt-1 text-2xl font-extrabold">
							{isAttrLoading ? "..." : (attributionData?.totalSignups ?? 0)}
						</p>
					</div>
					<div className="bg-muted/40 rounded-2xl p-4">
						<p className="text-muted-foreground text-xs">Paid Subscriptions</p>
						<p className="text-foreground mt-1 text-2xl font-extrabold">
							{isAttrLoading ? "..." : (attributionData?.totalPaid ?? 0)}
						</p>
					</div>
					<div className="bg-muted/40 rounded-2xl p-4">
						<p className="text-muted-foreground text-xs">Free-to-Paid Conversion</p>
						<p className="text-foreground mt-1 text-2xl font-extrabold">
							{isAttrLoading ? "..." : `${attributionData?.conversionRatePercent ?? 0}%`}
						</p>
					</div>
				</div>

				{attributionData?.topSolutions && attributionData.topSolutions.length > 0 && (
					<div className="mt-6">
						<h3 className="text-muted-foreground text-xs font-semibold uppercase tracking-wider">
							Top Converting Programmatic Solution Pages
						</h3>
						<div className="mt-3 divide-y divide-border/60">
							{attributionData.topSolutions.map((sol) => (
								<div
									className="flex items-center justify-between py-2 text-xs"
									key={`${sol.feature}-${sol.vertical}`}
								>
									<div className="flex items-center gap-2">
										<span className="bg-background border border-border/80 rounded-md px-2 py-0.5 font-mono text-[11px]">
											/solutions/{sol.feature}/{sol.vertical}
										</span>
									</div>
									<div className="flex items-center gap-4 text-muted-foreground">
										<span>{sol.total} signups</span>
										<span className="text-emerald-500 font-semibold">{sol.paid} paid</span>
									</div>
								</div>
							))}
						</div>
					</div>
				)}
			</div>
		</div>
	);
}
