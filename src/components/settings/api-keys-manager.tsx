"use client";

import { format } from "date-fns";
import { Copy, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import type React from "react";
import { useState } from "react";
import { toast } from "sonner";
import { ProBadge } from "~/components/features/plan-feature-lock";
import { Button } from "~/components/ui/button";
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
import { Label } from "~/components/ui/label";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "~/components/ui/table";
import { api } from "~/trpc/react";

const AVAILABLE_SCOPES = [
	{ id: "leads:write", label: "Leads (Write)" },
	{ id: "contacts:read", label: "Contacts (Read)" },
	{ id: "contacts:write", label: "Contacts (Write)" },
	{ id: "invoices:read", label: "Invoices (Read)" },
	{ id: "invoices:write", label: "Invoices (Write)" },
	{ id: "deals:read", label: "Deals (Read)" },
] as const;

type ApiKeyScope = (typeof AVAILABLE_SCOPES)[number]["id"];

export function ApiKeysManager() {
	const { data: layoutData } = api.dashboard.getLayoutData.useQuery();
	const isSuperAdmin = layoutData?.user?.systemRole === "SUPER_ADMIN";
	const isLocked =
		!isSuperAdmin && layoutData?.entitlements?.features?.hasApiKeys === false;

	const [isCreateOpen, setIsCreateOpen] = useState(false);
	const [keyName, setKeyName] = useState("");
	const [selectedScopes, setSelectedScopes] = useState<ApiKeyScope[]>([
		"leads:write",
		"contacts:read",
		"invoices:read",
	]);
	const [newKey, setNewKey] = useState<{ rawKey: string; name: string } | null>(
		null,
	);

	const utils = api.useUtils();
	const { data: apiKeys, isLoading } = api.apiKeys.list.useQuery();

	const createKeyMutation = api.apiKeys.create.useMutation({
		onSuccess: (data) => {
			setNewKey(data);
			utils.apiKeys.list.invalidate();
			setKeyName("");
		},
		onError: (err) => {
			toast.error(err.message || "Failed to create API key");
		},
	});

	const revokeKeyMutation = api.apiKeys.revoke.useMutation({
		onSuccess: () => {
			toast.success("API key revoked");
			utils.apiKeys.list.invalidate();
		},
		onError: (err) => {
			toast.error(err.message || "Failed to revoke API key");
		},
	});

	const toggleScope = (scope: ApiKeyScope) => {
		setSelectedScopes((prev) =>
			prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope],
		);
	};

	const handleCreate = (e: React.FormEvent) => {
		e.preventDefault();
		if (!keyName.trim() || selectedScopes.length === 0) return;
		createKeyMutation.mutate({ name: keyName, scopes: selectedScopes });
	};

	const copyToClipboard = async (text: string) => {
		try {
			await navigator.clipboard.writeText(text);
			toast.success("Copied to clipboard!");
		} catch {
			toast.error("Failed to copy");
		}
	};

	const handleCloseDialog = () => {
		setIsCreateOpen(false);
		setTimeout(() => setNewKey(null), 300);
	};

	return (
		<div className="space-y-6">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<div className="flex items-center gap-2">
						<h3 className="text-foreground text-xl font-bold tracking-tight">
							API Keys
						</h3>
						{isLocked && <ProBadge featureKey="hasApiKeys" />}
					</div>
					<p className="text-muted-foreground text-sm">
						Manage API keys for programmatic access to your DevCRM account.
					</p>
				</div>

				{isLocked ? (
					<Button asChild className="font-semibold shadow-xs">
						<Link href="/upgrade?feature=hasApiKeys">
							<Plus className="mr-2 h-4 w-4" />
							Generate New Key
							<ProBadge className="ml-2" />
						</Link>
					</Button>
				) : (
					<Dialog onOpenChange={setIsCreateOpen} open={isCreateOpen}>
						<DialogTrigger asChild>
							<Button className="font-semibold shadow-xs">
								<Plus className="mr-2 h-4 w-4" />
								Generate New Key
							</Button>
						</DialogTrigger>
						<DialogContent>
							{!newKey ? (
								<form onSubmit={handleCreate}>
									<DialogHeader>
										<DialogTitle>Generate New API Key</DialogTitle>
										<DialogDescription>
											This key will allow programmatic access to your DevCRM
											data. Keep it secure.
										</DialogDescription>
									</DialogHeader>
									<div className="grid gap-4 py-4">
										<div className="grid gap-2">
											<Label htmlFor="name">Key Name</Label>
											<Input
												autoFocus
												id="name"
												onChange={(e) => setKeyName(e.target.value)}
												placeholder="e.g. Production Server, Zapier Integration"
												value={keyName}
											/>
										</div>
										<div className="grid gap-2">
											<Label>Permissions / Scopes</Label>
											<div className="grid grid-cols-2 gap-2">
												{AVAILABLE_SCOPES.map((scope) => {
													const active = selectedScopes.includes(scope.id);
													return (
														<button
															className={`rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors ${
																active
																	? "border-primary bg-primary/10 text-primary font-medium"
																	: "border-border bg-background text-muted-foreground hover:bg-accent"
															}`}
															key={scope.id}
															onClick={() => toggleScope(scope.id)}
															type="button"
														>
															{scope.label}
														</button>
													);
												})}
											</div>
										</div>
									</div>
									<DialogFooter>
										<Button
											onClick={() => setIsCreateOpen(false)}
											type="button"
											variant="outline"
										>
											Cancel
										</Button>
										<Button
											disabled={
												!keyName.trim() ||
												selectedScopes.length === 0 ||
												createKeyMutation.isPending
											}
											type="submit"
										>
											{createKeyMutation.isPending
												? "Generating..."
												: "Generate"}
										</Button>
									</DialogFooter>
								</form>
							) : (
								<div>
									<DialogHeader>
										<DialogTitle>API Key Generated</DialogTitle>
										<DialogDescription className="text-destructive font-semibold">
											Please copy this key now. You won&apos;t be able to see it
											again!
										</DialogDescription>
									</DialogHeader>
									<div className="py-6">
										<div className="flex items-center space-x-2">
											<Input
												className="font-mono text-xs"
												readOnly
												value={newKey.rawKey}
											/>
											<Button
												onClick={() => copyToClipboard(newKey.rawKey)}
												size="icon"
												type="button"
												variant="secondary"
											>
												<Copy className="h-4 w-4" />
											</Button>
										</div>
									</div>
									<DialogFooter>
										<Button onClick={handleCloseDialog}>
											I have copied it safely
										</Button>
									</DialogFooter>
								</div>
							)}
						</DialogContent>
					</Dialog>
				)}
			</div>

			<div className="border-border bg-card overflow-hidden rounded-2xl border shadow-sm">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Name</TableHead>
							<TableHead>Scopes</TableHead>
							<TableHead>Created</TableHead>
							<TableHead className="text-right">Actions</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{isLoading ? (
							<TableRow>
								<TableCell
									className="text-muted-foreground h-24 text-center"
									colSpan={4}
								>
									Loading API keys...
								</TableCell>
							</TableRow>
						) : apiKeys?.length === 0 ? (
							<TableRow>
								<TableCell
									className="text-muted-foreground h-24 text-center"
									colSpan={4}
								>
									No API keys generated yet.
								</TableCell>
							</TableRow>
						) : (
							apiKeys?.map((apiKey) => (
								<TableRow key={apiKey.id}>
									<TableCell className="text-foreground font-medium">
										{apiKey.name}
									</TableCell>
									<TableCell className="text-muted-foreground text-xs">
										{Array.isArray(apiKey.scopes) && apiKey.scopes.length > 0
											? apiKey.scopes.join(", ")
											: "default"}
									</TableCell>
									<TableCell className="text-muted-foreground text-xs sm:text-sm">
										{format(new Date(apiKey.createdAt), "MMM d, yyyy")}
									</TableCell>
									<TableCell className="text-right">
										<Button
											className="text-destructive hover:bg-destructive/10"
											disabled={revokeKeyMutation.isPending}
											onClick={() => {
												if (
													confirm(
														`Are you sure you want to revoke the key "${apiKey.name}"?`,
													)
												) {
													revokeKeyMutation.mutate({ id: apiKey.id });
												}
											}}
											size="icon"
											variant="ghost"
										>
											<Trash2 className="h-4 w-4" />
										</Button>
									</TableCell>
								</TableRow>
							))
						)}
					</TableBody>
				</Table>
			</div>
		</div>
	);
}
