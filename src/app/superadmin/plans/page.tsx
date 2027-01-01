"use client";

import {
	Check,
	Edit,
	Eye,
	EyeOff,
	Gem,
	GitMerge,
	Layers,
	LayoutTemplate,
	Loader2,
	Lock,
	Plus,
	RefreshCw,
	Shield,
	Sparkles,
	Trash2,
	Unlock,
	X,
} from "lucide-react";
import type React from "react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { formatPlanPrice } from "~/lib/geo-currency";
import { api } from "~/trpc/react";

export default function PlansPage() {
	const utils = api.useUtils();
	const { data: plans, isLoading } = api.superadmin.getPlans.useQuery();
	const { data: systemConfigs } = api.superadmin.getSystemConfigs.useQuery();
	const platformCurrency = (
		(systemConfigs?.find((c) => c.key === "billing.default_platform_currency")
			?.value as string | undefined) || "INR"
	).toUpperCase();

	const [dialogOpen, setDialogOpen] = useState(false);
	const [editingPlan, setEditingPlan] = useState<any>(null);
	const [deleteTarget, setDeleteTarget] = useState<{
		id: string;
		name: string;
		priceMonthly: number;
		activeTenantsCount: number;
		activeUsersCount: number;
	} | null>(null);
	const [replacementPlanId, setReplacementPlanId] = useState<string>("");

	// Form states
	const [name, setName] = useState("");
	const [code, setCode] = useState("");
	const [description, setDescription] = useState("");
	const [priceMonthly, setPriceMonthly] = useState(29);
	const [priceYearly, setPriceYearly] = useState(290);
	const [maxUsers, setMaxUsers] = useState(5);
	const [maxAdminSeats, setMaxAdminSeats] = useState(1);
	const [maxMemberSeats, setMaxMemberSeats] = useState(4);
	const [maxContacts, setMaxContacts] = useState(1000);
	const [maxInvoices, setMaxInvoices] = useState(100);
	const [maxAutomations, setMaxAutomations] = useState(500);
	const [maxStorageMb, setMaxStorageMb] = useState(1024);

	// Features
	const [hasDeals, setHasDeals] = useState(true);
	const [hasTasks, setHasTasks] = useState(true);
	const [hasInventory, setHasInventory] = useState(true);
	const [hasSubscriptions, setHasSubscriptions] = useState(true);
	const [hasAutomations, setHasAutomations] = useState(true);
	const [hasCustomDomains, setHasCustomDomains] = useState(false);
	const [hasDataExport, setHasDataExport] = useState(false);
	const [hasWebhooks, setHasWebhooks] = useState(false);
	const [hasApiKeys, setHasApiKeys] = useState(true);
	const [hasQuotes, setHasQuotes] = useState(true);
	const [hasOnlinePayments, setHasOnlinePayments] = useState(true);

	const createMutation = api.superadmin.createPlan.useMutation({
		onSuccess: () => {
			toast.success("Plan created successfully");
			utils.superadmin.getPlans.invalidate();
			setDialogOpen(false);
			resetForm();
		},
		onError: (err) => toast.error(err.message),
	});

	const updateMutation = api.superadmin.updatePlan.useMutation({
		onSuccess: () => {
			toast.success("Plan updated successfully");
			utils.superadmin.getPlans.invalidate();
			setDialogOpen(false);
			resetForm();
		},
		onError: (err) => toast.error(err.message),
	});

	type SyncSide = "superadmin" | "dodo" | "razorpay";
	const [syncModalOpen, setSyncModalOpen] = useState(false);
	const [syncDecisions, setSyncDecisions] = useState<
		Record<string, { source: SyncSide | "skip"; targets: SyncSide[] }>
	>({});

	const syncDiffQuery = api.superadmin.getGatewaySyncDiff.useQuery(undefined, {
		enabled: syncModalOpen,
	});

	useEffect(() => {
		if (!syncDiffQuery.data?.rows) return;
		const next: Record<
			string,
			{ source: SyncSide | "skip"; targets: SyncSide[] }
		> = {};
		for (const r of syncDiffQuery.data.rows) {
			if (r.inSync) {
				next[r.key] = { source: "skip", targets: [] };
			} else if (r.superadmin) {
				const targets: SyncSide[] = [];
				if (
					!r.dodo ||
					r.dodo.name !== r.superadmin.name ||
					r.dodo.priceMonthly !== r.superadmin.priceMonthly
				) {
					targets.push("dodo");
				}
				if (
					!r.razorpay ||
					r.razorpay.name !== r.superadmin.name ||
					r.razorpay.priceMonthly !== r.superadmin.priceMonthly
				) {
					targets.push("razorpay");
				}
				next[r.key] = {
					source: targets.length > 0 ? "superadmin" : "skip",
					targets,
				};
			} else if (r.dodo) {
				next[r.key] = {
					source: "dodo",
					targets: ["superadmin", "razorpay"],
				};
			} else if (r.razorpay) {
				next[r.key] = {
					source: "razorpay",
					targets: ["superadmin", "dodo"],
				};
			}
		}
		setSyncDecisions(next);
	}, [syncDiffQuery.data]);

	const applySyncMutation = api.superadmin.applyGatewaySync.useMutation({
		onSuccess: (res) => {
			toast.success(
				`Synced ${res.appliedCount} plan(s) across selected targets`,
			);
			setSyncModalOpen(false);
			void utils.superadmin.getPlans.invalidate();
			void utils.superadmin.getGatewaySyncDiff.invalidate();
		},
		onError: (err) => toast.error(err.message || "Selective sync failed"),
	});

	const syncDodoMutation = api.superadmin.syncDodoPlans.useMutation({
		onSuccess: (res) => {
			toast.success(
				`3-Way Sync Complete: ${res.importedCount} imported, ${res.pushedCount} pushed (${res.totalDodoProducts} Dodo, ${res.totalRazorpayPlans} Razorpay)`,
			);
			utils.superadmin.getPlans.invalidate();
		},
		onError: (err) => toast.error(err.message || "Gateway sync failed"),
	});

	const templateLocksQuery = api.superadmin.getTemplateLocks.useQuery();
	const updateTemplateLockMutation =
		api.superadmin.updateTemplateLock.useMutation({
			onSuccess: () => {
				toast.success("Template store permissions updated");
				void utils.superadmin.getTemplateLocks.invalidate();
			},
			onError: (err) => toast.error(err.message),
		});

	const toggleVisibilityMutation = api.superadmin.updatePlan.useMutation({
		onSuccess: (updated) => {
			toast.success(
				updated?.isActive
					? "Plan is now visible & active"
					: "Plan hidden from public pricing & tenants",
			);
			utils.superadmin.getPlans.invalidate();
		},
		onError: (err) => toast.error(err.message || "Failed to update visibility"),
	});

	const deletePlanMutation = api.superadmin.deletePlan.useMutation({
		onSuccess: (res) => {
			toast.success(
				res.migratedToPlanName
					? `Migrated tenants to ${res.migratedToPlanName} and deleted plan`
					: "Plan deleted",
			);
			utils.superadmin.getPlans.invalidate();
			setDeleteTarget(null);
			setReplacementPlanId("");
		},
		onError: (err) => toast.error(err.message || "Failed to delete plan"),
	});

	const resetForm = () => {
		setEditingPlan(null);
		setName("");
		setCode("");
		setDescription("");
		setPriceMonthly(29);
		setPriceYearly(290);
		setMaxUsers(5);
		setMaxAdminSeats(1);
		setMaxMemberSeats(4);
		setMaxContacts(1000);
		setMaxInvoices(100);
		setMaxAutomations(500);
		setMaxStorageMb(1024);
		setHasDeals(true);
		setHasTasks(true);
		setHasInventory(true);
		setHasSubscriptions(true);
		setHasAutomations(true);
		setHasCustomDomains(false);
		setHasDataExport(false);
		setHasWebhooks(false);
		setHasApiKeys(true);
		setHasQuotes(true);
		setHasOnlinePayments(true);
	};

	const handleEdit = (plan: any) => {
		setEditingPlan(plan);
		setName(plan.name);
		setCode(plan.code);
		setDescription(plan.description || "");
		setPriceMonthly(plan.priceMonthly);
		setPriceYearly(plan.priceYearly);
		const admins = plan.maxAdminSeats ?? 1;
		const members =
			plan.maxMemberSeats ?? Math.max(0, (plan.maxUsers ?? 5) - admins);
		setMaxAdminSeats(admins);
		setMaxMemberSeats(members);
		setMaxUsers(admins + members);
		setMaxContacts(plan.maxContacts);
		setMaxInvoices(plan.maxInvoicesPerMonth || 100);
		setMaxAutomations(plan.maxAutomationsPerMonth || 500);
		setMaxStorageMb(plan.maxStorageMb || 1024);
		setHasDeals(plan.hasDeals ?? true);
		setHasTasks(plan.hasTasks ?? true);
		setHasInventory(plan.hasInventory ?? true);
		setHasSubscriptions(plan.hasSubscriptions ?? true);
		setHasAutomations(plan.hasAutomations ?? true);
		setHasCustomDomains(plan.hasCustomDomains ?? false);
		setHasDataExport(plan.hasDataExport ?? false);
		setHasWebhooks(plan.hasWebhooks ?? false);
		setHasApiKeys(plan.hasApiKeys ?? true);
		setHasQuotes(plan.hasQuotes ?? true);
		setHasOnlinePayments(plan.online_invoice_payments ?? true);
		setDialogOpen(true);
	};

	const handleSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		const totalUsers = maxAdminSeats + maxMemberSeats;
		if (editingPlan) {
			updateMutation.mutate({
				id: editingPlan.id,
				name,
				description,
				priceMonthly,
				priceYearly,
				maxUsers: totalUsers,
				maxAdminSeats,
				maxMemberSeats,
				maxContacts,
				maxInvoicesPerMonth: maxInvoices,
				maxAutomationsPerMonth: maxAutomations,
				maxStorageMb,
				hasDeals,
				hasTasks,
				hasInventory,
				hasSubscriptions,
				hasAutomations,
				hasCustomDomains,
				hasDataExport,
				hasWebhooks,
				hasApiKeys,
				hasQuotes,
				online_invoice_payments: hasOnlinePayments,
			});
		} else {
			createMutation.mutate({
				name,
				code,
				description,
				priceMonthly,
				priceYearly,
				maxUsers: totalUsers,
				maxAdminSeats,
				maxMemberSeats,
				maxContacts,
				maxInvoicesPerMonth: maxInvoices,
				maxAutomationsPerMonth: maxAutomations,
				maxStorageMb,
				hasDeals,
				hasTasks,
				hasInventory,
				hasSubscriptions,
				hasAutomations,
				hasCustomDomains,
				hasDataExport,
				hasWebhooks,
				hasApiKeys,
				hasQuotes,
				online_invoice_payments: hasOnlinePayments,
			});
		}
	};

	return (
		<div className="space-y-8">
			<div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
				<div>
					<h1 className="text-3xl font-bold tracking-tight">
						SaaS Plan Builder
					</h1>
					<p className="text-muted-foreground mt-1 text-sm">
						Create and manage subscription tiers, pricing, quotas, and feature
						entitlements.
					</p>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					<Button
						className="min-h-[44px] gap-2 font-medium"
						onClick={() => setSyncModalOpen(true)}
						variant="outline"
					>
						<GitMerge className="h-4 w-4" />
						Sync Gateways (Dodo ↔ Razorpay)
					</Button>
					<Button
						className="min-h-[44px] gap-2 font-medium"
						onClick={() => {
							resetForm();
							setDialogOpen(true);
						}}
					>
						<Plus className="h-4 w-4" />
						Create New Plan
					</Button>
				</div>
			</div>

			{/* Plans Grid */}
			<div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
				{isLoading ? (
					<p className="text-muted-foreground text-sm">Loading plans...</p>
				) : plans && plans.length > 0 ? (
					plans.map((plan) => (
						<Card
							className={`border-border/80 relative flex flex-col justify-between shadow-sm transition-opacity ${
								plan.isActive ? "" : "opacity-65"
							}`}
							key={plan.id}
						>
							<CardHeader>
								<div className="flex items-center justify-between">
									<Badge
										className="font-mono text-xs uppercase"
										variant="outline"
									>
										{plan.code}
									</Badge>
									<div className="flex items-center gap-1">
										<Button
											aria-label={plan.isActive ? "Hide plan" : "Show plan"}
											className="h-8 w-8 p-0"
											disabled={toggleVisibilityMutation.isPending}
											onClick={() =>
												toggleVisibilityMutation.mutate({
													id: plan.id,
													isActive: !plan.isActive,
												})
											}
											size="sm"
											title={
												plan.isActive
													? "Hide plan from pricing & tenants"
													: "Show plan on pricing & tenants"
											}
											variant="ghost"
										>
											{plan.isActive ? (
												<Eye className="h-4 w-4 text-emerald-500" />
											) : (
												<EyeOff className="text-muted-foreground h-4 w-4" />
											)}
										</Button>
										<Button
											aria-label="Edit plan"
											className="h-8 w-8 p-0"
											onClick={() => handleEdit(plan)}
											size="sm"
											variant="ghost"
										>
											<Edit className="h-4 w-4" />
										</Button>
										<Button
											aria-label="Delete plan"
											className="text-destructive hover:text-destructive h-8 w-8 p-0"
											onClick={() => {
												const otherPlans = (plans ?? [])
													.filter((p) => p.id !== plan.id)
													.sort((a, b) => a.priceMonthly - b.priceMonthly);
												const above = otherPlans.find(
													(p) => p.priceMonthly >= plan.priceMonthly,
												);
												const below = [...otherPlans]
													.reverse()
													.find((p) => p.priceMonthly <= plan.priceMonthly);
												setReplacementPlanId(above?.id ?? below?.id ?? "");
												setDeleteTarget({
													id: plan.id,
													name: plan.name,
													priceMonthly: plan.priceMonthly,
													activeTenantsCount: plan.activeTenantsCount ?? 0,
													activeUsersCount: plan.activeUsersCount ?? 0,
												});
											}}
											size="sm"
											title="Delete plan"
											variant="ghost"
										>
											<Trash2 className="h-4 w-4" />
										</Button>
									</div>
								</div>
								<CardTitle className="mt-2 text-xl">{plan.name}</CardTitle>
								<CardDescription>
									{plan.description || "No description provided."}
								</CardDescription>
							</CardHeader>
							<CardContent className="space-y-4">
								<div className="flex items-baseline gap-1">
									<span className="text-3xl font-extrabold">
										{formatPlanPrice(plan.priceMonthly, platformCurrency)}
									</span>
									<span className="text-muted-foreground text-sm">/ month</span>
									<span className="text-muted-foreground ml-2 text-xs">
										({formatPlanPrice(plan.priceYearly, platformCurrency)}/yr)
									</span>
								</div>

								{/* Active Tenants & Users */}
								<div className="border-border/60 bg-muted/30 flex items-center justify-between rounded-xl border px-3 py-2 text-xs">
									<div className="flex items-center gap-2">
										<span
											className={`h-2 w-2 rounded-full ${
												(plan.activeTenantsCount ?? 0) > 0
													? "bg-emerald-500"
													: "bg-muted-foreground/40"
											}`}
										/>
										<span className="text-muted-foreground">
											Active Tenants:
										</span>
										<span className="text-foreground font-semibold">
											{plan.activeTenantsCount ?? 0}
										</span>
									</div>
									<div>
										<span className="text-muted-foreground">Users: </span>
										<span className="text-foreground font-semibold">
											{plan.activeUsersCount ?? 0}
										</span>
									</div>
								</div>

								{/* Quotas */}
								<div className="border-border/60 bg-muted/20 space-y-2 rounded-xl border p-3 text-xs">
									<div className="flex justify-between">
										<span className="text-muted-foreground">Team Seats:</span>
										<span className="font-semibold">{plan.maxUsers}</span>
									</div>
									<div className="flex justify-between">
										<span className="text-muted-foreground">Max Contacts:</span>
										<span className="font-semibold">
											{plan.maxContacts.toLocaleString()}
										</span>
									</div>
									<div className="flex justify-between">
										<span className="text-muted-foreground">
											Monthly Invoices:
										</span>
										<span className="font-semibold">
											{(plan as Record<string, any>).maxInvoicesPerMonth || 100}
										</span>
									</div>
									<div className="flex justify-between">
										<span className="text-muted-foreground">
											Monthly Automations:
										</span>
										<span className="font-semibold">
											{(plan as Record<string, any>).maxAutomationsPerMonth ||
												500}
										</span>
									</div>
									<div className="flex justify-between">
										<span className="text-muted-foreground">Storage:</span>
										<span className="font-semibold">
											{((plan as Record<string, any>).maxStorageMb || 1024) /
												1024}{" "}
											GB
										</span>
									</div>
								</div>

								{/* Feature Checklist */}
								<div className="space-y-1.5 text-xs">
									<div className="flex items-center gap-2">
										{(plan as Record<string, any>).hasInventory ? (
											<Check className="h-4 w-4 text-emerald-500" />
										) : (
											<X className="text-muted-foreground/40 h-4 w-4" />
										)}
										<span
											className={
												(plan as Record<string, any>).hasInventory
													? "font-medium"
													: "text-muted-foreground"
											}
										>
											Inventory & Stock Ledger
										</span>
									</div>
									<div className="flex items-center gap-2">
										{(plan as Record<string, any>).hasSubscriptions ? (
											<Check className="h-4 w-4 text-emerald-500" />
										) : (
											<X className="text-muted-foreground/40 h-4 w-4" />
										)}
										<span
											className={
												(plan as Record<string, any>).hasSubscriptions
													? "font-medium"
													: "text-muted-foreground"
											}
										>
											Recurring Subscriptions
										</span>
									</div>
									<div className="flex items-center gap-2">
										{(plan as Record<string, any>).hasAutomations ? (
											<Check className="h-4 w-4 text-emerald-500" />
										) : (
											<X className="text-muted-foreground/40 h-4 w-4" />
										)}
										<span
											className={
												(plan as Record<string, any>).hasAutomations
													? "font-medium"
													: "text-muted-foreground"
											}
										>
											Automations Engine
										</span>
									</div>
									<div className="flex items-center gap-2">
										{(plan as Record<string, any>).hasCustomDomains ? (
											<Check className="h-4 w-4 text-emerald-500" />
										) : (
											<X className="text-muted-foreground/40 h-4 w-4" />
										)}
										<span
											className={
												(plan as Record<string, any>).hasCustomDomains
													? "font-medium"
													: "text-muted-foreground"
											}
										>
											Custom Domains
										</span>
									</div>
									<div className="flex items-center gap-2">
										{(plan as Record<string, any>).hasWebhooks ? (
											<Check className="h-4 w-4 text-emerald-500" />
										) : (
											<X className="text-muted-foreground/40 h-4 w-4" />
										)}
										<span
											className={
												(plan as Record<string, any>).hasWebhooks
													? "font-medium"
													: "text-muted-foreground"
											}
										>
											Outbound Webhooks (Svix)
										</span>
									</div>
								</div>
							</CardContent>
							<CardFooter className="border-border/40 flex flex-wrap items-center justify-between gap-2 border-t pt-4">
								<div className="flex flex-wrap items-center gap-1.5">
									<Badge variant={plan.isActive ? "default" : "secondary"}>
										{plan.isActive ? "Active & Visible" : "Hidden / Archived"}
									</Badge>
									{(plan.priceMonthly > 0 || plan.priceYearly > 0) && (
										<>
											<Badge
												className={
													plan.dodoSynced
														? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
														: "text-muted-foreground"
												}
												variant="outline"
											>
												{plan.dodoSynced ? "Dodo Synced" : "Dodo Pending"}
											</Badge>
											<Badge
												className={
													plan.razorpaySynced
														? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
														: "text-muted-foreground"
												}
												variant="outline"
											>
												{plan.razorpaySynced
													? "Razorpay Synced"
													: "Razorpay Pending"}
											</Badge>
										</>
									)}
								</div>
								<Button
									disabled={toggleVisibilityMutation.isPending}
									onClick={() =>
										toggleVisibilityMutation.mutate({
											id: plan.id,
											isActive: !plan.isActive,
										})
									}
									size="sm"
									variant="outline"
								>
									{plan.isActive ? "Hide" : "Show"}
								</Button>
							</CardFooter>
						</Card>
					))
				) : (
					<p className="text-muted-foreground col-span-3 text-sm">
						No plans created yet.
					</p>
				)}
			</div>

			{/* Document Template Store Locks */}
			<Card className="rounded-2xl">
				<CardHeader>
					<CardTitle className="flex items-center gap-2 text-lg">
						<LayoutTemplate className="text-primary h-5 w-5" />
						Document Template Store Permissions
					</CardTitle>
					<CardDescription>
						Lock templates behind paid plans (displayed with a{" "}
						<Gem className="inline h-3.5 w-3.5 text-cyan-500" /> Diamond badge)
						and control whether tenants can edit a template after selecting it.
					</CardDescription>
				</CardHeader>
				<CardContent>
					{templateLocksQuery.isLoading ? (
						<div className="flex items-center justify-center py-6">
							<Loader2 className="text-primary h-5 w-5 animate-spin" />
						</div>
					) : (
						<div className="grid gap-3 md:grid-cols-2">
							{templateLocksQuery.data?.map((tpl) => (
								<div
									className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5"
									key={tpl.key}
								>
									<div className="flex items-center gap-3">
										<span
											className="h-8 w-8 shrink-0 rounded-lg border"
											style={{ backgroundColor: tpl.accentColor }}
										/>
										<div>
											<div className="flex items-center gap-1.5 text-sm font-semibold">
												<span>{tpl.name}</span>
												{tpl.locked && (
													<Gem className="h-3.5 w-3.5 text-cyan-500" />
												)}
											</div>
											<p className="text-muted-foreground text-xs">
												{tpl.category} • {tpl.description}
											</p>
										</div>
									</div>

									<div className="flex flex-wrap items-center gap-2">
										<Button
											disabled={updateTemplateLockMutation.isPending}
											onClick={() =>
												updateTemplateLockMutation.mutate({
													templateKey: tpl.key,
													locked: !tpl.locked,
													minPlanCode: tpl.minPlanCode || "PRO",
													allowEditing: tpl.allowEditing,
												})
											}
											size="sm"
											type="button"
											variant={tpl.locked ? "default" : "outline"}
										>
											<Gem className="mr-1 h-3.5 w-3.5" />
											{tpl.locked ? "Paid Plan Only" : "Free"}
										</Button>

										<Button
											disabled={updateTemplateLockMutation.isPending}
											onClick={() =>
												updateTemplateLockMutation.mutate({
													templateKey: tpl.key,
													locked: tpl.locked,
													minPlanCode: tpl.minPlanCode || "PRO",
													allowEditing: !tpl.allowEditing,
												})
											}
											size="sm"
											type="button"
											variant={tpl.allowEditing ? "outline" : "secondary"}
										>
											{tpl.allowEditing ? (
												<>
													<Unlock className="mr-1 h-3.5 w-3.5 text-emerald-500" />
													Editable
												</>
											) : (
												<>
													<Lock className="mr-1 h-3.5 w-3.5 text-amber-500" />
													Edit Locked
												</>
											)}
										</Button>
									</div>
								</div>
							))}
						</div>
					)}
				</CardContent>
			</Card>

			{/* Create / Edit Dialog */}
			<Dialog onOpenChange={setDialogOpen} open={dialogOpen}>
				<DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
					<DialogHeader>
						<DialogTitle>
							{editingPlan ? "Edit Subscription Plan" : "Create New Plan"}
						</DialogTitle>
						<DialogDescription>
							Define plan pricing, resource quotas, and feature entitlements.
						</DialogDescription>
					</DialogHeader>

					<form className="space-y-4 py-2" onSubmit={handleSubmit}>
						<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
							<div className="space-y-1">
								<label className="text-xs font-semibold" htmlFor="plan-name">
									Plan Name
								</label>
								<Input
									id="plan-name"
									onChange={(e) => setName(e.target.value)}
									placeholder="e.g. Enterprise Tier"
									required
									value={name}
								/>
							</div>
							<div className="space-y-1">
								<label className="text-xs font-semibold" htmlFor="plan-code">
									Code / Slug
								</label>
								<Input
									disabled={!!editingPlan}
									id="plan-code"
									onChange={(e) => setCode(e.target.value)}
									placeholder="e.g. enterprise"
									required
									value={code}
								/>
							</div>
						</div>

						<div className="space-y-1">
							<label className="text-xs font-semibold" htmlFor="plan-desc">
								Description
							</label>
							<Input
								id="plan-desc"
								onChange={(e) => setDescription(e.target.value)}
								placeholder="Ideal for scaling organizations with advanced needs."
								value={description}
							/>
						</div>

						<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
							<div className="space-y-1">
								<label
									className="text-xs font-semibold"
									htmlFor="plan-price-monthly"
								>
									Monthly Price ({platformCurrency})
								</label>
								<Input
									id="plan-price-monthly"
									min="0"
									onChange={(e) => setPriceMonthly(Number(e.target.value))}
									required
									type="number"
									value={priceMonthly}
								/>
							</div>
							<div className="space-y-1">
								<label
									className="text-xs font-semibold"
									htmlFor="plan-price-yearly"
								>
									Yearly Price ({platformCurrency})
								</label>
								<Input
									id="plan-price-yearly"
									min="0"
									onChange={(e) => setPriceYearly(Number(e.target.value))}
									required
									type="number"
									value={priceYearly}
								/>
							</div>
						</div>

						{/* Quotas */}
						<div className="border-border border-t pt-4">
							<h4 className="mb-3 text-sm font-semibold">Resource Quotas</h4>
							<div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
								<div className="space-y-1">
									<label
										className="text-xs font-medium"
										htmlFor="plan-max-admins"
									>
										Max Admin Seats
									</label>
									<Input
										id="plan-max-admins"
										min="1"
										onChange={(e) => {
											const v = Math.max(1, Number(e.target.value));
											setMaxAdminSeats(v);
											setMaxUsers(v + maxMemberSeats);
										}}
										type="number"
										value={maxAdminSeats}
									/>
								</div>
								<div className="space-y-1">
									<label
										className="text-xs font-medium"
										htmlFor="plan-max-members"
									>
										Max Employee Seats
									</label>
									<Input
										id="plan-max-members"
										min="0"
										onChange={(e) => {
											const v = Math.max(0, Number(e.target.value));
											setMaxMemberSeats(v);
											setMaxUsers(maxAdminSeats + v);
										}}
										type="number"
										value={maxMemberSeats}
									/>
								</div>
								<div className="space-y-1">
									<label
										className="text-xs font-medium"
										htmlFor="plan-max-users"
									>
										Total Seats (Auto)
									</label>
									<Input
										disabled
										id="plan-max-users"
										type="number"
										value={maxAdminSeats + maxMemberSeats}
									/>
								</div>
								<div className="space-y-1">
									<label
										className="text-xs font-medium"
										htmlFor="plan-max-contacts"
									>
										Max Contacts
									</label>
									<Input
										id="plan-max-contacts"
										min="10"
										onChange={(e) => setMaxContacts(Number(e.target.value))}
										type="number"
										value={maxContacts}
									/>
								</div>
								<div className="space-y-1">
									<label
										className="text-xs font-medium"
										htmlFor="plan-max-invoices"
									>
										Monthly Invoices
									</label>
									<Input
										id="plan-max-invoices"
										min="1"
										onChange={(e) => setMaxInvoices(Number(e.target.value))}
										type="number"
										value={maxInvoices}
									/>
								</div>
								<div className="space-y-1">
									<label
										className="text-xs font-medium"
										htmlFor="plan-max-automations"
									>
										Monthly Automations
									</label>
									<Input
										id="plan-max-automations"
										min="1"
										onChange={(e) => setMaxAutomations(Number(e.target.value))}
										type="number"
										value={maxAutomations}
									/>
								</div>
								<div className="space-y-1">
									<label
										className="text-xs font-medium"
										htmlFor="plan-max-storage"
									>
										Storage (MB)
									</label>
									<Input
										id="plan-max-storage"
										min="100"
										onChange={(e) => setMaxStorageMb(Number(e.target.value))}
										type="number"
										value={maxStorageMb}
									/>
								</div>
							</div>
						</div>

						{/* Feature Toggles */}
						<div className="border-border border-t pt-4">
							<h4 className="mb-3 text-sm font-semibold">
								Feature Entitlements
							</h4>
							<div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
								<label className="flex cursor-pointer items-center gap-2">
									<input
										checked={hasDeals}
										className="border-border text-primary rounded"
										onChange={(e) => setHasDeals(e.target.checked)}
										type="checkbox"
									/>
									<span>Deals &amp; Pipeline</span>
								</label>
								<label className="flex cursor-pointer items-center gap-2">
									<input
										checked={hasTasks}
										className="border-border text-primary rounded"
										onChange={(e) => setHasTasks(e.target.checked)}
										type="checkbox"
									/>
									<span>Tasks &amp; Follow-ups</span>
								</label>
								<label className="flex cursor-pointer items-center gap-2">
									<input
										checked={hasInventory}
										className="border-border text-primary rounded"
										onChange={(e) => setHasInventory(e.target.checked)}
										type="checkbox"
									/>
									<span>Inventory &amp; Stock Control</span>
								</label>
								<label className="flex cursor-pointer items-center gap-2">
									<input
										checked={hasSubscriptions}
										className="border-border text-primary rounded"
										onChange={(e) => setHasSubscriptions(e.target.checked)}
										type="checkbox"
									/>
									<span>Recurring Subscriptions</span>
								</label>
								<label className="flex cursor-pointer items-center gap-2">
									<input
										checked={hasAutomations}
										className="border-border text-primary rounded"
										onChange={(e) => setHasAutomations(e.target.checked)}
										type="checkbox"
									/>
									<span>Automations Event Bus</span>
								</label>
								<label className="flex cursor-pointer items-center gap-2">
									<input
										checked={hasCustomDomains}
										className="border-border text-primary rounded"
										onChange={(e) => setHasCustomDomains(e.target.checked)}
										type="checkbox"
									/>
									<span>Custom Domains &amp; Brand Mark</span>
								</label>
								<label className="flex cursor-pointer items-center gap-2">
									<input
										checked={hasDataExport}
										className="border-border text-primary rounded"
										onChange={(e) => setHasDataExport(e.target.checked)}
										type="checkbox"
									/>
									<span>Data Export &amp; Portability</span>
								</label>
								<label className="flex cursor-pointer items-center gap-2">
									<input
										checked={hasWebhooks}
										className="border-border text-primary rounded"
										onChange={(e) => setHasWebhooks(e.target.checked)}
										type="checkbox"
									/>
									<span>Outbound Webhooks</span>
								</label>
								<label className="flex cursor-pointer items-center gap-2">
									<input
										checked={hasApiKeys}
										className="border-border text-primary rounded"
										onChange={(e) => setHasApiKeys(e.target.checked)}
										type="checkbox"
									/>
									<span>Developer API Keys</span>
								</label>
								<label className="flex cursor-pointer items-center gap-2">
									<input
										checked={hasOnlinePayments}
										className="border-border text-primary rounded"
										onChange={(e) => setHasOnlinePayments(e.target.checked)}
										type="checkbox"
									/>
									<span>Online Payment Gateways</span>
								</label>
								<label className="flex cursor-pointer items-center gap-2">
									<input
										checked={hasQuotes}
										className="border-border text-primary rounded"
										onChange={(e) => setHasQuotes(e.target.checked)}
										type="checkbox"
									/>
									<span>Quotations &amp; E-Sign</span>
								</label>
							</div>
						</div>

						<DialogFooter className="pt-4">
							<Button
								className="min-h-[44px]"
								onClick={() => setDialogOpen(false)}
								type="button"
								variant="outline"
							>
								Cancel
							</Button>
							<Button
								className="min-h-[44px] font-semibold"
								disabled={createMutation.isPending || updateMutation.isPending}
								type="submit"
							>
								{editingPlan ? "Save Changes" : "Create Plan"}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			{/* Delete Confirmation & Tenant Migration Dialog */}
			<Dialog
				onOpenChange={(open) => {
					if (!open) {
						setDeleteTarget(null);
						setReplacementPlanId("");
					}
				}}
				open={!!deleteTarget}
			>
				<DialogContent className="max-w-md">
					<DialogHeader>
						<DialogTitle>Delete Subscription Plan</DialogTitle>
						<DialogDescription>
							{deleteTarget && deleteTarget.activeTenantsCount > 0 ? (
								<>
									<span className="text-foreground font-semibold">
										{deleteTarget.name}
									</span>{" "}
									currently has{" "}
									<span className="text-foreground font-semibold">
										{deleteTarget.activeTenantsCount} active tenant(s)
									</span>{" "}
									({deleteTarget.activeUsersCount} user(s)). Choose a plan above
									or below to move them before deleting.
								</>
							) : (
								<>
									Are you sure you want to permanently delete{" "}
									<span className="text-foreground font-semibold">
										{deleteTarget?.name}
									</span>
									?
								</>
							)}
						</DialogDescription>
					</DialogHeader>

					{deleteTarget &&
						deleteTarget.activeTenantsCount > 0 &&
						(() => {
							const otherPlans = (plans ?? [])
								.filter((p) => p.id !== deleteTarget.id)
								.sort((a, b) => a.priceMonthly - b.priceMonthly);
							const planAbove = otherPlans.find(
								(p) => p.priceMonthly >= deleteTarget.priceMonthly,
							);
							const planBelow = [...otherPlans]
								.reverse()
								.find((p) => p.priceMonthly <= deleteTarget.priceMonthly);

							return (
								<div className="space-y-3 py-2">
									<div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
										{planAbove && (
											<button
												className={`rounded-xl border p-3 text-left text-xs transition-all ${
													replacementPlanId === planAbove.id
														? "border-primary bg-primary/10 ring-primary/30 ring-1"
														: "border-border hover:bg-muted/50"
												}`}
												onClick={() => setReplacementPlanId(planAbove.id)}
												type="button"
											>
												<div className="text-primary text-[10px] font-semibold tracking-wide uppercase">
													Upgrade to Plan Above
												</div>
												<div className="text-foreground mt-0.5 font-bold">
													{planAbove.name}
												</div>
												<div className="text-muted-foreground">
													{formatPlanPrice(
														planAbove.priceMonthly,
														platformCurrency,
													)}
													/mo
												</div>
											</button>
										)}
										{planBelow && planBelow.id !== planAbove?.id && (
											<button
												className={`rounded-xl border p-3 text-left text-xs transition-all ${
													replacementPlanId === planBelow.id
														? "border-primary bg-primary/10 ring-primary/30 ring-1"
														: "border-border hover:bg-muted/50"
												}`}
												onClick={() => setReplacementPlanId(planBelow.id)}
												type="button"
											>
												<div className="text-[10px] font-semibold tracking-wide text-amber-600 uppercase dark:text-amber-400">
													Move to Plan Below
												</div>
												<div className="text-foreground mt-0.5 font-bold">
													{planBelow.name}
												</div>
												<div className="text-muted-foreground">
													{formatPlanPrice(
														planBelow.priceMonthly,
														platformCurrency,
													)}
													/mo
												</div>
											</button>
										)}
									</div>

									{otherPlans.length > 0 ? (
										<div className="space-y-1">
											<label
												className="text-muted-foreground text-xs font-medium"
												htmlFor="replacement-plan-select"
											>
												Or pick any replacement plan:
											</label>
											<select
												className="border-input bg-background h-9 w-full rounded-md border px-3 text-xs"
												id="replacement-plan-select"
												onChange={(e) => setReplacementPlanId(e.target.value)}
												value={replacementPlanId}
											>
												<option value="">Select a plan...</option>
												{otherPlans.map((p) => (
													<option key={p.id} value={p.id}>
														{p.name} (
														{formatPlanPrice(p.priceMonthly, platformCurrency)}
														/mo)
													</option>
												))}
											</select>
										</div>
									) : (
										<p className="text-destructive text-xs">
											Create another plan first before deleting the only
											remaining plan.
										</p>
									)}
								</div>
							);
						})()}

					<DialogFooter>
						<Button
							onClick={() => {
								setDeleteTarget(null);
								setReplacementPlanId("");
							}}
							type="button"
							variant="outline"
						>
							Cancel
						</Button>
						<Button
							disabled={
								deletePlanMutation.isPending ||
								(!!deleteTarget &&
									deleteTarget.activeTenantsCount > 0 &&
									!replacementPlanId)
							}
							onClick={() =>
								deleteTarget &&
								deletePlanMutation.mutate({
									id: deleteTarget.id,
									...(deleteTarget.activeTenantsCount > 0 && replacementPlanId
										? { replacementPlanId }
										: {}),
								})
							}
							type="button"
							variant="destructive"
						>
							{deletePlanMutation.isPending
								? "Deleting..."
								: deleteTarget && deleteTarget.activeTenantsCount > 0
									? "Migrate Tenants & Delete"
									: "Delete Plan"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			{/* 3-Way Gateway Sync & Diff Modal */}
			<Dialog onOpenChange={setSyncModalOpen} open={syncModalOpen}>
				<DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-4xl">
					<DialogHeader>
						<DialogTitle className="flex items-center gap-2">
							<GitMerge className="text-primary h-5 w-5" />
							3-Way Gateway Sync (SuperAdmin ↔ Dodo ↔ Razorpay)
						</DialogTitle>
						<DialogDescription>
							Inspect status across all three systems and choose which source to
							keep and which targets to overwrite.
						</DialogDescription>
					</DialogHeader>

					{/* Gateway Connection Status Bar */}
					<div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs">
						<div className="flex flex-wrap items-center gap-2">
							<Badge
								variant={
									syncDiffQuery.data?.gatewayStatus.superadmin.connected
										? "default"
										: "secondary"
								}
							>
								SuperAdmin DB (
								{syncDiffQuery.data?.gatewayStatus.superadmin.count ?? 0})
							</Badge>
							<Badge
								className={
									syncDiffQuery.data?.gatewayStatus.dodo.connected
										? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
										: "border-rose-500/30 bg-rose-500/10 text-rose-600"
								}
								variant="outline"
							>
								Dodo:{" "}
								{syncDiffQuery.data?.gatewayStatus.dodo.connected
									? `Connected (${syncDiffQuery.data.gatewayStatus.dodo.count})`
									: syncDiffQuery.data?.gatewayStatus.dodo.error ||
										"Disconnected"}
							</Badge>
							<Badge
								className={
									syncDiffQuery.data?.gatewayStatus.razorpay.connected
										? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
										: "border-rose-500/30 bg-rose-500/10 text-rose-600"
								}
								variant="outline"
							>
								Razorpay:{" "}
								{syncDiffQuery.data?.gatewayStatus.razorpay.connected
									? `Connected (${syncDiffQuery.data.gatewayStatus.razorpay.count})`
									: syncDiffQuery.data?.gatewayStatus.razorpay.error ||
										"Disconnected"}
							</Badge>
						</div>
						<Button
							disabled={syncDiffQuery.isFetching}
							onClick={() => void syncDiffQuery.refetch()}
							size="sm"
							variant="ghost"
						>
							<RefreshCw
								className={`mr-1.5 h-3.5 w-3.5 ${
									syncDiffQuery.isFetching ? "animate-spin" : ""
								}`}
							/>
							Refresh Diff
						</Button>
					</div>

					{/* Quick Presets */}
					{Boolean(syncDiffQuery.data?.rows.length) && (
						<div className="flex flex-wrap items-center gap-2 text-xs">
							<span className="text-muted-foreground font-medium">
								Quick Select:
							</span>
							<Button
								onClick={() => {
									const next: typeof syncDecisions = {};
									for (const r of syncDiffQuery.data?.rows ?? []) {
										next[r.key] = r.superadmin
											? { source: "superadmin", targets: ["dodo", "razorpay"] }
											: { source: "skip", targets: [] };
									}
									setSyncDecisions(next);
								}}
								size="sm"
								variant="outline"
							>
								Keep SuperAdmin → Overwrite Gateways
							</Button>
							<Button
								onClick={() => {
									const next: typeof syncDecisions = {};
									for (const r of syncDiffQuery.data?.rows ?? []) {
										next[r.key] = r.dodo
											? { source: "dodo", targets: ["superadmin", "razorpay"] }
											: { source: "skip", targets: [] };
									}
									setSyncDecisions(next);
								}}
								size="sm"
								variant="outline"
							>
								Keep Dodo → Overwrite DB &amp; Razorpay
							</Button>
							<Button
								onClick={() => {
									const next: typeof syncDecisions = {};
									for (const r of syncDiffQuery.data?.rows ?? []) {
										next[r.key] = r.razorpay
											? { source: "razorpay", targets: ["superadmin", "dodo"] }
											: { source: "skip", targets: [] };
									}
									setSyncDecisions(next);
								}}
								size="sm"
								variant="outline"
							>
								Keep Razorpay → Overwrite DB &amp; Dodo
							</Button>
						</div>
					)}

					{/* Diff Table */}
					{syncDiffQuery.isLoading ? (
						<div className="flex items-center justify-center py-10">
							<Loader2 className="text-primary h-6 w-6 animate-spin" />
						</div>
					) : (
						<div className="overflow-x-auto rounded-xl border">
							<table className="w-full text-left text-xs">
								<thead>
									<tr className="bg-muted/40 border-b uppercase">
										<th className="p-2.5">Plan</th>
										<th className="p-2.5">SuperAdmin DB</th>
										<th className="p-2.5">Dodo</th>
										<th className="p-2.5">Razorpay</th>
										<th className="p-2.5">Keep Source</th>
										<th className="p-2.5">Overwrite Targets</th>
									</tr>
								</thead>
								<tbody className="divide-y">
									{syncDiffQuery.data?.rows.map((r) => {
										const dec = syncDecisions[r.key] ?? {
											source: "skip",
											targets: [],
										};
										const toggleTarget = (t: SyncSide) => {
											const exists = dec.targets.includes(t);
											const nextTargets = exists
												? dec.targets.filter((x) => x !== t)
												: [...dec.targets, t];
											setSyncDecisions((prev) => ({
												...prev,
												[r.key]: { ...dec, targets: nextTargets },
											}));
										};
										return (
											<tr key={r.key}>
												<td className="p-2.5 font-semibold">
													<div>{r.name}</div>
													<Badge
														className="mt-1 text-[10px]"
														variant={r.inSync ? "secondary" : "outline"}
													>
														{r.inSync ? "In Sync" : "Diff"}
													</Badge>
												</td>
												<td className="p-2.5 tabular-nums">
													{r.superadmin
														? `₹${r.superadmin.priceMonthly}/mo · ₹${r.superadmin.priceYearly}/yr`
														: "Missing"}
												</td>
												<td className="p-2.5 tabular-nums">
													{r.dodo
														? `₹${r.dodo.priceMonthly}/mo · ₹${r.dodo.priceYearly}/yr`
														: "Missing"}
												</td>
												<td className="p-2.5 tabular-nums">
													{r.razorpay
														? `₹${r.razorpay.priceMonthly}/mo · ₹${r.razorpay.priceYearly}/yr`
														: "Missing"}
												</td>
												<td className="p-2.5">
													<select
														className="border-input bg-background rounded-md border px-2 py-1 text-xs"
														onChange={(e) => {
															const src = e.target.value as SyncSide | "skip";
															const autoTargets: SyncSide[] =
																src === "skip"
																	? []
																	: (
																			[
																				"superadmin",
																				"dodo",
																				"razorpay",
																			] as SyncSide[]
																		).filter((x) => x !== src);
															setSyncDecisions((prev) => ({
																...prev,
																[r.key]: { source: src, targets: autoTargets },
															}));
														}}
														value={dec.source}
													>
														<option value="skip">Skip (No change)</option>
														{r.superadmin && (
															<option value="superadmin">
																Keep SuperAdmin
															</option>
														)}
														{r.dodo && <option value="dodo">Keep Dodo</option>}
														{r.razorpay && (
															<option value="razorpay">Keep Razorpay</option>
														)}
													</select>
												</td>
												<td className="p-2.5">
													{dec.source === "skip" ? (
														<span className="text-muted-foreground">—</span>
													) : (
														<div className="flex flex-wrap gap-2">
															{(
																["superadmin", "dodo", "razorpay"] as SyncSide[]
															)
																.filter((t) => t !== dec.source)
																.map((t) => (
																	<label
																		className="flex cursor-pointer items-center gap-1 capitalize"
																		key={t}
																	>
																		<input
																			checked={dec.targets.includes(t)}
																			onChange={() => toggleTarget(t)}
																			type="checkbox"
																		/>
																		{t === "superadmin" ? "DB" : t}
																	</label>
																))}
														</div>
													)}
												</td>
											</tr>
										);
									})}
								</tbody>
							</table>
						</div>
					)}

					<DialogFooter>
						<Button onClick={() => setSyncModalOpen(false)} variant="outline">
							Cancel
						</Button>
						<Button
							disabled={applySyncMutation.isPending || syncDiffQuery.isLoading}
							onClick={() => {
								const decisions = Object.entries(syncDecisions).map(
									([key, v]) => ({
										key,
										source: v.source,
										targets: v.targets,
									}),
								);
								applySyncMutation.mutate({ decisions });
							}}
							type="button"
						>
							{applySyncMutation.isPending ? (
								<Loader2 className="mr-2 h-4 w-4 animate-spin" />
							) : (
								<GitMerge className="mr-2 h-4 w-4" />
							)}
							Apply Selected Sync
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
