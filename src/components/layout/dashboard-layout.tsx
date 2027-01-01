"use client";

import {
	BellRing,
	BookImage,
	BookOpen,
	Building2,
	Check,
	CheckCircle2,
	ChevronDown,
	ChevronLeft,
	ChevronRight,
	ChevronsUpDown,
	CreditCard,
	FileCheck2,
	FileText,
	LayoutDashboard,
	LayoutTemplate,
	Lock,
	LogOut,
	Megaphone,
	Menu,
	MoreHorizontal,
	Package,
	Plus,
	Receipt,
	Repeat,
	Search,
	Settings,
	ShieldAlert,
	Sparkles,
	Truck,
	Users,
	Zap,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import type React from "react";
import { useEffect, useRef, useState } from "react";
import { GlobalCommandPalette } from "~/components/layout/global-command-palette";
import { ImpersonationBanner } from "~/components/layout/impersonation-banner";
import { NotificationsBell } from "~/components/layout/notifications-bell";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Input } from "~/components/ui/input";
import {
	Sheet,
	SheetContent,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "~/components/ui/sheet";
import {
	Tooltip,
	TooltipContent,
	TooltipProvider,
	TooltipTrigger,
} from "~/components/ui/tooltip";
import { ALLOWED_UNONBOARDED_ROUTES } from "~/config/routes";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";

interface DashboardLayoutProps {
	children: React.ReactNode;
	userRole?: "SUPER_ADMIN" | "USER";
	userName?: string;
	userEmail?: string;
}

export function DashboardLayout({
	children,
	userRole,
	userName,
	userEmail,
}: DashboardLayoutProps) {
	const pathname = usePathname();
	const [isCollapsed, setIsCollapsed] = useState(false);
	const [sidebarWidth, setSidebarWidth] = useState(264);
	const [isResizing, setIsResizing] = useState(false);
	const [collapsedCategories, setCollapsedCategories] = useState<
		Record<string, boolean>
	>({});
	const isResizingRef = useRef(false);
	const [mobileOpen, setMobileOpen] = useState(false);
	const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

	useEffect(() => {
		try {
			const savedWidth = localStorage.getItem("devcrm_sidebar_width");
			const savedCollapsed = localStorage.getItem("devcrm_sidebar_collapsed");
			if (savedWidth) {
				const parsed = Number(savedWidth);
				if (Number.isFinite(parsed) && parsed >= 200 && parsed <= 420) {
					setSidebarWidth(parsed);
				}
			}
			if (savedCollapsed === "true") {
				setIsCollapsed(true);
			}
		} catch {
			// Ignore storage errors
		}
	}, []);

	useEffect(() => {
		const handleMouseMove = (e: MouseEvent) => {
			if (!isResizingRef.current) return;
			const nextX = e.clientX;
			if (nextX < 120) {
				setIsCollapsed(true);
				try {
					localStorage.setItem("devcrm_sidebar_collapsed", "true");
				} catch {}
			} else {
				const clamped = Math.min(420, Math.max(200, nextX));
				setIsCollapsed(false);
				setSidebarWidth(clamped);
				try {
					localStorage.setItem("devcrm_sidebar_collapsed", "false");
					localStorage.setItem("devcrm_sidebar_width", String(clamped));
				} catch {}
			}
		};

		const handleMouseUp = () => {
			if (!isResizingRef.current) return;
			isResizingRef.current = false;
			setIsResizing(false);
			document.body.style.cursor = "";
			document.body.style.userSelect = "";
		};

		window.addEventListener("mousemove", handleMouseMove);
		window.addEventListener("mouseup", handleMouseUp);
		return () => {
			window.removeEventListener("mousemove", handleMouseMove);
			window.removeEventListener("mouseup", handleMouseUp);
		};
	}, []);

	const toggleCategory = (catId: string) => {
		setCollapsedCategories((prev) => ({ ...prev, [catId]: !prev[catId] }));
	};

	const {
		data: layoutData,
		isLoading,
		error: layoutError,
	} = api.dashboard.getLayoutData.useQuery();
	const { data: clientFlagsData } = api.config.getClientFlags.useQuery();
	const isSuperAdmin =
		layoutData?.user?.systemRole === "SUPER_ADMIN" ||
		userRole === "SUPER_ADMIN";

	if (
		!isLoading &&
		(layoutData?.maintenanceMode ||
			layoutError?.message?.includes("MAINTENANCE_MODE")) &&
		!isSuperAdmin &&
		typeof window !== "undefined"
	) {
		window.location.replace("/maintenance");
	}
	const canAdminTenant =
		layoutData?.tenantRole === "OWNER" || layoutData?.tenantRole === "ADMIN";
	const isOnboardingIncomplete =
		!isLoading && layoutData && !layoutData.onboardingComplete && !isSuperAdmin;
	const isAllowedUnonboardedRoute = ALLOWED_UNONBOARDED_ROUTES.some((route) =>
		pathname.startsWith(route),
	);

	const shouldBlockWholePage =
		isOnboardingIncomplete && !isAllowedUnonboardedRoute;
	const shouldShowTopWarning =
		isOnboardingIncomplete && isAllowedUnonboardedRoute;

	const displayUserName = layoutData?.user?.name || userName || "Alex Vance";
	const displayUserEmail =
		layoutData?.user?.email || userEmail || "alex@devcrm.io";
	const activeOrg = layoutData?.activeOrganization || {
		id: "default",
		name: "DevCRM HQ",
		slug: "hq",
		role: "OWNER",
		logoUrl: "/logo-indigo.svg",
	};
	const orgList = layoutData?.organizations || [activeOrg];
	const features = layoutData?.entitlements?.features;
	const runtimeFlags = clientFlagsData?.flags;
	const trialInfo = layoutData?.trialInfo;
	const planName = layoutData?.entitlements?.planName || "Free Starter";
	const isUpgraded = Boolean(
		trialInfo && !trialInfo.isTrialing && trialInfo.status === "ACTIVE",
	);
	const quotas = layoutData?.entitlements?.quotas;
	const usage = layoutData?.usage;

	const isAdminEnabled = (key: string) => {
		if (
			runtimeFlags &&
			typeof (runtimeFlags as Record<string, boolean | undefined>)[key] ===
				"boolean"
		) {
			return (runtimeFlags as Record<string, boolean>)[key];
		}
		return true;
	};

	const isPlanLocked = (key: string) => {
		if (isSuperAdmin) return false;
		if (features && key in features) {
			return (features as Record<string, boolean>)[key] === false;
		}
		return false;
	};

	type NavItem = {
		label: string;
		href: string;
		icon: React.ComponentType<{ className?: string }>;
		locked: boolean;
		featureKey?: string;
	};

	const navCategories: Array<{
		id: string;
		label: string;
		items: NavItem[];
	}> = [
		{
			id: "overview",
			label: "Overview",
			items: [
				{
					label: "Dashboard",
					href: "/dashboard",
					icon: LayoutDashboard,
					locked: false,
				},
			],
		},
		{
			id: "crm",
			label: "CRM & Sales",
			items: [
				...(isAdminEnabled("hasDeals")
					? [
							{
								label: "Deals",
								href: "/deals",
								icon: Building2,
								locked: isPlanLocked("hasDeals"),
								featureKey: "hasDeals",
							},
						]
					: []),
				...(isAdminEnabled("hasClients")
					? [
							{
								label: "Contacts",
								href: "/clients",
								icon: Users,
								locked: isPlanLocked("hasClients"),
								featureKey: "hasClients",
							},
						]
					: []),
				...(isAdminEnabled("hasTasks")
					? [
							{
								label: "Tasks",
								href: "/tasks",
								icon: CheckCircle2,
								locked: isPlanLocked("hasTasks"),
								featureKey: "hasTasks",
							},
						]
					: []),
				{
					label: "Reminders",
					href: "/reminders",
					icon: BellRing,
					locked: false,
				},
			],
		},
		{
			id: "billing",
			label: "Billing & Accounting",
			items: [
				{
					label: "Quotations",
					href: "/billing/quotes",
					icon: FileText,
					locked: isPlanLocked("hasQuotes"),
					featureKey: "hasQuotes",
				},
				...(isAdminEnabled("hasInvoicing")
					? [
							{
								label: "Invoices",
								href: "/billing/invoices",
								icon: CreditCard,
								locked: isPlanLocked("hasInvoicing"),
								featureKey: "hasInvoicing",
							},
							{
								label: "Proforma Invoices",
								href: "/billing/proforma",
								icon: FileCheck2,
								locked: isPlanLocked("hasInvoicing"),
								featureKey: "hasInvoicing",
							},
							{
								label: "Delivery Challans",
								href: "/billing/challans",
								icon: Truck,
								locked: isPlanLocked("hasInvoicing"),
								featureKey: "hasInvoicing",
							},
							{
								label: "Receipts & Payments",
								href: "/billing/payments",
								icon: Receipt,
								locked: isPlanLocked("hasInvoicing"),
								featureKey: "hasInvoicing",
							},
							{
								label: "Accounts & Party Ledger",
								href: "/billing/ledger",
								icon: BookOpen,
								locked: isPlanLocked("hasInvoicing"),
								featureKey: "hasInvoicing",
							},
							{
								label: "Format Builder",
								href: "/billing/formats",
								icon: LayoutTemplate,
								locked: isPlanLocked("hasInvoicing"),
								featureKey: "hasInvoicing",
							},
						]
					: []),
				...(isAdminEnabled("hasSubscriptions")
					? [
							{
								label: "Subscriptions",
								href: "/billing/subscriptions",
								icon: Repeat,
								locked: isPlanLocked("hasSubscriptions"),
								featureKey: "hasSubscriptions",
							},
						]
					: []),
			],
		},
		{
			id: "catalog",
			label: "Catalog & Growth",
			items: [
				...(isAdminEnabled("hasInventory")
					? [
							{
								label: "Inventory",
								href: "/inventory/products",
								icon: Package,
								locked: isPlanLocked("hasInventory"),
								featureKey: "hasInventory",
							},
							{
								label: "Catalogues",
								href: "/inventory/catalogues",
								icon: BookImage,
								locked: isPlanLocked("hasInventory"),
								featureKey: "hasInventory",
							},
						]
					: []),
				...(isAdminEnabled("hasMarketing")
					? [
							{
								label: "Ads & Campaigns",
								href: "/marketing/ads",
								icon: Megaphone,
								locked: isPlanLocked("hasMarketing"),
								featureKey: "hasMarketing",
							},
						]
					: []),
				...(isAdminEnabled("hasAutomations")
					? [
							{
								label: "Automations",
								href: "/automations",
								icon: Zap,
								locked: isPlanLocked("hasAutomations"),
								featureKey: "hasAutomations",
							},
						]
					: []),
			],
		},
		{
			id: "admin",
			label: "Administration",
			items: [
				...(canAdminTenant
					? [
							{
								label: "Tenant Admin",
								href: "/dashboard/admin",
								icon: ShieldAlert,
								locked: false,
							},
						]
					: []),
				...(!isUpgraded
					? [
							{
								label: "Upgrade",
								href: "/upgrade",
								icon: Sparkles,
								locked: false,
							},
						]
					: []),
				{
					label: "Settings",
					href: "/settings/profile",
					icon: Settings,
					locked: false,
				},
			],
		},
	].filter((cat) => cat.items.length > 0);

	// Primary tabs for mobile bottom navigation bar
	const mobileBottomTabs = [
		{ label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
		...(isAdminEnabled("hasDeals")
			? [{ label: "Deals", href: "/deals", icon: Building2 }]
			: []),
		...(isAdminEnabled("hasClients")
			? [{ label: "Contacts", href: "/clients", icon: Users }]
			: []),
		{ label: "Quotations", href: "/billing/quotes", icon: FileText },
		...(isAdminEnabled("hasInvoicing") || isAdminEnabled("hasQuotes")
			? [{ label: "Invoices", href: "/billing/invoices", icon: CreditCard }]
			: []),
	];

	const sidebarContent = (collapsed: boolean) => (
		<div className="flex h-full flex-col justify-between p-3">
			<div className="flex min-h-0 flex-1 flex-col gap-4">
				{/* Brand & Organization Switcher */}
				<div className="border-border/60 border-b pb-3">
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<button
								className={cn(
									"hover:bg-accent/60 focus:ring-primary/40 flex w-full items-center gap-3 rounded-xl p-2 text-left transition-all focus:ring-2 focus:outline-none",
									collapsed && "justify-center p-1.5",
								)}
								type="button"
							>
								<div className="bg-card border-border/80 ring-border/50 flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border p-0.5 shadow-xs ring-1">
									{activeOrg.logoUrl ? (
										// biome-ignore lint/performance/noImgElement: user organization logo
										<img
											alt={activeOrg.name}
											className="h-full w-full object-contain"
											src={activeOrg.logoUrl}
										/>
									) : (
										// biome-ignore lint/performance/noImgElement: default platform branding logo
										<img
											alt="DevCRM"
											className="h-full w-full object-contain"
											src="/logo-indigo.svg"
										/>
									)}
								</div>
								{!collapsed && (
									<div className="flex min-w-0 flex-1 items-center justify-between">
										<div className="flex flex-col truncate">
											<span className="text-foreground truncate text-sm font-semibold">
												{activeOrg.name}
											</span>
											<span className="text-muted-foreground truncate text-xs">
												{isSuperAdmin ? "Super Admin" : "Active Workspace"}
											</span>
										</div>
										<ChevronsUpDown className="text-muted-foreground h-4 w-4 shrink-0" />
									</div>
								)}
							</button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align="start" className="w-56 p-2">
							<DropdownMenuLabel className="text-muted-foreground text-xs">
								Switch Organization
							</DropdownMenuLabel>
							{orgList.map((org) => (
								<DropdownMenuItem
									className="flex items-center justify-between py-2 text-sm"
									key={org.id}
								>
									<span className="truncate">{org.name}</span>
									{org.id === activeOrg.id && (
										<Check className="text-primary h-4 w-4" />
									)}
								</DropdownMenuItem>
							))}
							<DropdownMenuSeparator />
							<DropdownMenuItem asChild>
								<Link className="text-xs" href="/settings/organization">
									Manage Organizations
								</Link>
							</DropdownMenuItem>
						</DropdownMenuContent>
					</DropdownMenu>
				</div>

				{/* Quick Action Button */}
				{!collapsed ? (
					<Link className="w-full" href="/deals">
						<Button
							className="border-primary/25 bg-primary/10 text-primary hover:bg-primary/15 w-full justify-start gap-2 font-semibold"
							size="sm"
							variant="outline"
						>
							<Plus className="h-4 w-4" />
							<span>New Pipeline Deal</span>
						</Button>
					</Link>
				) : (
					<Tooltip>
						<TooltipTrigger asChild>
							<Link className="mx-auto" href="/deals">
								<Button
									className="border-primary/25 bg-primary/10 text-primary hover:bg-primary/15 h-9 w-9"
									size="icon"
									variant="outline"
								>
									<Plus className="h-4 w-4" />
								</Button>
							</Link>
						</TooltipTrigger>
						<TooltipContent side="right">New Pipeline Deal</TooltipContent>
					</Tooltip>
				)}

				{/* Navigation Items (Categorized & Collapsible) */}
				<nav className="flex flex-1 flex-col gap-3 overflow-y-auto pr-0.5">
					{navCategories.map((cat, idx) => {
						const isCatCollapsed = Boolean(collapsedCategories[cat.id]);
						return (
							<div className="flex flex-col gap-1" key={cat.id}>
								{collapsed ? (
									idx > 0 && (
										<div className="border-border/50 mx-2 my-1 border-t" />
									)
								) : (
									<button
										className="text-muted-foreground hover:text-foreground flex w-full items-center justify-between px-2.5 py-1 text-[11px] font-semibold tracking-wider uppercase transition-colors"
										onClick={() => toggleCategory(cat.id)}
										type="button"
									>
										<span className="truncate">{cat.label}</span>
										{isCatCollapsed ? (
											<ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" />
										) : (
											<ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" />
										)}
									</button>
								)}

								{(collapsed || !isCatCollapsed) &&
									cat.items.map((item) => {
										const Icon = item.icon;
										const targetHref = item.locked
											? `/upgrade?feature=${item.featureKey ?? ""}`
											: item.href;
										const isActive =
											!item.locked &&
											(pathname === item.href ||
												(item.href !== "/dashboard" &&
													pathname.startsWith(item.href)));

										if (collapsed) {
											return (
												<Tooltip key={item.href}>
													<TooltipTrigger asChild>
														<Link
															className={cn(
																"mx-auto flex h-10 w-10 items-center justify-center rounded-xl transition-all",
																isActive
																	? "bg-primary text-primary-foreground shadow-sm"
																	: "text-muted-foreground hover:bg-accent/80 hover:text-foreground",
															)}
															href={targetHref}
														>
															{item.locked ? (
																<Lock className="h-4 w-4 text-amber-500" />
															) : (
																<Icon className="h-4 w-4" />
															)}
														</Link>
													</TooltipTrigger>
													<TooltipContent side="right">
														{item.label}
														{item.locked ? " (Pro)" : ""}
													</TooltipContent>
												</Tooltip>
											);
										}

										return (
											<Link
												className={cn(
													"flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-all",
													isActive
														? "bg-primary/15 text-primary font-semibold shadow-2xs"
														: "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
												)}
												href={targetHref}
												key={item.href}
												onClick={() => setMobileOpen(false)}
											>
												<span className="flex min-w-0 items-center gap-3">
													<Icon
														className={cn(
															"h-4 w-4 shrink-0",
															isActive
																? "text-primary"
																: "text-muted-foreground",
														)}
													/>
													<span className="truncate">{item.label}</span>
												</span>
												{item.locked && (
													<span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-600 dark:text-amber-400">
														<Lock className="h-2.5 w-2.5" />
														PRO
													</span>
												)}
											</Link>
										);
									})}
							</div>
						);
					})}
				</nav>
			</div>

			{/* Footer / Limits (when upgraded) or 3-Day Trial Upgrade Banner */}
			<div className="border-border/60 flex flex-col gap-2 border-t pt-3">
				{!collapsed ? (
					isUpgraded ? (
						<Link
							className="border-border/70 bg-card/60 hover:bg-accent/40 block rounded-xl border p-3 transition-colors"
							href="/settings/billing"
						>
							<div className="flex items-center justify-between">
								<span className="text-foreground truncate text-xs font-semibold">
									{planName}
								</span>
								<Badge className="font-mono text-[10px]" variant="success">
									Active
								</Badge>
							</div>
							<div className="mt-2.5 space-y-2">
								{[
									{
										label: "Seats",
										used: usage?.users ?? 1,
										limit: quotas?.maxUsers ?? 5,
									},
									{
										label: "Contacts",
										used: usage?.contacts ?? 0,
										limit: quotas?.maxContacts ?? 1000,
									},
									{
										label: "Invoices/mo",
										used: usage?.invoicesThisMonth ?? 0,
										limit: quotas?.maxInvoicesPerMonth ?? 100,
									},
								].map((item) => {
									const isUnlimited = item.limit < 0 || item.limit >= 999_999;
									const pct = isUnlimited
										? 20
										: item.limit > 0
											? Math.min(
													100,
													Math.round((item.used / item.limit) * 100),
												)
											: 100;
									const barColor =
										!isUnlimited && pct >= 90
											? "bg-red-500"
											: !isUnlimited && pct >= 70
												? "bg-amber-500"
												: "bg-emerald-500";
									return (
										<div className="space-y-1" key={item.label}>
											<div className="flex items-center justify-between text-[10px]">
												<span className="text-muted-foreground">
													{item.label}
												</span>
												<span className="text-foreground font-mono font-medium">
													{item.used}/
													{isUnlimited ? "∞" : item.limit.toLocaleString()}
												</span>
											</div>
											<div className="bg-muted h-1.5 w-full overflow-hidden rounded-full">
												<div
													className={cn(
														"h-full rounded-full transition-all",
														barColor,
													)}
													style={{ width: `${Math.max(4, pct)}%` }}
												/>
											</div>
										</div>
									);
								})}
							</div>
						</Link>
					) : (
						<Link
							className="border-primary/25 bg-primary/5 hover:bg-primary/10 block rounded-xl border p-3 transition-colors"
							href="/upgrade"
						>
							<div className="flex items-center justify-between">
								<span className="text-foreground text-xs font-semibold">
									{trialInfo?.isTrialing ? "3-Day Free Trial" : planName}
								</span>
								<Badge
									className="font-mono text-[10px]"
									variant={trialInfo?.isTrialing ? "warning" : "secondary"}
								>
									{trialInfo?.isTrialing
										? `${trialInfo.daysLeft}d left`
										: "Active"}
								</Badge>
							</div>
							<p className="text-muted-foreground mt-1 text-[11px]">
								{trialInfo?.isTrialing
									? "Upgrade anytime to keep full limits"
									: "Unlock Pro automations & higher quotas"}
							</p>
							<span className="text-primary mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold">
								<Sparkles className="h-3 w-3" />
								Upgrade Plan
							</span>
						</Link>
					)
				) : null}

				<div className="flex items-center justify-between pt-1">
					<Button
						className={cn(
							"text-muted-foreground hover:text-foreground",
							collapsed && "mx-auto",
						)}
						onClick={() => {
							const next = !isCollapsed;
							setIsCollapsed(next);
							try {
								localStorage.setItem("devcrm_sidebar_collapsed", String(next));
							} catch {}
						}}
						size="icon"
						title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
						type="button"
						variant="ghost"
					>
						{isCollapsed ? (
							<ChevronRight className="h-4 w-4" />
						) : (
							<ChevronLeft className="h-4 w-4" />
						)}
					</Button>

					{!collapsed && (
						<Button
							className="text-muted-foreground hover:text-destructive"
							onClick={() => signOut({ callbackUrl: "/login" })}
							size="icon"
							title="Sign out"
							type="button"
							variant="ghost"
						>
							<LogOut className="h-4 w-4" />
						</Button>
					)}
				</div>
			</div>
		</div>
	);

	return (
		<TooltipProvider delayDuration={150}>
			<div className="bg-background text-foreground selection:bg-primary/20 selection:text-primary flex min-h-dvh flex-col md:flex-row">
				{/* Desktop Sidebar (Collapsible & Draggable) */}
				<aside
					className={cn(
						"border-border/70 bg-card/85 relative z-40 hidden shrink-0 flex-col border-r backdrop-blur-md md:sticky md:top-0 md:flex md:h-dvh",
						!isResizing && "transition-[width] duration-200",
					)}
					style={{ width: isCollapsed ? 72 : sidebarWidth }}
				>
					{sidebarContent(isCollapsed)}
					{/* Draggable Resize Handle */}
					<hr
						aria-label="Resize sidebar"
						aria-orientation="vertical"
						className="hover:bg-primary/40 active:bg-primary/60 absolute top-0 right-0 z-50 m-0 h-full w-1.5 cursor-col-resize border-0 transition-colors"
						onDoubleClick={() => {
							setIsCollapsed(false);
							setSidebarWidth(264);
							try {
								localStorage.setItem("devcrm_sidebar_collapsed", "false");
								localStorage.setItem("devcrm_sidebar_width", "264");
							} catch {}
						}}
						onMouseDown={(e) => {
							e.preventDefault();
							isResizingRef.current = true;
							setIsResizing(true);
							document.body.style.cursor = "col-resize";
							document.body.style.userSelect = "none";
						}}
						title="Drag to resize sidebar (double-click to reset)"
					/>
				</aside>

				{/* Main Content Area */}
				<div className="flex min-w-0 flex-1 flex-col">
					{layoutData?.impersonatedOrgId && (
						<ImpersonationBanner
							impersonatedOrgId={layoutData.impersonatedOrgId}
							impersonatedOrgName={layoutData.impersonatedOrgName}
						/>
					)}
					{/* Top Sticky Header */}
					<header className="border-border/70 bg-background/85 sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b px-4 backdrop-blur-md md:px-6">
						<div className="flex items-center gap-3">
							{/* Mobile Drawer Trigger (min 44px tap target) */}
							<Sheet onOpenChange={setMobileOpen} open={mobileOpen}>
								<SheetTrigger asChild>
									<Button
										className="h-11 w-11 p-0 md:hidden"
										size="icon"
										variant="ghost"
									>
										<Menu className="h-5 w-5" />
										<span className="sr-only">Toggle navigation drawer</span>
									</Button>
								</SheetTrigger>
								<SheetContent className="w-72 p-0" side="left">
									<SheetHeader className="sr-only">
										<SheetTitle>Navigation Menu</SheetTitle>
									</SheetHeader>
									{sidebarContent(false)}
								</SheetContent>
							</Sheet>

							{/* Quick Search Trigger */}
							<button
								className="border-border/70 bg-card/70 text-muted-foreground hover:bg-card hover:border-primary/40 focus:ring-primary/20 relative flex h-10 w-52 max-w-md items-center justify-between rounded-xl border px-3 text-xs transition-all focus:ring-2 focus:outline-none sm:w-80 sm:text-sm"
								onClick={() => setCommandPaletteOpen(true)}
								type="button"
							>
								<div className="flex items-center gap-2 truncate">
									<Search className="text-muted-foreground h-4 w-4 shrink-0" />
									<span className="truncate">
										Search deals, clients, invoices...
									</span>
								</div>
								<kbd className="border-border/80 bg-accent text-muted-foreground hidden shrink-0 items-center gap-0.5 rounded border px-1.5 py-0.5 font-mono text-[10px] sm:inline-flex">
									⌘K
								</kbd>
							</button>
						</div>

						{/* Trailing Controls & User Menu */}
						<div className="flex items-center gap-2 sm:gap-3">
							<Link href="/deals">
								<Button
									className="bg-primary text-primary-foreground hover:bg-primary/90 hidden gap-1.5 text-xs font-semibold shadow-xs sm:inline-flex"
									size="sm"
								>
									<Plus className="h-3.5 w-3.5" />
									<span>New Deal</span>
								</Button>
							</Link>

							<NotificationsBell />

							{/* User Account Dropdown */}
							<DropdownMenu>
								<DropdownMenuTrigger asChild>
									<button
										className="ring-primary/20 hover:ring-primary/40 flex h-11 w-11 items-center justify-center rounded-full p-0.5 ring-2 transition-all focus:outline-none sm:h-9 sm:w-9"
										type="button"
									>
										<div className="bg-primary/15 text-primary flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold">
											{displayUserName.slice(0, 2).toUpperCase()}
										</div>
									</button>
								</DropdownMenuTrigger>
								<DropdownMenuContent align="end" className="w-56 p-2">
									<div className="flex flex-col px-2 py-1.5">
										<span className="text-foreground text-sm font-semibold">
											{displayUserName}
										</span>
										<span className="text-muted-foreground truncate text-xs">
											{displayUserEmail}
										</span>
										<Badge
											className="mt-1.5 w-fit text-[10px]"
											variant={isSuperAdmin ? "destructive" : "secondary"}
										>
											{isSuperAdmin ? "Super Admin" : "Tenant Member"}
										</Badge>
									</div>
									<DropdownMenuSeparator />
									<div className="px-2 py-1.5">
										<Link
											className="border-primary/25 bg-primary/5 hover:bg-primary/10 flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs transition-colors"
											href="/upgrade"
										>
											<div>
												<p className="text-foreground font-semibold">
													{trialInfo?.isTrialing
														? "3-Day Free Trial"
														: planName}
												</p>
												<p className="text-muted-foreground text-[10px]">
													{trialInfo?.isTrialing
														? `${trialInfo.daysLeft} day(s) remaining`
														: "View limits & upgrade"}
												</p>
											</div>
											<Sparkles className="text-primary h-3.5 w-3.5 shrink-0" />
										</Link>
									</div>
									<DropdownMenuSeparator />
									<DropdownMenuItem asChild>
										<Link
											className="cursor-pointer text-xs"
											href="/settings/profile"
										>
											My Profile
										</Link>
									</DropdownMenuItem>
									<DropdownMenuItem asChild>
										<Link
											className="cursor-pointer text-xs"
											href="/settings/organization"
										>
											Organization Settings
										</Link>
									</DropdownMenuItem>
									{isSuperAdmin && (
										<DropdownMenuItem asChild>
											<Link
												className="text-destructive cursor-pointer text-xs font-medium"
												href="/superadmin"
											>
												Super Admin Center
											</Link>
										</DropdownMenuItem>
									)}
									<DropdownMenuSeparator />
									<DropdownMenuItem
										className="text-destructive cursor-pointer text-xs"
										onClick={() => signOut({ callbackUrl: "/login" })}
									>
										<LogOut className="mr-2 h-3.5 w-3.5" />
										Sign Out
									</DropdownMenuItem>
								</DropdownMenuContent>
							</DropdownMenu>
						</div>
					</header>

					{/* Main View Canvas (Bottom padded on mobile for bottom bar) */}
					<main className="bg-background flex-1 overflow-x-hidden p-4 pb-24 sm:p-6 sm:pb-24 md:p-8 md:pb-8">
						{/* Global Dynamic Announcement Banner */}
						{clientFlagsData?.announcementBanner && (
							<div
								className={cn(
									"mb-6 flex items-center justify-between gap-4 rounded-2xl border px-4 py-3 text-xs font-medium shadow-xs sm:text-sm",
									clientFlagsData.announcementBanner.variant === "warning"
										? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200"
										: "border-primary/30 bg-primary/10 text-foreground",
								)}
								role="status"
							>
								<span>{clientFlagsData.announcementBanner.message}</span>
							</div>
						)}

						{/* Top Warning Banner for Dashboard & Profile when onboarding is incomplete */}
						{shouldShowTopWarning && (
							<div
								className="border-destructive/40 bg-destructive/10 text-foreground ring-destructive/20 mb-6 flex flex-col items-start justify-between gap-4 rounded-2xl border p-4 shadow-sm ring-1 sm:flex-row sm:items-center sm:p-5"
								role="alert"
							>
								<div className="flex items-start gap-3 sm:items-center">
									<div className="bg-destructive text-destructive-foreground flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-xs">
										<ShieldAlert className="h-5 w-5" />
									</div>
									<div>
										<h3 className="text-destructive text-sm font-semibold tracking-tight sm:text-base">
											Onboarding Incomplete — Features Restricted
										</h3>
										<p className="text-muted-foreground text-xs sm:text-sm">
											Please complete your organization onboarding to unlock
											full access to deals, clients, billing, inventory, and
											automations.
										</p>
									</div>
								</div>
								<Link className="w-full shrink-0 sm:w-auto" href="/onboarding">
									<Button
										className="min-h-[44px] w-full px-5 font-semibold shadow-xs sm:min-h-[38px] sm:w-auto"
										size="sm"
										variant="destructive"
									>
										Complete Onboarding
									</Button>
								</Link>
							</div>
						)}

						{/* Full-Page Blocker Overlay for All Other Routes */}
						{shouldBlockWholePage ? (
							<div className="bg-background/80 fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md">
								<div className="border-destructive/40 bg-card flex w-full max-w-md flex-col items-center rounded-2xl border p-6 text-center shadow-2xl sm:p-8">
									<div className="bg-destructive/15 text-destructive ring-destructive/10 mb-4 flex h-14 w-14 items-center justify-center rounded-2xl ring-8">
										<ShieldAlert className="h-7 w-7" />
									</div>
									<h2 className="text-foreground mb-2 text-xl font-bold tracking-tight">
										Feature Blocked
									</h2>
									<p className="text-muted-foreground mb-6 text-sm">
										This feature is locked. You need to complete your
										organization onboarding before accessing this section.
									</p>
									<div className="flex w-full flex-col gap-3">
										<Link className="w-full" href="/onboarding">
											<Button
												className="min-h-[44px] w-full font-semibold"
												size="lg"
												variant="destructive"
											>
												Complete Onboarding
											</Button>
										</Link>
										<Link className="w-full" href="/dashboard">
											<Button
												className="min-h-[44px] w-full"
												size="lg"
												variant="outline"
											>
												Back to Dashboard
											</Button>
										</Link>
									</div>
								</div>
							</div>
						) : null}

						<div
							className={
								shouldBlockWholePage
									? "pointer-events-none opacity-15 select-none"
									: ""
							}
						>
							{children}
						</div>
					</main>

					{/* Global Cmd+K Command Palette */}
					<GlobalCommandPalette
						onOpenChange={setCommandPaletteOpen}
						open={commandPaletteOpen}
					/>

					{/* Mobile Fixed Bottom Navigation Bar */}
					<nav className="border-border/80 bg-background/95 fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t px-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] shadow-lg backdrop-blur-lg md:hidden">
						{mobileBottomTabs.map((tab) => {
							const Icon = tab.icon;
							const isActive =
								pathname === tab.href ||
								(tab.href !== "/dashboard" && pathname.startsWith(tab.href));

							return (
								<Link
									className={cn(
										"flex min-h-[44px] flex-1 flex-col items-center justify-center py-1 text-xs transition-colors",
										isActive
											? "text-primary font-semibold"
											: "text-muted-foreground hover:text-foreground",
									)}
									href={tab.href}
									key={tab.href}
								>
									<Icon
										className={cn(
											"mb-0.5 h-5 w-5",
											isActive ? "text-primary" : "text-muted-foreground",
										)}
									/>
									<span className="text-[10px] tracking-tight">
										{tab.label}
									</span>
								</Link>
							);
						})}
						{/* More button to open drawer */}
						<button
							className="text-muted-foreground hover:text-foreground flex min-h-[44px] flex-1 flex-col items-center justify-center py-1 text-xs"
							onClick={() => setMobileOpen(true)}
							type="button"
						>
							<MoreHorizontal className="mb-0.5 h-5 w-5" />
							<span className="text-[10px] tracking-tight">More</span>
						</button>
					</nav>
				</div>
			</div>
		</TooltipProvider>
	);
}
