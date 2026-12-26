"use client";

import {
	CreditCard,
	ExternalLink,
	FileText,
	Loader2,
	Pause,
	Play,
	Receipt,
	RefreshCw,
	XCircle,
} from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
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

function formatCurrency(cents: number, currency = "USD") {
	return new Intl.NumberFormat("en-US", {
		style: "currency",
		currency: currency.toUpperCase(),
	}).format(cents / 100);
}

export default function ClientSelfServePortalPage() {
	const { orgId } = useParams<{ orgId: string }>();
	const searchParams = useSearchParams();
	const initialEmail = searchParams.get("email") ?? "";

	const [emailInput, setEmailInput] = useState(initialEmail);
	const [activeEmail, setActiveEmail] = useState(initialEmail);

	const { data, isLoading, error, refetch } =
		api.public.getClientPortalOverview.useQuery(
			{ orgId, email: activeEmail },
			{ enabled: Boolean(orgId && activeEmail), retry: false },
		);

	const subMutation = api.public.updateClientSubscriptionStatus.useMutation({
		onSuccess: (res) => {
			toast.success(`Subscription updated to ${res.status}`);
			refetch();
		},
		onError: (err) => {
			toast.error(err.message || "Failed to update subscription");
		},
	});

	const handleLookup = (e: React.FormEvent) => {
		e.preventDefault();
		if (!emailInput.trim()) return;
		setActiveEmail(emailInput.trim().toLowerCase());
	};

	return (
		<div className="bg-background min-h-dvh px-4 py-10 sm:px-6 lg:px-8">
			<div className="mx-auto max-w-5xl space-y-6">
				<div className="flex flex-wrap items-center justify-between gap-4">
					<div>
						<p className="text-primary font-mono text-xs uppercase">
							Client Self-Serve Portal
						</p>
						<h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
							{data?.organization.name || "Billing & Subscriptions"}
						</h1>
						<p className="text-muted-foreground text-xs sm:text-sm">
							Manage your recurring subscriptions, pay open invoices, and
							download payment receipts.
						</p>
					</div>
					<Link href={`/c/${orgId}`}>
						<Button size="sm" variant="outline">
							Back to Catalog
						</Button>
					</Link>
				</div>

				<Card className="border-border/70 bg-card/80 backdrop-blur-sm">
					<CardHeader>
						<CardTitle className="text-base">
							Access Your Billing Account
						</CardTitle>
						<CardDescription>
							Enter the billing or contact email associated with your account.
						</CardDescription>
					</CardHeader>
					<CardContent>
						<form
							className="flex flex-col gap-3 sm:flex-row sm:items-end"
							onSubmit={handleLookup}
						>
							<div className="flex-1 space-y-1.5">
								<Label htmlFor="portal-email">Client Email</Label>
								<Input
									id="portal-email"
									onChange={(e) => setEmailInput(e.target.value)}
									placeholder="billing@company.com"
									required
									type="email"
									value={emailInput}
								/>
							</div>
							<Button type="submit">Load Billing Portal</Button>
						</form>
					</CardContent>
				</Card>

				{isLoading && (
					<div className="text-muted-foreground flex items-center gap-2 py-8 text-sm">
						<Loader2 className="h-4 w-4 animate-spin" />
						Loading your subscriptions and invoices...
					</div>
				)}

				{error && activeEmail && (
					<Card className="border-destructive/30 bg-destructive/5">
						<CardHeader>
							<CardTitle className="text-destructive text-base">
								Account Not Found
							</CardTitle>
							<CardDescription>{error.message}</CardDescription>
						</CardHeader>
					</Card>
				)}

				{data && (
					<div className="space-y-6">
						{/* Recurring Subscriptions */}
						<Card className="border-border/70 bg-card/80 backdrop-blur-sm">
							<CardHeader>
								<CardTitle className="flex items-center gap-2 text-lg">
									<RefreshCw className="text-primary h-5 w-5" />
									Recurring Subscriptions
								</CardTitle>
								<CardDescription>
									Account: {data.company.name} ({data.company.email})
								</CardDescription>
							</CardHeader>
							<CardContent>
								{data.subscriptions.length === 0 ? (
									<p className="text-muted-foreground text-sm">
										No active recurring subscriptions found.
									</p>
								) : (
									<div className="space-y-3">
										{data.subscriptions.map((sub) => (
											<div
												className="border-border/60 bg-muted/25 flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center"
												key={sub.id}
											>
												<div>
													<div className="flex items-center gap-2">
														<span className="text-sm font-semibold">
															{sub.productName}
														</span>
														<Badge
															variant={
																sub.status === "ACTIVE"
																	? "default"
																	: "secondary"
															}
														>
															{sub.status}
														</Badge>
													</div>
													<p className="text-muted-foreground mt-1 text-xs">
														{formatCurrency(
															sub.price,
															data.organization.baseCurrency,
														)}{" "}
														/ {sub.billingCycle} · Next renewal:{" "}
														{new Date(sub.nextRenewalDate).toLocaleDateString()}
													</p>
												</div>

												<div className="flex flex-wrap gap-2">
													{sub.status !== "ACTIVE" && (
														<Button
															disabled={subMutation.isPending}
															onClick={() =>
																subMutation.mutate({
																	orgId,
																	email: activeEmail,
																	subscriptionId: sub.id,
																	action: "REACTIVATE",
																})
															}
															size="sm"
															type="button"
														>
															<Play className="mr-1.5 h-3.5 w-3.5" />
															Reactivate
														</Button>
													)}
													{sub.status !== "CANCELLED" && (
														<Button
															disabled={subMutation.isPending}
															onClick={() =>
																subMutation.mutate({
																	orgId,
																	email: activeEmail,
																	subscriptionId: sub.id,
																	action: "CANCEL",
																})
															}
															size="sm"
															type="button"
															variant="destructive"
														>
															<XCircle className="mr-1.5 h-3.5 w-3.5" />
															Cancel
														</Button>
													)}
												</div>
											</div>
										))}
									</div>
								)}
							</CardContent>
						</Card>

						<div className="grid gap-6 lg:grid-cols-2">
							{/* Invoices */}
							<Card className="border-border/70 bg-card/80 backdrop-blur-sm">
								<CardHeader>
									<CardTitle className="flex items-center gap-2 text-lg">
										<FileText className="text-primary h-5 w-5" />
										Invoices
									</CardTitle>
								</CardHeader>
								<CardContent>
									{data.invoices.length === 0 ? (
										<p className="text-muted-foreground text-sm">
											No invoices issued yet.
										</p>
									) : (
										<div className="space-y-3">
											{data.invoices.map((inv) => (
												<div
													className="border-border/60 flex items-center justify-between gap-3 rounded-xl border p-3"
													key={inv.id}
												>
													<div>
														<div className="flex items-center gap-2">
															<span className="text-sm font-medium">
																{inv.invoiceNumber}
															</span>
															<Badge variant="outline">{inv.status}</Badge>
														</div>
														<p className="text-muted-foreground text-xs">
															Due {new Date(inv.dueDate).toLocaleDateString()} ·
															Balance:{" "}
															{formatCurrency(inv.balanceDue, inv.currency)}
														</p>
													</div>
													<Link href={`/public/invoice/${inv.id}`}>
														<Button size="sm" variant="outline">
															<CreditCard className="mr-1.5 h-3.5 w-3.5" />
															{inv.balanceDue > 0 ? "View & Pay" : "View"}
														</Button>
													</Link>
												</div>
											))}
										</div>
									)}
								</CardContent>
							</Card>

							{/* Downloadable Payment Receipts */}
							<Card className="border-border/70 bg-card/80 backdrop-blur-sm">
								<CardHeader>
									<CardTitle className="flex items-center gap-2 text-lg">
										<Receipt className="text-primary h-5 w-5" />
										Payment Receipts
									</CardTitle>
								</CardHeader>
								<CardContent>
									{data.payments.length === 0 ? (
										<p className="text-muted-foreground text-sm">
											No recorded payments yet.
										</p>
									) : (
										<div className="space-y-3">
											{data.payments.map((pay) => (
												<div
													className="border-border/60 flex items-center justify-between gap-3 rounded-xl border p-3"
													key={pay.id}
												>
													<div>
														<p className="text-sm font-semibold">
															{formatCurrency(pay.amount, pay.currency)}
														</p>
														<p className="text-muted-foreground text-xs">
															{new Date(pay.paymentDate).toLocaleDateString()} ·{" "}
															{pay.paymentMethod.replace("_", " ")}
															{pay.referenceNumber
																? ` · ${pay.referenceNumber}`
																: ""}
														</p>
													</div>
													<Link href={`/public/receipt/${pay.id}`}>
														<Button size="sm" variant="outline">
															<ExternalLink className="mr-1.5 h-3.5 w-3.5" />
															Receipt
														</Button>
													</Link>
												</div>
											))}
										</div>
									)}
								</CardContent>
							</Card>
						</div>
					</div>
				)}
			</div>
		</div>
	);
}
