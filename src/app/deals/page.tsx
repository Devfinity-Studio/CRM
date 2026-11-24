"use client";

import dynamic from "next/dynamic";
import { DashboardLayout } from "~/components/layout/dashboard-layout";
import { Skeleton } from "~/components/ui/skeleton";

const DealsBoardView = dynamic(
	() => import("~/features/deals/DealsBoardView"),
	{
		loading: () => (
			<div className="mx-auto flex max-w-[1700px] flex-col gap-6 pb-8">
				<Skeleton className="h-44 w-full rounded-3xl" />
				<Skeleton className="h-[580px] w-full rounded-3xl" />
			</div>
		),
		ssr: false,
	},
);

export default function DealsPage() {
	return (
		<DashboardLayout>
			<DealsBoardView />
		</DashboardLayout>
	);
}
