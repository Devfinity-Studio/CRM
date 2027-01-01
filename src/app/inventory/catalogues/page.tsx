"use client";

import {
	BookImage,
	Copy,
	ExternalLink,
	Loader2,
	Plus,
	Trash2,
} from "lucide-react";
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

export default function ProductCataloguesPage() {
	const utils = api.useUtils();
	const { data: catalogues, isLoading } =
		api.commercial.listCatalogues.useQuery();
	const { data: products } = api.billing.getProducts.useQuery();

	const [open, setOpen] = useState(false);
	const [title, setTitle] = useState("");
	const [description, setDescription] = useState("");
	const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);

	const createMutation = api.commercial.createCatalogue.useMutation({
		onSuccess: () => {
			toast.success("Product catalogue created");
			setOpen(false);
			setTitle("");
			setDescription("");
			setSelectedProductIds([]);
			void utils.commercial.listCatalogues.invalidate();
		},
		onError: (err) => toast.error(err.message),
	});

	const toggleMutation = api.commercial.toggleCataloguePublic.useMutation({
		onSuccess: () => {
			toast.success("Catalogue visibility updated");
			void utils.commercial.listCatalogues.invalidate();
		},
	});

	const deleteMutation = api.commercial.deleteCatalogue.useMutation({
		onSuccess: () => {
			toast.success("Catalogue deleted");
			void utils.commercial.listCatalogues.invalidate();
		},
	});

	const toggleProduct = (id: string) => {
		setSelectedProductIds((prev) =>
			prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
		);
	};

	return (
		<DashboardLayout>
			<div className="space-y-6">
				<div className="flex flex-wrap items-center justify-between gap-4">
					<div>
						<h1 className="text-2xl font-bold tracking-tight">
							Product Catalogues
						</h1>
						<p className="text-muted-foreground text-sm">
							Curate shareable digital product brochures for WhatsApp, email,
							and ad landing links.
						</p>
					</div>
					<Button className="rounded-xl" onClick={() => setOpen(true)}>
						<Plus className="mr-2 h-4 w-4" />
						New Catalogue
					</Button>
				</div>

				<div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
					{isLoading ? (
						<div className="col-span-full flex justify-center py-10">
							<Loader2 className="text-primary h-6 w-6 animate-spin" />
						</div>
					) : !catalogues?.length ? (
						<Card className="col-span-full rounded-2xl">
							<CardContent className="text-muted-foreground py-10 text-center text-sm">
								No product catalogues created yet. Click &quot;New
								Catalogue&quot; to publish your first shareable brochure.
							</CardContent>
						</Card>
					) : (
						catalogues.map((cat) => {
							const itemCount = Array.isArray(cat.productIds)
								? cat.productIds.length
								: 0;
							const publicUrl =
								typeof window !== "undefined"
									? `${window.location.origin}/public/catalogue/${cat.id}`
									: `/public/catalogue/${cat.id}`;
							return (
								<Card
									className="flex flex-col justify-between rounded-2xl"
									key={cat.id}
								>
									<CardHeader>
										<div className="flex items-start justify-between gap-2">
											<CardTitle className="flex items-center gap-2 text-base">
												<BookImage className="text-primary h-4 w-4" />
												{cat.title}
											</CardTitle>
											<Badge variant={cat.isPublic ? "default" : "secondary"}>
												{cat.isPublic ? "Public" : "Private"}
											</Badge>
										</div>
										<p className="text-muted-foreground text-xs">
											{cat.description || `${itemCount} featured item(s)`}
										</p>
									</CardHeader>
									<CardContent className="flex flex-wrap items-center gap-2 pt-0">
										<Button
											onClick={() => {
												void navigator.clipboard.writeText(publicUrl);
												toast.success("Public catalogue link copied");
											}}
											size="sm"
											variant="outline"
										>
											<Copy className="mr-1.5 h-3.5 w-3.5" />
											Copy Link
										</Button>
										<Button asChild size="sm" variant="outline">
											<a
												href={`/public/catalogue/${cat.id}`}
												rel="noreferrer"
												target="_blank"
											>
												<ExternalLink className="mr-1.5 h-3.5 w-3.5" />
												Preview
											</a>
										</Button>
										<Button
											onClick={() =>
												toggleMutation.mutate({
													id: cat.id,
													isPublic: !cat.isPublic,
												})
											}
											size="sm"
											variant="ghost"
										>
											{cat.isPublic ? "Make Private" : "Publish"}
										</Button>
										<Button
											onClick={() => deleteMutation.mutate({ id: cat.id })}
											size="sm"
											variant="ghost"
										>
											<Trash2 className="h-4 w-4 text-rose-500" />
										</Button>
									</CardContent>
								</Card>
							);
						})
					)}
				</div>

				<Dialog onOpenChange={setOpen} open={open}>
					<DialogContent className="rounded-2xl sm:max-w-lg">
						<DialogHeader>
							<DialogTitle>Create Shareable Product Catalogue</DialogTitle>
						</DialogHeader>
						<div className="space-y-3 py-2">
							<div>
								<Label>Catalogue Title</Label>
								<Input
									onChange={(e) => setTitle(e.target.value)}
									placeholder="e.g. 2027 Wholesale Price List"
									value={title}
								/>
							</div>
							<div>
								<Label>Description</Label>
								<Input
									onChange={(e) => setDescription(e.target.value)}
									placeholder="Brief brochure intro..."
									value={description}
								/>
							</div>
							<div>
								<Label>Select Products ({selectedProductIds.length})</Label>
								<div className="mt-1.5 max-h-48 space-y-1.5 overflow-y-auto rounded-xl border p-2">
									{!products?.length ? (
										<p className="text-muted-foreground p-2 text-xs">
											No products in inventory yet. Add products under Inventory
											first.
										</p>
									) : (
										products.map((prod) => (
											<label
												className="hover:bg-muted/50 flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-sm"
												key={prod.id}
											>
												<span className="flex items-center gap-2">
													<input
														checked={selectedProductIds.includes(prod.id)}
														onChange={() => toggleProduct(prod.id)}
														type="checkbox"
													/>
													{prod.name}
												</span>
												<span className="text-muted-foreground text-xs tabular-nums">
													₹{prod.unitPrice}
												</span>
											</label>
										))
									)}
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
									if (!title.trim() || selectedProductIds.length === 0) {
										toast.error(
											"Enter a title and select at least one product",
										);
										return;
									}
									createMutation.mutate({
										title,
										description: description || undefined,
										productIds: selectedProductIds,
									});
								}}
							>
								Create Catalogue
							</Button>
						</DialogFooter>
					</DialogContent>
				</Dialog>
			</div>
		</DashboardLayout>
	);
}
