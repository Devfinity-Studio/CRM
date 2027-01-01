"use client";

import { CreditCard, Loader2, Plus, Receipt } from "lucide-react";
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

export default function ReceiptsAndPaymentsPage() {
	const utils = api.useUtils();
	const { data: receipts, isLoading } = api.commercial.listReceipts.useQuery();
	const { data: invoicesData } = api.billing.getInvoices.useQuery();

	const [open, setOpen] = useState(false);
	const [invoiceId, setInvoiceId] = useState("");
	const [amount, setAmount] = useState(0);
	const [method, setMethod] = useState<
		"BANK_TRANSFER" | "CREDIT_CARD" | "CASH" | "CHECK"
	>("BANK_TRANSFER");
	const [referenceNumber, setReferenceNumber] = useState("");
	const [notes, setNotes] = useState("");

	const recordMutation = api.commercial.recordReceipt.useMutation({
		onSuccess: () => {
			toast.success("Payment receipt recorded");
			setOpen(false);
			setInvoiceId("");
			setAmount(0);
			setReferenceNumber("");
			setNotes("");
			void utils.commercial.listReceipts.invalidate();
			void utils.billing.getInvoices.invalidate();
		},
		onError: (err) => toast.error(err.message),
	});

	const unpaidInvoices =
		invoicesData?.filter((i) => i.balanceDue > 0 && i.status !== "CANCELLED") ??
		[];

	return (
		<DashboardLayout>
			<div className="space-y-6">
				<div className="flex flex-wrap items-center justify-between gap-4">
					<div>
						<h1 className="text-2xl font-bold tracking-tight">
							Receipts &amp; Payments
						</h1>
						<p className="text-muted-foreground text-sm">
							Record incoming customer payments, issue receipt references, and
							reconcile invoice balances.
						</p>
					</div>
					<Button className="rounded-xl" onClick={() => setOpen(true)}>
						<Plus className="mr-2 h-4 w-4" />
						Record Receipt
					</Button>
				</div>

				<Card className="rounded-2xl">
					<CardHeader>
						<CardTitle className="flex items-center gap-2 text-base">
							<Receipt className="text-primary h-4 w-4" />
							Receipts Register
						</CardTitle>
					</CardHeader>
					<CardContent>
						{isLoading ? (
							<div className="flex justify-center py-10">
								<Loader2 className="text-primary h-6 w-6 animate-spin" />
							</div>
						) : !receipts?.length ? (
							<p className="text-muted-foreground py-8 text-center text-sm">
								No payments or receipts recorded yet.
							</p>
						) : (
							<div className="overflow-x-auto">
								<table className="w-full text-left text-sm">
									<thead>
										<tr className="border-border/60 text-muted-foreground border-b text-xs uppercase">
											<th className="py-2.5 pr-4">Date</th>
											<th className="py-2.5 pr-4">Receipt Ref</th>
											<th className="py-2.5 pr-4">Invoice</th>
											<th className="py-2.5 pr-4">Party</th>
											<th className="py-2.5 pr-4">Method</th>
											<th className="py-2.5 text-right">Amount</th>
										</tr>
									</thead>
									<tbody className="divide-border/50 divide-y">
										{receipts.map((r) => (
											<tr key={r.id}>
												<td className="py-3 pr-4 text-xs">
													{new Date(r.paymentDate).toLocaleDateString()}
												</td>
												<td className="py-3 pr-4 font-mono text-xs font-semibold">
													{r.referenceNumber || r.id.slice(0, 8)}
												</td>
												<td className="py-3 pr-4 font-medium">
													{r.invoiceNumber}
												</td>
												<td className="py-3 pr-4 text-xs">{r.companyName}</td>
												<td className="py-3 pr-4">
													<Badge variant="outline">{r.paymentMethod}</Badge>
												</td>
												<td className="py-3 text-right font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
													{new Intl.NumberFormat("en-IN", {
														style: "currency",
														currency: r.currency || "INR",
													}).format(r.amount)}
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
					<DialogContent className="rounded-2xl sm:max-w-md">
						<DialogHeader>
							<DialogTitle className="flex items-center gap-2">
								<CreditCard className="text-primary h-5 w-5" />
								Record Payment Receipt
							</DialogTitle>
						</DialogHeader>
						<div className="space-y-3 py-2">
							<div>
								<Label>Invoice</Label>
								<select
									className="border-input bg-background mt-1 w-full rounded-md border px-3 py-2 text-sm"
									onChange={(e) => {
										const id = e.target.value;
										setInvoiceId(id);
										const found = unpaidInvoices.find((i) => i.id === id);
										if (found) setAmount(found.balanceDue);
									}}
									value={invoiceId}
								>
									<option value="">Select unpaid invoice</option>
									{unpaidInvoices.map((inv) => (
										<option key={inv.id} value={inv.id}>
											{inv.invoiceNumber} — Due: ₹{inv.balanceDue}
										</option>
									))}
								</select>
							</div>
							<div className="grid grid-cols-2 gap-3">
								<div>
									<Label>Amount (₹)</Label>
									<Input
										min={1}
										onChange={(e) => setAmount(Number(e.target.value))}
										type="number"
										value={amount}
									/>
								</div>
								<div>
									<Label>Method</Label>
									<select
										className="border-input bg-background mt-1 w-full rounded-md border px-3 py-2 text-sm"
										onChange={(e) =>
											setMethod(
												e.target.value as
													| "BANK_TRANSFER"
													| "CREDIT_CARD"
													| "CASH"
													| "CHECK",
											)
										}
										value={method}
									>
										<option value="BANK_TRANSFER">Bank Transfer / UPI</option>
										<option value="CREDIT_CARD">Card</option>
										<option value="CASH">Cash</option>
										<option value="CHECK">Cheque</option>
									</select>
								</div>
							</div>
							<div>
								<Label>Reference / UTR No.</Label>
								<Input
									onChange={(e) => setReferenceNumber(e.target.value)}
									placeholder="Optional UTR / transaction ID"
									value={referenceNumber}
								/>
							</div>
							<div>
								<Label>Notes</Label>
								<Input
									onChange={(e) => setNotes(e.target.value)}
									placeholder="Payment notes"
									value={notes}
								/>
							</div>
						</div>
						<DialogFooter>
							<Button onClick={() => setOpen(false)} variant="outline">
								Cancel
							</Button>
							<Button
								disabled={recordMutation.isPending}
								onClick={() => {
									if (!invoiceId || amount <= 0) {
										toast.error("Select an invoice and enter a valid amount");
										return;
									}
									recordMutation.mutate({
										invoiceId,
										amount,
										paymentMethod: method,
										referenceNumber: referenceNumber || undefined,
										notes: notes || undefined,
									});
								}}
							>
								Save Receipt
							</Button>
						</DialogFooter>
					</DialogContent>
				</Dialog>
			</div>
		</DashboardLayout>
	);
}
