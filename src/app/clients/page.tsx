"use client";

import dynamic from "next/dynamic";
import { DashboardLayout } from "~/components/layout/dashboard-layout";
import { Skeleton } from "~/components/ui/skeleton";

const ClientsListView = dynamic(
	() => import("~/features/clients/ClientsListView"),
	{
		loading: () => (
			<div className="mx-auto flex max-w-[1600px] flex-col gap-6 pb-8">
				<Skeleton className="h-36 w-full rounded-3xl" />
				<Skeleton className="h-16 w-full rounded-2xl" />
				<Skeleton className="h-96 w-full rounded-2xl" />
			</div>
		),
		ssr: false,
	},
);

export default function ContactsPage() {
	return (
		<DashboardLayout>
			<ClientsListView />
		</DashboardLayout>
	);
}
