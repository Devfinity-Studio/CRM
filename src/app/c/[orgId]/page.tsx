"use client";

import { Minus, Plus, Receipt, ShoppingBag, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type React from "react";
import { useState } from "react";
import { toast } from "sonner";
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
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { api } from "~/trpc/react";

export default function PublicCataloguePage() {
	const { orgId } = useParams<{ orgId: string }>();
	const { data, isLoading } = api.public.getCatalogue.useQuery({ orgId });
	const submitRequest = api.public.submitQuoteRequest.useMutation({
		onSuccess: () => {
			toast.success("Quote request submitted successfully!");
			setCart({});
			setCheckoutOpen(false);
		},
		onError: (err) => {
			toast.error(`Error: ${err.message}`);
		},
	});

	const [cart, setCart] = useState<
		Record<string, { product: any; quantity: number }>
	>({});
	const [checkoutOpen, setCheckoutOpen] = useState(false);
	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [phone, setPhone] = useState("");

	if (isLoading)
		return (
			<div className="text-muted-foreground flex min-h-dvh items-center justify-center p-12 text-center">
				Loading Catalogue...
			</div>
		);
	if (!data)
		return (
			<div className="text-destructive flex min-h-dvh items-center justify-center p-12 text-center">
				Catalogue not found.
			</div>
		);

	const handleAddToCart = (product: any) => {
		setCart((prev) => ({
			...prev,
			[product.id]: {
				product,
				quantity: (prev[product.id]?.quantity || 0) + 1,
			},
		}));
		toast.success(`${product.name} added to cart`);
	};

	const cartItems = Object.values(cart);
	const totalItems = cartItems.reduce((acc, curr) => acc + curr.quantity, 0);

	const handleSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		if (cartItems.length === 0) return toast.error("Cart is empty");

		submitRequest.mutate({
			orgId,
			name,
			email,
			phone,
			items: cartItems.map((item) => ({
				productId: item.product.id,
				quantity: item.quantity,
				price: item.product.unitPrice,
			})),
		});
	};

	return (
		<div className="bg-background flex min-h-dvh flex-col">
			<header className="border-border/70 bg-card/85 sticky top-0 z-20 border-b backdrop-blur-md">
				<div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
					<div>
						<h1 className="text-foreground text-lg font-bold tracking-tight sm:text-xl">
							{data.organization.name}
						</h1>
						<p className="text-muted-foreground text-xs">
							Product & Service Catalog
						</p>
					</div>

					<div className="flex items-center gap-2">
						<Link href={`/c/${orgId}/portal`}>
							<Button
								className="min-h-[44px] rounded-xl sm:min-h-9"
								variant="outline"
							>
								<Receipt className="mr-2 h-4 w-4" />
								Billing Portal
							</Button>
						</Link>
						<Dialog onOpenChange={setCheckoutOpen} open={checkoutOpen}>
							<DialogTrigger asChild>
								<Button className="relative min-h-[44px] rounded-xl sm:min-h-9">
									<ShoppingBag className="mr-2 h-4 w-4" />
									<span>Request Quote</span>
									{totalItems > 0 && (
										<span className="bg-primary text-primary-foreground absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full font-mono text-[11px] font-bold shadow-sm">
											{totalItems}
										</span>
									)}
								</Button>
							</DialogTrigger>
							<DialogContent className="sm:max-w-md">
								<DialogHeader>
									<DialogTitle>Submit Quote Request</DialogTitle>
									<DialogDescription className="text-xs">
										Send your requested items to {data.organization.name} for an
										official proposal.
									</DialogDescription>
								</DialogHeader>
								{cartItems.length === 0 ? (
									<div className="text-muted-foreground py-8 text-center text-xs">
										Your cart is empty. Add catalog items below to request a
										quote.
									</div>
								) : (
									<form className="mt-2 space-y-4" onSubmit={handleSubmit}>
										<div className="space-y-1.5">
											<Label className="text-xs">Your Name</Label>
											<Input
												className="h-10 text-sm"
												onChange={(e) => setName(e.target.value)}
												required
												value={name}
											/>
										</div>
										<div className="space-y-1.5">
											<Label className="text-xs">Email Address</Label>
											<Input
												className="h-10 text-sm"
												onChange={(e) => setEmail(e.target.value)}
												required
												type="email"
												value={email}
											/>
										</div>
										<div className="space-y-1.5">
											<Label className="text-xs">Phone (Optional)</Label>
											<Input
												className="h-10 text-sm"
												onChange={(e) => setPhone(e.target.value)}
												value={phone}
											/>
										</div>

										<div className="border-border/70 bg-muted/30 max-h-48 space-y-2 overflow-y-auto rounded-xl border p-3">
											{cartItems.map((item) => (
												<div
													className="flex items-center justify-between text-xs"
													key={item.product.id}
												>
													<span className="text-foreground font-medium">
														{item.quantity}× {item.product.name}
													</span>
													<span className="text-foreground font-mono font-semibold">
														$
														{(
															(item.product.unitPrice * item.quantity) /
															100
														).toFixed(2)}
													</span>
												</div>
											))}
										</div>

										<Button
											className="min-h-[44px] w-full rounded-xl"
											disabled={submitRequest.isPending}
											type="submit"
										>
											{submitRequest.isPending
												? "Submitting..."
												: "Send Request"}
										</Button>
									</form>
								)}
							</DialogContent>
						</Dialog>
					</div>
				</div>
			</header>

			<main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
				{data.products.length === 0 ? (
					<div className="border-border/70 bg-card/50 rounded-3xl border border-dashed py-20 text-center">
						<p className="text-muted-foreground text-sm">
							No products currently available in this catalog.
						</p>
					</div>
				) : (
					<div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
						{data.products.map((product) => (
							<Card
								className="border-border/70 bg-card/85 flex flex-col rounded-3xl border shadow-sm backdrop-blur-md"
								key={product.id}
							>
								<CardHeader className="p-5 pb-2">
									<CardTitle className="text-foreground text-base font-bold">
										{product.name}
									</CardTitle>
									<CardDescription className="font-mono text-xs">
										{product.sku || "SERVICE"}
									</CardDescription>
								</CardHeader>
								<CardContent className="flex-1 p-5 pt-0">
									<p className="text-muted-foreground line-clamp-3 text-xs">
										{product.description || "No description provided."}
									</p>
								</CardContent>
								<CardFooter className="border-border/60 flex items-center justify-between border-t p-5 pt-4">
									<span className="text-foreground font-mono text-sm font-bold">
										${(product.unitPrice / 100).toFixed(2)}
									</span>
									<Button
										className="min-h-[44px] rounded-xl sm:min-h-9"
										onClick={() => handleAddToCart(product)}
										size="sm"
									>
										Add to Cart
									</Button>
								</CardFooter>
							</Card>
						))}
					</div>
				)}
			</main>
		</div>
	);
}
