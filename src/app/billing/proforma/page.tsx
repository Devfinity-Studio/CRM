"use client";

import { ArrowRight, FileCheck2, Loader2, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { DashboardLayout } from "~/components/layout/dashboard-layout";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { api } from "~/trpc/react";

export default function ProformaInvoicesPage() {
	const router = useRouter();
	const utils = api.useUtils();
	const { data: proformas, isLoading } =
		api.commercial.listProformas.useQuery();
	const { data: companiesData } = api.crm.getCompanies.useQuery();

	const [open, setOpen] = useState(false);
	const [title, setTitle] = useState("");
	const [companyId, setCompanyId] = useState("");
	const [taxPercent, setTaxPercent] = useState(18);
	const [validUntil, setValidUntil] = useState("");
	const [itemDesc, setItemDesc] = useState("");
	const [itemQty, setItemQty] = useState(1);
	const [itemPrice, setItemPrice] = useState(0);
	const [notes, setNotes] = useState("");

	const createMutation = api.commercial.createProforma.useMutation({
		onSuccess: () => {
			toast.success("Proforma invoice created");
			setOpen(false);
			setTitle("");
			setItemDesc("");
			setItemQty(1);
			setItemPrice(0);
			setNotes("");
			void utils.commercial.listProformas.invalidate();
		},
		onError: (err) => toast.error(err.message),
	});

	const convertMutation = api.commercial.convertProformaToInvoice.useMutation({
		onSuccess: (res) => {
			toast.success(`Converted to Invoice ${res.invoiceNumber ?? ""}`);
			void utils.commercial.listProformas.invalidate();
			if (res.invoiceId) {
				router.push(`/billing/invoice/${res.invoiceId}`);
			}
		},
		onError: (err) => toast.error(err.message),
	});

	const deleteMutation = api.commercial.deleteProforma.useMutation({
		onSuccess: () => {
			toast.success("Proforma deleted");
			void utils.commercial.listProformas.invalidate();
		},
	});

	const handleCreate = () => {
		if (!title.trim() || !itemDesc.trim()) {
			toast.error("Title and at least one line item are required");
			return;
		}
		createMutation.mutate({
			title,
			companyId: companyId || undefined,
			taxPercent: Number(taxPercent) || 0,
			validUntil: validUntil || undefined,
			notes: notes || undefined,
			lineItems: [
				{
					description: itemDesc,
					quantity: Number(itemQty) || 1,
					unitPrice: Number(itemPrice) || 0,
				},
			],
		});
	};

	return (
		<DashboardLayout>
			<div className="space-y-6">
				<div className="flex flex-wrap items-center justify-between gap-4">
					<div>
						<h1 className="text-2xl font-bold tracking-tight">
							Proforma Invoices
						</h1>
						<p className="text-muted-foreground text-sm">
							Issue preliminary proforma invoices and convert them to tax
							invoices in one click.
						</p>
					</div>
					<Button className="rounded-xl" onClick={() => setOpen(true)}>
						<Plus className="mr-2 h-4 w-4" />
						New Proforma Invoice
					</Button>
				</div>

				<Card className="rounded-2xl">
					<CardHeader>
						<CardTitle className="flex items-center gap-2 text-base">
							<FileCheck2 className="text-primary h-4 w-4" />
							All Proforma Invoices
						</CardTitle>
					</CardHeader>
					<CardContent>
						{isLoading ? (
							<div className="flex justify-center py-10">
								<Loader2 className="text-primary h-6 w-6 animate-spin" />
							</div>
						) : !proformas?.length ? (
							<p className="text-muted-foreground py-8 text-center text-sm">
								No proforma invoices yet. Create your first proforma invoice
								above.
							</p>
						) : (
							<div className="overflow-x-auto">
								<table className="w-full text-left text-sm">
									<thead>
										<tr className="border-border/60 text-muted-foreground border-b text-xs uppercase">
											<th className="py-2.5 pr-4">Number</th>
											<th className="py-2.5 pr-4">Title</th>
											<th className="py-2.5 pr-4">Party</th>
											<th className="py-2.5 pr-4">Total</th>
											<th className="py-2.5 pr-4">Status</th>
											<th className="py-2.5 text-right">Actions</th>
										</tr>
									</thead>
									<tbody className="divide-border/50 divide-y">
										{proformas.map((p) => (
											<tr key={p.id}>
												<td className="py-3 pr-4 font-mono text-xs font-semibold">
													{p.proformaNumber}
												</td>
												<td className="py-3 pr-4 font-medium">{p.title}</td>
												<td className="py-3 pr-4 text-xs">{p.companyName}</td>
												<td className="py-3 pr-4 font-semibold tabular-nums">
													{new Intl.NumberFormat("en-IN", {
														style: "currency",
														currency: p.currency || "INR",
													}).format(p.totalAmount)}
												</td>
												<td className="py-3 pr-4">
													<Badge variant="outline">{p.status}</Badge>
												</td>
												<td className="flex justify-end gap-2 py-3">
													{p.status !== "CONVERTED" && (
														<Button
															disabled={convertMutation.isPending}
															onClick={() =>
																convertMutation.mutate({ id: p.id })
															}
															size="sm"
															variant="outline"
														>
															Convert to Invoice
															<ArrowRight className="ml-1.5 h-3.5 w-3.5" />
														</Button>
													)}
													<Button
														onClick={() => deleteMutation.mutate({ id: p.id })}
														size="sm"
														variant="ghost"
													>
														<Trash2 className="h-4 w-4 text-rose-500" />
													</Button>
												</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						)}
					</CardContent>
				</Card>

				<Dialog onOpenChange={setOpen} open={open}>
					<DialogContent className="rounded-2xl sm:max-w-lg">
						<DialogHeader>
							<DialogTitle>Create Proforma Invoice</DialogTitle>
						</DialogHeader>
						<div className="space-y-3 py-2">
							<div>
								<Label>Title</Label>
								<Input
									onChange={(e) => setTitle(e.target.value)}
									placeholder="e.g. Q1 Enterprise Software Supply"
									value={title}
								/>
							</div>
							<div>
								<Label>Client / Company</Label>
								<select
									className="border-input bg-background mt-1 w-full rounded-md border px-3 py-2 text-sm"
									onChange={(e) => setCompanyId(e.target.value)}
									value={companyId}
								>
									<option value="">Select a client (optional)</option>
									{companiesData?.map((c) => (
										<option key={c.id} value={c.id}>
											{c.name}
										</option>
									))}
								</select>
							</div>
							<div className="grid grid-cols-3 gap-2">
								<div className="col-span-3 sm:col-span-1">
									<Label>Item Description</Label>
									<Input
										onChange={(e) => setItemDesc(e.target.value)}
										placeholder="Service / SKU"
										value={itemDesc}
									/>
								</div>
								<div>
									<Label>Qty</Label>
									<Input
										min={1}
										onChange={(e) => setItemQty(Number(e.target.value))}
										type="number"
										value={itemQty}
									/>
								</div>
								<div>
									<Label>Unit Price (₹)</Label>
									<Input
										min={0}
										onChange={(e) => setItemPrice(Number(e.target.value))}
										type="number"
										value={itemPrice}
									/>
								</div>
							</div>
							<div className="grid grid-cols-2 gap-3">
								<div>
									<Label>Tax %</Label>
									<Input
										min={0}
										onChange={(e) => setTaxPercent(Number(e.target.value))}
										type="number"
										value={taxPercent}
									/>
								</div>
								<div>
									<Label>Valid Until</Label>
									<Input
										onChange={(e) => setValidUntil(e.target.value)}
										type="date"
										value={validUntil}
									/>
								</div>
							</div>
							<div>
								<Label>Notes</Label>
								<Input
									onChange={(e) => setNotes(e.target.value)}
									placeholder="Advance payment terms..."
									value={notes}
								/>
							</div>
						</div>
						<DialogFooter>
							<Button onClick={() => setOpen(false)} variant="outline">
								Cancel
							</Button>
							<Button
								disabled={createMutation.isPending}
								onClick={handleCreate}
							>
								{createMutation.isPending && (
									<Loader2 className="mr-2 h-4 w-4 animate-spin" />
								)}
								Create Proforma
							</Button>
						</DialogFooter>
					</DialogContent>
				</Dialog>
			</div>
		</DashboardLayout>
	);
}
