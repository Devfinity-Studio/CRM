"use client";

import {
	Check,
	Edit,
	Eye,
	EyeOff,
	Layers,
	Plus,
	Shield,
	Sparkles,
	Trash2,
	X,
} from "lucide-react";
import type React from "react";
import { useState } from "react";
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
	} | null>(null);

	// Form states
	const [name, setName] = useState("");
	const [code, setCode] = useState("");
	const [description, setDescription] = useState("");
	const [priceMonthly, setPriceMonthly] = useState(29);
	const [priceYearly, setPriceYearly] = useState(290);
	const [maxUsers, setMaxUsers] = useState(5);
	const [maxContacts, setMaxContacts] = useState(1000);
	const [maxInvoices, setMaxInvoices] = useState(100);
	const [maxAutomations, setMaxAutomations] = useState(500);
	const [maxStorageMb, setMaxStorageMb] = useState(1024);

	// Features
	const [hasInventory, setHasInventory] = useState(true);
	const [hasSubscriptions, setHasSubscriptions] = useState(true);
	const [hasAutomations, setHasAutomations] = useState(true);
	const [hasCustomDomains, setHasCustomDomains] = useState(false);
	const [hasWebhooks, setHasWebhooks] = useState(false);
	const [hasApiKeys, setHasApiKeys] = useState(true);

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

	const syncDodoMutation = api.superadmin.syncDodoPlans.useMutation({
		onSuccess: (res) => {
			toast.success(
				`Synced with Dodo: ${res.importedCount} imported, ${res.pushedCount} pushed (${res.totalDodoProducts} Dodo products)`,
			);
			utils.superadmin.getPlans.invalidate();
		},
		onError: (err) => toast.error(err.message || "Dodo sync failed"),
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
		onSuccess: () => {
			toast.success("Plan deleted");
			utils.superadmin.getPlans.invalidate();
			setDeleteTarget(null);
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
		setMaxContacts(1000);
		setMaxInvoices(100);
		setMaxAutomations(500);
		setMaxStorageMb(1024);
		setHasInventory(true);
		setHasSubscriptions(true);
		setHasAutomations(true);
		setHasCustomDomains(false);
		setHasWebhooks(false);
		setHasApiKeys(true);
	};

	const handleEdit = (plan: any) => {
		setEditingPlan(plan);
		setName(plan.name);
		setCode(plan.code);
		setDescription(plan.description || "");
		setPriceMonthly(plan.priceMonthly);
		setPriceYearly(plan.priceYearly);
		setMaxUsers(plan.maxUsers);
		setMaxContacts(plan.maxContacts);
		setMaxInvoices(plan.maxInvoicesPerMonth || 100);
		setMaxAutomations(plan.maxAutomationsPerMonth || 500);
		setMaxStorageMb(plan.maxStorageMb || 1024);
		setHasInventory(plan.hasInventory ?? true);
		setHasSubscriptions(plan.hasSubscriptions ?? true);
		setHasAutomations(plan.hasAutomations ?? true);
		setHasCustomDomains(plan.hasCustomDomains ?? false);
		setHasWebhooks(plan.hasWebhooks ?? false);
		setHasApiKeys(plan.hasApiKeys ?? true);
		setDialogOpen(true);
	};

	const handleSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		if (editingPlan) {
			updateMutation.mutate({
				id: editingPlan.id,
				name,
				description,
				priceMonthly,
				priceYearly,
				maxUsers,
				maxContacts,
				maxInvoicesPerMonth: maxInvoices,
				maxAutomationsPerMonth: maxAutomations,
				maxStorageMb,
				hasInventory,
				hasSubscriptions,
				hasAutomations,
				hasCustomDomains,
				hasWebhooks,
				hasApiKeys,
			});
		} else {
			createMutation.mutate({
				name,
				code,
				description,
				priceMonthly,
				priceYearly,
				maxUsers,
				maxContacts,
				maxInvoicesPerMonth: maxInvoices,
				maxAutomationsPerMonth: maxAutomations,
				maxStorageMb,
				hasInventory,
				hasSubscriptions,
				hasAutomations,
				hasCustomDomains,
				hasWebhooks,
				hasApiKeys,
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
						disabled={syncDodoMutation.isPending}
						onClick={() => syncDodoMutation.mutate()}
						variant="outline"
					>
						{syncDodoMutation.isPending ? "Syncing Dodo..." : "Sync with Dodo"}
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
											onClick={() =>
												setDeleteTarget({ id: plan.id, name: plan.name })
											}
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
							<CardFooter className="border-border/40 flex items-center justify-between border-t pt-4">
								<Badge variant={plan.isActive ? "default" : "secondary"}>
									{plan.isActive ? "Active & Visible" : "Hidden / Archived"}
								</Badge>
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
										htmlFor="plan-max-users"
									>
										Max Team Users
									</label>
									<Input
										id="plan-max-users"
										min="1"
										onChange={(e) => setMaxUsers(Number(e.target.value))}
										type="number"
										value={maxUsers}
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
										checked={hasInventory}
										className="border-border text-primary rounded"
										onChange={(e) => setHasInventory(e.target.checked)}
										type="checkbox"
									/>
									<span>Inventory & Stock Control</span>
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
									<span>Custom Domains</span>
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

			{/* Delete Confirmation Dialog */}
			<Dialog
				onOpenChange={(open) => !open && setDeleteTarget(null)}
				open={!!deleteTarget}
			>
				<DialogContent className="max-w-md">
					<DialogHeader>
						<DialogTitle>Delete Subscription Plan</DialogTitle>
						<DialogDescription>
							Are you sure you want to permanently delete{" "}
							<span className="text-foreground font-semibold">
								{deleteTarget?.name}
							</span>
							? If tenants are currently subscribed to this plan, you must hide
							it instead.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button
							onClick={() => setDeleteTarget(null)}
							type="button"
							variant="outline"
						>
							Cancel
						</Button>
						<Button
							disabled={deletePlanMutation.isPending}
							onClick={() =>
								deleteTarget &&
								deletePlanMutation.mutate({ id: deleteTarget.id })
							}
							type="button"
							variant="destructive"
						>
							{deletePlanMutation.isPending ? "Deleting..." : "Delete Plan"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
