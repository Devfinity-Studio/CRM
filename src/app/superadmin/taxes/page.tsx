"use client";

import { Plus, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { api } from "~/trpc/react";

export default function SuperAdminTaxesPage() {
	const utils = api.useUtils();
	const { data: rules, isLoading } = api.superadmin.getTaxRules.useQuery();

	const [countryCode, setCountryCode] = useState("IN");
	const [stateCode, setStateCode] = useState("");
	const [taxType, setTaxType] = useState("GST");
	const [ratePercent, setRatePercent] = useState("18");

	const upsertMutation = api.superadmin.upsertTaxRule.useMutation({
		onSuccess: () => {
			toast.success("Tax rule saved");
			utils.superadmin.getTaxRules.invalidate();
		},
		onError: (err) => toast.error(err.message),
	});

	const deleteMutation = api.superadmin.deleteTaxRule.useMutation({
		onSuccess: () => {
			toast.success("Tax rule deleted");
			utils.superadmin.getTaxRules.invalidate();
		},
		onError: (err) => toast.error(err.message),
	});

	const seedMutation = api.superadmin.seedDefaultTaxRules.useMutation({
		onSuccess: (res) => {
			toast.success(`Seeded ${res.seeded} default tax rules`);
			utils.superadmin.getTaxRules.invalidate();
		},
		onError: (err) => toast.error(err.message),
	});

	const handleCreate = (e: React.FormEvent) => {
		e.preventDefault();
		upsertMutation.mutate({
			countryCode,
			stateCode: stateCode.trim() || null,
			taxType,
			ratePercent: Number(ratePercent) || 0,
			isActive: true,
		});
	};

	return (
		<div className="space-y-8">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<h1 className="text-3xl font-bold">Regional Tax Rules</h1>
					<p className="text-muted-foreground mt-1">
						Configure database-backed GST, VAT, and Sales Tax slabs with Redis
						caching.
					</p>
				</div>
				<Button
					disabled={seedMutation.isPending}
					onClick={() => seedMutation.mutate()}
					variant="outline"
				>
					<Sparkles className="mr-2 h-4 w-4" />
					Seed Static Defaults
				</Button>
			</div>

			<Card>
				<CardHeader>
					<CardTitle>Add / Update Tax Rule</CardTitle>
					<CardDescription>
						Overrides static regional maps for matching country and state codes.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<form className="grid gap-4 sm:grid-cols-5" onSubmit={handleCreate}>
						<div className="space-y-1.5">
							<Label className="text-xs">Country (ISO)</Label>
							<Input
								onChange={(e) => setCountryCode(e.target.value)}
								placeholder="IN, US, DE"
								required
								value={countryCode}
							/>
						</div>
						<div className="space-y-1.5">
							<Label className="text-xs">State (Optional)</Label>
							<Input
								onChange={(e) => setStateCode(e.target.value)}
								placeholder="CA, MH"
								value={stateCode}
							/>
						</div>
						<div className="space-y-1.5">
							<Label className="text-xs">Tax Type</Label>
							<Input
								onChange={(e) => setTaxType(e.target.value)}
								placeholder="GST, VAT, SALES_TAX"
								required
								value={taxType}
							/>
						</div>
						<div className="space-y-1.5">
							<Label className="text-xs">Rate (%)</Label>
							<Input
								onChange={(e) => setRatePercent(e.target.value)}
								required
								step="0.01"
								type="number"
								value={ratePercent}
							/>
						</div>
						<div className="flex items-end">
							<Button
								className="w-full"
								disabled={upsertMutation.isPending}
								type="submit"
							>
								<Plus className="mr-1.5 h-4 w-4" />
								Save Rule
							</Button>
						</div>
					</form>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>Active Tax Slabs ({rules?.length ?? 0})</CardTitle>
				</CardHeader>
				<CardContent className="space-y-2">
					{isLoading ? (
						<p className="text-muted-foreground text-sm">
							Loading tax rules...
						</p>
					) : rules?.length === 0 ? (
						<p className="text-muted-foreground text-sm">
							No custom DB tax rules yet. Static defaults are currently active.
						</p>
					) : (
						rules?.map((rule) => (
							<div
								className="border-border/70 flex items-center justify-between rounded-2xl border px-4 py-3 text-sm"
								key={rule.id}
							>
								<div className="flex items-center gap-3">
									<Badge variant="outline">
										{rule.countryCode}
										{rule.stateCode ? `-${rule.stateCode}` : ""}
									</Badge>
									<span className="font-semibold">{rule.taxType}</span>
									<span className="text-muted-foreground">
										{rule.ratePercent}%
									</span>
								</div>
								<Button
									disabled={deleteMutation.isPending}
									onClick={() => deleteMutation.mutate({ id: rule.id })}
									size="icon"
									variant="ghost"
								>
									<Trash2 className="text-destructive h-4 w-4" />
								</Button>
							</div>
						))
					)}
				</CardContent>
			</Card>
		</div>
	);
}
