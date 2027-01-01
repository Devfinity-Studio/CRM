"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type React from "react";
import { DashboardLayout } from "~/components/layout/dashboard-layout";
import { cn } from "~/lib/utils";

const sidebarNavItems = [
	{
		title: "Profile",
		href: "/settings/profile",
	},
	{
		title: "Subscription & Plans",
		href: "/settings/billing",
	},
	{
		title: "Security",
		href: "/settings/security",
	},
	{
		title: "Organization",
		href: "/settings/organization",
	},
	{
		title: "Branding",
		href: "/settings/branding",
	},
	{
		title: "Format Builder",
		href: "/billing/formats",
	},
	{
		title: "API Keys",
		href: "/settings/api-keys",
	},
	{
		title: "Webhooks",
		href: "/settings/webhooks",
	},
	{
		title: "Payment Gateways",
		href: "/settings/payments",
	},
];

interface SettingsLayoutProps {
	children: React.ReactNode;
}

export default function SettingsLayout({ children }: SettingsLayoutProps) {
	const pathname = usePathname();

	return (
		<DashboardLayout>
			<div className="mx-auto flex max-w-[1400px] flex-col gap-6 p-4 pb-16 sm:p-6 lg:p-8">
				<div className="space-y-1">
					<div className="flex items-center gap-2">
						<span className="border-primary/20 bg-primary/10 text-primary rounded-full border px-2.5 py-0.5 text-xs font-semibold">
							Preferences
						</span>
						<span className="text-muted-foreground text-xs">
							Account & Workspace Configuration
						</span>
					</div>
					<h1 className="text-foreground text-2xl font-bold tracking-tight sm:text-3xl">
						Settings
					</h1>
					<p className="text-muted-foreground text-xs sm:text-sm">
						Manage your personal profile, credentials, security, branding rules,
						and developer integrations.
					</p>
				</div>

				<div className="bg-border/70 h-px w-full shrink-0" />

				<div className="flex flex-col gap-8 lg:flex-row lg:gap-10">
					{/* Sidebar Navigation */}
					<aside className="w-full shrink-0 lg:w-56">
						<nav className="no-scrollbar flex space-x-1.5 overflow-x-auto pb-2 lg:flex-col lg:space-y-1 lg:space-x-0 lg:pb-0">
							{sidebarNavItems.map((item) => (
								<Link
									className={cn(
										"focus-visible:ring-ring inline-flex min-h-[44px] items-center justify-start rounded-xl px-4 py-2 text-xs font-medium whitespace-nowrap transition-all focus-visible:ring-1 focus-visible:outline-none sm:min-h-9 sm:text-sm",
										pathname === item.href
											? "bg-primary text-primary-foreground font-semibold shadow-xs"
											: "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
									)}
									href={item.href}
									key={item.href}
								>
									{item.title}
								</Link>
							))}
						</nav>
					</aside>

					<div className="max-w-4xl flex-1">{children}</div>
				</div>
			</div>
		</DashboardLayout>
	);
}
