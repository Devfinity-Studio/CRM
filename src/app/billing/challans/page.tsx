"use client";

import {
	ArrowRight,
	CheckCircle2,
	Loader2,
	Plus,
	Trash2,
	Truck,
} from "lucide-react";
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

export default function DeliveryChallansPage() {
	const router = useRouter();
	const utils = api.useUtils();
	const { data: challans, isLoading } = api.commercial.listChallans.useQuery();
	const { data: companiesData } = api.crm.getCompanies.useQuery();

	const [open, setOpen] = useState(false);
	const [companyId, setCompanyId] = useState("");
	const [transporterName, setTransporterName] = useState("");
	const [vehicleNumber, setVehicleNumber] = useState("");
	const [dispatchAddress, setDispatchAddress] = useState("");
	const [itemDesc, setItemDesc] = useState("");
	const [itemQty, setItemQty] = useState(1);
	const [itemPrice, setItemPrice] = useState(0);

	const createMutation = api.commercial.createChallan.useMutation({
		onSuccess: () => {
			toast.success("Delivery challan created");
			setOpen(false);
			setTransporterName("");
			setVehicleNumber("");
			setDispatchAddress("");
			setItemDesc("");
			void utils.commercial.listChallans.invalidate();
		},
		onError: (err) => toast.error(err.message),
	});

	const statusMutation = api.commercial.updateChallanStatus.useMutation({
		onSuccess: () => {
			toast.success("Challan status updated");
			void utils.commercial.listChallans.invalidate();
		},
	});

	const convertMutation = api.commercial.convertChallanToInvoice.useMutation({
		onSuccess: (res) => {
			toast.success(`Converted to Invoice ${res.invoiceNumber ?? ""}`);
			void utils.commercial.listChallans.invalidate();
			if (res.invoiceId) router.push(`/billing/invoice/${res.invoiceId}`);
		},
		onError: (err) => toast.error(err.message),
	});

	const deleteMutation = api.commercial.deleteChallan.useMutation({
		onSuccess: () => {
			toast.success("Challan deleted");
			void utils.commercial.listChallans.invalidate();
		},
	});

	return (
		<DashboardLayout>
			<div className="space-y-6">
				<div className="flex flex-wrap items-center justify-between gap-4">
					<div>
						<h1 className="text-2xl font-bold tracking-tight">
							Delivery Challans
						</h1>
						<p className="text-muted-foreground text-sm">
							Track goods dispatch, transport details, delivery confirmation,
							and convert challans into tax invoices.
						</p>
					</div>
					<Button className="rounded-xl" onClick={() => setOpen(true)}>
						<Plus className="mr-2 h-4 w-4" />
						New Delivery Challan
					</Button>
				</div>

				<Card className="rounded-2xl">
					<CardHeader>
						<CardTitle className="flex items-center gap-2 text-base">
							<Truck className="text-primary h-4 w-4" />
							Dispatch &amp; Challan Register
						</CardTitle>
					</CardHeader>
					<CardContent>
						{isLoading ? (
							<div className="flex justify-center py-10">
								<Loader2 className="text-primary h-6 w-6 animate-spin" />
							</div>
						) : !challans?.length ? (
							<p className="text-muted-foreground py-8 text-center text-sm">
								No delivery challans yet. Create your first challan above.
							</p>
						) : (
							<div className="overflow-x-auto">
								<table className="w-full text-left text-sm">
									<thead>
										<tr className="border-border/60 text-muted-foreground border-b text-xs uppercase">
											<th className="py-2.5 pr-4">Challan No.</th>
											<th className="py-2.5 pr-4">Party</th>
											<th className="py-2.5 pr-4">Transporter / Vehicle</th>
											<th className="py-2.5 pr-4">Status</th>
											<th className="py-2.5 text-right">Actions</th>
										</tr>
									</thead>
									<tbody className="divide-border/50 divide-y">
										{challans.map((c) => (
											<tr key={c.id}>
												<td className="py-3 pr-4 font-mono text-xs font-semibold">
													{c.challanNumber}
												</td>
												<td className="py-3 pr-4 font-medium">
													{c.companyName}
												</td>
												<td className="text-muted-foreground py-3 pr-4 text-xs">
													{c.transporterName || "—"}
													{c.vehicleNumber ? ` (${c.vehicleNumber})` : ""}
												</td>
												<td className="py-3 pr-4">
													<Badge variant="outline">{c.status}</Badge>
												</td>
												<td className="flex justify-end gap-2 py-3">
													{c.status === "DRAFT" && (
														<Button
															onClick={() =>
																statusMutation.mutate({
																	id: c.id,
																	status: "DISPATCHED",
																})
															}
															size="sm"
															variant="outline"
														>
															Mark Dispatched
														</Button>
													)}
													{c.status === "DISPATCHED" && (
														<Button
															onClick={() =>
																statusMutation.mutate({
																	id: c.id,
																	status: "DELIVERED",
																})
															}
															size="sm"
															variant="outline"
														>
															<CheckCircle2 className="mr-1.5 h-3.5 w-3.5 text-emerald-500" />
															Mark Delivered
														</Button>
													)}
													{c.status !== "CONVERTED" && (
														<Button
															onClick={() =>
																convertMutation.mutate({ id: c.id })
															}
															size="sm"
															variant="outline"
														>
															Convert to Invoice
															<ArrowRight className="ml-1.5 h-3.5 w-3.5" />
														</Button>
													)}
													<Button
														onClick={() => deleteMutation.mutate({ id: c.id })}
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
							<DialogTitle>Create Delivery Challan</DialogTitle>
						</DialogHeader>
						<div className="space-y-3 py-2">
							<div>
								<Label>Party / Client</Label>
								<select
									className="border-input bg-background mt-1 w-full rounded-md border px-3 py-2 text-sm"
									onChange={(e) => setCompanyId(e.target.value)}
									value={companyId}
								>
									<option value="">Select client (optional)</option>
									{companiesData?.map((c) => (
										<option key={c.id} value={c.id}>
											{c.name}
										</option>
									))}
								</select>
							</div>
							<div className="grid grid-cols-2 gap-3">
								<div>
									<Label>Transporter Name</Label>
									<Input
										onChange={(e) => setTransporterName(e.target.value)}
										placeholder="e.g. BlueDart Freight"
										value={transporterName}
									/>
								</div>
								<div>
									<Label>Vehicle Number</Label>
									<Input
										onChange={(e) => setVehicleNumber(e.target.value)}
										placeholder="e.g. MH12AB1234"
										value={vehicleNumber}
									/>
								</div>
							</div>
							<div>
								<Label>Dispatch Address</Label>
								<Input
									onChange={(e) => setDispatchAddress(e.target.value)}
									placeholder="Delivery destination"
									value={dispatchAddress}
								/>
							</div>
							<div className="grid grid-cols-3 gap-2">
								<div className="col-span-3 sm:col-span-1">
									<Label>Item</Label>
									<Input
										onChange={(e) => setItemDesc(e.target.value)}
										placeholder="Item / SKU"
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
									<Label>Value (₹)</Label>
									<Input
										min={0}
										onChange={(e) => setItemPrice(Number(e.target.value))}
										type="number"
										value={itemPrice}
									/>
								</div>
							</div>
						</div>
						<DialogFooter>
							<Button onClick={() => setOpen(false)} variant="outline">
								Cancel
							</Button>
							<Button
								disabled={createMutation.isPending}
								onClick={() => {
									if (!itemDesc.trim()) {
										toast.error("Add at least one item");
										return;
									}
									createMutation.mutate({
										companyId: companyId || undefined,
										transporterName: transporterName || undefined,
										vehicleNumber: vehicleNumber || undefined,
										dispatchAddress: dispatchAddress || undefined,
										lineItems: [
											{
												description: itemDesc,
												quantity: Number(itemQty) || 1,
												unitPrice: Number(itemPrice) || 0,
											},
										],
									});
								}}
							>
								Create Challan
							</Button>
						</DialogFooter>
					</DialogContent>
				</Dialog>
			</div>
		</DashboardLayout>
	);
}
