"use client";

import { format } from "date-fns";
import { CheckCircle2, CreditCard, Loader2, Printer } from "lucide-react";
import { useRef, useState } from "react";
import { useReactToPrint } from "react-to-print";
import { QuoteSignDialog } from "~/components/public/quote-sign-dialog";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { amountToWords } from "~/lib/number-to-words";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { amountToWords } from "~/lib/number-to-words";
import { api } from "~/trpc/react";

interface DocumentLineItem {
	id?: string;
	name: string;
	description?: string;
	quantity: number;
	unitPrice: number;
	amount: number;
}

interface DocumentPayment {
	id: string;
	paymentDate: Date | string;
	paymentMethod: string;
	amount: number;
}

interface DocumentData {
	id?: string;
	signedAt?: Date | string;
	quoteNumber?: string;
	invoiceNumber?: string;
	version?: number;
	date?: Date | string;
	createdAt?: Date | string;
	dueDate?: Date | string;
	status?: string;
	subtotal?: number;
	totalAmount?: number;
	taxPercent?: number;
	taxAmount?: number;
	amountPaid?: number;
	balanceDue?: number;
	currency?: string;
	exchangeRate?: string | number;
	baseCurrencyTotal?: string | number;
	notes?: string;
	signatureData?: string;
	signatureName?: string;
	organization?: {
		name?: string;
		logoUrl?: string;
		currency?: string;
		baseCurrency?: string;
	};
	activeGateways?: Array<{
		provider: "RAZORPAY" | "STRIPE";
		publicKey: string;
		isTestMode: boolean;
	}>;
	company?: {
		name?: string;
		addressLine1?: string;
		addressLine2?: string;
		addressCity?: string;
		addressState?: string;
		addressZip?: string;
	};
	contactEmail?: string;
	contactPhone?: string;
	lineItems?: DocumentLineItem[];
	terms?: Array<string | { text: string }>;
	payments?: DocumentPayment[];
}

interface DocumentViewerProps {
	type: "quote" | "invoice";
	data: DocumentData;
}

export function DocumentViewer({ type, data }: DocumentViewerProps) {
	const printRef = useRef<HTMLDivElement>(null);

	const handlePrint = useReactToPrint({
		contentRef: printRef,
		documentTitle: `${type === "quote" ? "Quote" : "Invoice"}_${data.quoteNumber || data.invoiceNumber}`,
	});

	const numberStr = data.quoteNumber || data.invoiceNumber;
	const formattedNumber =
		data.version && data.version > 1
			? `${numberStr}-v${data.version}`
			: numberStr;

	const issueDate = data.date || data.createdAt;
	const dueDate = data.dueDate;

	const items = Array.isArray(data.lineItems) ? data.lineItems : [];

	const [signedState, setSignedState] = useState<{
		signatureData: string;
		signatureName: string;
	} | null>(null);

	const isSigned =
		data.status === "ACCEPTED" ||
		data.status === "SIGNED" ||
		!!signedState ||
		!!data.signedAt;

	const effectiveSignature = signedState?.signatureData || data.signatureData;
	const effectiveSignerName = signedState?.signatureName || data.signatureName;

	const docCurrency = (
		data.currency ||
		data.organization?.currency ||
		"USD"
	).toUpperCase();
	const baseCurrency = (
		data.organization?.baseCurrency ||
		data.organization?.currency ||
		docCurrency
	).toUpperCase();
	const isExportInvoice =
		type === "invoice" &&
		docCurrency !== baseCurrency &&
		data.baseCurrencyTotal !== undefined &&
		data.baseCurrencyTotal !== null;

	const totalFormatted = new Intl.NumberFormat("en-US", {
		style: "currency",
		currency: docCurrency,
	}).format((data.totalAmount || 0) / 100);

	const activeGateways = data.activeGateways ?? [];
	const payableStatuses = ["SENT", "VIEWED", "PARTIALLY_PAID", "OVERDUE"];
	const canPayOnline =
		type === "invoice" &&
		Boolean(data.id) &&
		activeGateways.length > 0 &&
		(data.balanceDue ?? 0) > 0 &&
		payableStatuses.includes(data.status || "");

	const [payModalOpen, setPayModalOpen] = useState(false);
	const [selectedProvider, setSelectedProvider] = useState<
		"RAZORPAY" | "STRIPE"
	>(activeGateways[0]?.provider ?? "RAZORPAY");
	const [payAmountInput, setPayAmountInput] = useState(
		((data.balanceDue ?? 0) / 100).toFixed(2),
	);
	const [payError, setPayError] = useState<string | null>(null);
	const [paySuccessMessage, setPaySuccessMessage] = useState<string | null>(
		null,
	);

	const checkoutMutation = api.public.createInvoiceCheckout.useMutation();

	const handleOnlineCheckout = async () => {
		if (!data.id) return;
		setPayError(null);
		setPaySuccessMessage(null);
		const parsedCents = Math.round(Number(payAmountInput) * 100);
		if (!Number.isFinite(parsedCents) || parsedCents <= 0) {
			setPayError("Please enter a valid payment amount.");
			return;
		}
		try {
			const res = await checkoutMutation.mutateAsync({
				invoiceId: data.id,
				provider: selectedProvider,
				amountCents: parsedCents,
				returnUrl: window.location.href,
			});

			if (res.provider === "STRIPE") {
				window.location.href = res.checkoutUrl;
				return;
			}

			// Razorpay Checkout modal
			const openRazorpay = () => {
				const RazorpayCtor = (
					window as unknown as {
						Razorpay?: new (
							opts: Record<string, unknown>,
						) => {
							open: () => void;
						};
					}
				).Razorpay;
				if (!RazorpayCtor) {
					setPayError("Unable to load Razorpay Checkout.");
					return;
				}
				const rzp = new RazorpayCtor({
					key: res.publicKey,
					amount: res.amount,
					currency: res.currency,
					name: data.organization?.name || "Invoice Payment",
					description: `Invoice ${formattedNumber}`,
					order_id: res.orderId,
					handler: () => {
						setPaySuccessMessage(
							"Payment submitted! Your invoice status will update momentarily.",
						);
						setPayModalOpen(false);
					},
					prefill: {
						email: data.contactEmail || undefined,
						contact: data.contactPhone || undefined,
					},
				});
				rzp.open();
			};

			if (
				typeof window !== "undefined" &&
				!(window as unknown as { Razorpay?: unknown }).Razorpay
			) {
				const script = document.createElement("script");
				script.src = "https://checkout.razorpay.com/v1/checkout.js";
				script.async = true;
				script.onload = openRazorpay;
				script.onerror = () =>
					setPayError("Failed to load Razorpay Checkout script.");
				document.body.appendChild(script);
			} else {
				openRazorpay();
			}
		} catch (err) {
			setPayError(
				err instanceof Error ? err.message : "Failed to initialize checkout.",
			);
		}
	};

	return (
		<div className="mx-auto my-8 max-w-4xl">
			<div className="mb-6 flex flex-wrap items-center justify-between gap-4">
				<div>
					{isSigned && (
						<Badge className="gap-1.5 bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700">
							<CheckCircle2 className="h-3.5 w-3.5" />
							Proposal Accepted & Digitally Signed
						</Badge>
					)}
					{paySuccessMessage && (
						<Badge className="gap-1.5 bg-emerald-600 px-3 py-1 text-xs font-semibold text-white">
							<CheckCircle2 className="h-3.5 w-3.5" />
							{paySuccessMessage}
						</Badge>
					)}
				</div>
				<div className="flex items-center gap-3">
					{canPayOnline && (
						<Button
							className="bg-emerald-600 text-white hover:bg-emerald-700"
							onClick={() => {
								setSelectedProvider(activeGateways[0]?.provider ?? "RAZORPAY");
								setPayAmountInput(((data.balanceDue ?? 0) / 100).toFixed(2));
								setPayError(null);
								setPayModalOpen(true);
							}}
						>
							<CreditCard className="mr-2 h-4 w-4" />
							Pay Now (
							{new Intl.NumberFormat("en-US", {
								style: "currency",
								currency: data.organization?.currency || "USD",
							}).format((data.balanceDue ?? 0) / 100)}
							)
						</Button>
					)}
					{type === "quote" && !isSigned && data.id && (
						<QuoteSignDialog
							onSigned={(sig, name) =>
								setSignedState({ signatureData: sig, signatureName: name })
							}
							quoteId={data.id}
							quoteNumber={data.quoteNumber}
							totalAmountFormatted={totalFormatted}
						/>
					)}
					<Button onClick={handlePrint} variant="outline">
						<Printer className="mr-2 h-4 w-4" />
						Print / Save PDF
					</Button>
				</div>
			</div>

			<Dialog onOpenChange={setPayModalOpen} open={payModalOpen}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Pay Invoice {formattedNumber}</DialogTitle>
						<DialogDescription>
							Complete your payment securely online, or use the offline bank
							instructions listed on the invoice.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-4 py-2">
						{activeGateways.length > 1 && (
							<div className="space-y-2">
								<Label>Payment Method</Label>
								<div className="grid grid-cols-2 gap-2">
									{activeGateways.map((gw) => (
										<Button
											key={gw.provider}
											onClick={() => setSelectedProvider(gw.provider)}
											type="button"
											variant={
												selectedProvider === gw.provider ? "default" : "outline"
											}
										>
											{gw.provider === "RAZORPAY" ? "Razorpay" : "Stripe"}
										</Button>
									))}
								</div>
							</div>
						)}

						<div className="space-y-1.5">
							<Label htmlFor="pay-amount">
								Amount ({data.organization?.currency || "USD"})
							</Label>
							<Input
								id="pay-amount"
								max={(data.balanceDue ?? 0) / 100}
								min="0.01"
								onChange={(e) => setPayAmountInput(e.target.value)}
								step="0.01"
								type="number"
								value={payAmountInput}
							/>
							<p className="text-muted-foreground text-xs">
								Balance due:{" "}
								{new Intl.NumberFormat("en-US", {
									style: "currency",
									currency: data.organization?.currency || "USD",
								}).format((data.balanceDue ?? 0) / 100)}
							</p>
						</div>

						{payError && (
							<p className="text-destructive text-xs font-medium">{payError}</p>
						)}
					</div>
					<DialogFooter>
						<Button
							onClick={() => setPayModalOpen(false)}
							type="button"
							variant="outline"
						>
							Cancel
						</Button>
						<Button
							disabled={checkoutMutation.isPending}
							onClick={handleOnlineCheckout}
							type="button"
						>
							{checkoutMutation.isPending && (
								<Loader2 className="mr-2 h-4 w-4 animate-spin" />
							)}
							Continue to{" "}
							{selectedProvider === "RAZORPAY" ? "Razorpay" : "Stripe"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>

			<div
				className="min-h-[1056px] rounded-lg border bg-white p-12 text-black shadow-sm print:m-0 print:border-none print:p-0 print:shadow-none"
				ref={printRef}
				style={{ width: "100%", maxWidth: "800px", margin: "0 auto" }}
			>
				<div className="mb-12 flex items-start justify-between">
					<div>
						{data.organization?.logoUrl ? (
							// biome-ignore lint/performance/noImgElement: dynamic user-uploaded branding logo
							<img
								alt="Logo"
								className="h-16 object-contain"
								src={data.organization.logoUrl}
							/>
						) : (
							<h2 className="text-2xl font-bold">
								{data.organization?.name || "Company Name"}
							</h2>
						)}
					</div>
					<div className="text-right">
						<h1 className="mb-2 text-4xl font-light tracking-wider text-slate-400 uppercase">
							{type === "quote" ? "Quote" : "Invoice"}
						</h1>
						<p className="text-lg font-semibold">{formattedNumber}</p>
					</div>
				</div>

				<div className="mb-12 grid grid-cols-2 gap-12">
					<div>
						<h3 className="mb-3 text-sm font-semibold tracking-wider text-slate-400 uppercase">
							Bill To
						</h3>
						<div className="space-y-1 text-sm">
							<p className="text-base font-semibold">
								{data.company?.name || "No Client"}
							</p>
							{data.company?.addressLine1 && <p>{data.company.addressLine1}</p>}
							{data.company?.addressLine2 && <p>{data.company.addressLine2}</p>}
							{data.company?.addressCity && (
								<p>
									{data.company.addressCity}, {data.company.addressState}{" "}
									{data.company.addressZip}
								</p>
							)}
							{data.contactEmail && (
								<p className="mt-2 text-slate-600">{data.contactEmail}</p>
							)}
							{data.contactPhone && (
								<p className="text-slate-600">{data.contactPhone}</p>
							)}
						</div>
					</div>
					<div className="space-y-3 text-right">
						<div className="grid grid-cols-2 gap-4">
							<div className="text-sm text-slate-400">Issue Date</div>
							<div className="text-sm font-medium">
								{issueDate ? format(new Date(issueDate), "MMM d, yyyy") : "-"}
							</div>
						</div>
						<div className="grid grid-cols-2 gap-4">
							<div className="text-sm text-slate-400">Due Date</div>
							<div className="text-sm font-medium">
								{dueDate ? format(new Date(dueDate), "MMM d, yyyy") : "-"}
							</div>
						</div>
						{type === "invoice" && data.status === "PAID" && (
							<div className="mt-4 inline-block rounded border border-green-200 bg-green-100 px-4 py-1 text-sm font-bold tracking-wider text-green-700 uppercase">
								Paid
							</div>
						)}
					</div>
				</div>

				<table className="mb-8 w-full text-sm">
					<thead>
						<tr className="border-b-2 border-slate-200 text-slate-500">
							<th className="py-3 text-left font-semibold">Description</th>
							<th className="w-24 py-3 text-right font-semibold">Qty</th>
							<th className="w-32 py-3 text-right font-semibold">Unit Price</th>
							<th className="w-32 py-3 text-right font-semibold">Total</th>
						</tr>
					</thead>
					<tbody>
						{items.map((item, idx) => (
							<tr
								className="border-b border-slate-100"
								key={item.id || `${item.name}-${idx}`}
							>
								<td className="py-4">
									<p className="font-medium">{item.name}</p>
									{item.description && (
										<p className="mt-1 text-xs text-slate-500">
											{item.description}
										</p>
									)}
								</td>
								<td className="py-4 text-right">{item.quantity}</td>
								<td className="py-4 text-right">
									{new Intl.NumberFormat("en-US", {
										style: "currency",
										currency: docCurrency,
									}).format(item.unitPrice / 100)}
								</td>
								<td className="py-4 text-right font-medium">
									{new Intl.NumberFormat("en-US", {
										style: "currency",
										currency: docCurrency,
									}).format(item.amount / 100)}
								</td>
							</tr>
						))}
						{items.length === 0 && (
							<tr>
								<td className="py-8 text-center text-slate-400" colSpan={4}>
									No line items found.
								</td>
							</tr>
						)}
					</tbody>
				</table>

				<div className="mb-12 flex justify-end">
					<div className="w-72 space-y-3">
						<div className="flex justify-between text-sm text-slate-600">
							<span>Subtotal</span>
							<span>
								{new Intl.NumberFormat("en-US", {
									style: "currency",
									currency: docCurrency,
								}).format((data.subtotal || data.totalAmount || 0) / 100)}
							</span>
						</div>
						{data.taxAmount && data.taxAmount > 0 && (
							<div className="flex justify-between text-sm text-slate-600">
								<span>Tax ({data.taxPercent}%)</span>
								<span>
									{new Intl.NumberFormat("en-US", {
										style: "currency",
										currency: docCurrency,
									}).format(data.taxAmount / 100)}
								</span>
							</div>
						)}
						<div className="flex justify-between border-t pt-3 text-lg font-bold">
							<span>Total</span>
							<span>
								{new Intl.NumberFormat("en-US", {
									style: "currency",
									currency: docCurrency,
								}).format((data.totalAmount || 0) / 100)}
							</span>
						</div>
						<p className="text-right text-xs text-slate-500 italic">
							{amountToWords((data.totalAmount || 0) / 100, docCurrency)}
						</p>
						<p className="text-right text-xs italic text-slate-500">
							{amountToWords((data.totalAmount || 0) / 100, docCurrency)}
						</p>
						{isExportInvoice && (
							<div className="flex justify-between text-xs text-slate-500">
								<span>
									Equivalent ({baseCurrency} @{" "}
									{Number(data.exchangeRate || 1).toFixed(4)})
								</span>
								<span className="font-medium">
									{new Intl.NumberFormat("en-US", {
										style: "currency",
										currency: baseCurrency,
									}).format(Number(data.baseCurrencyTotal))}
								</span>
							</div>
						)}
						{type === "invoice" &&
							data.amountPaid !== undefined &&
							data.amountPaid > 0 && (
								<>
									<div className="flex justify-between pt-2 text-sm text-green-600">
										<span>Amount Paid</span>
										<span>
											-
											{new Intl.NumberFormat("en-US", {
												style: "currency",
												currency: docCurrency,
											}).format(data.amountPaid / 100)}
										</span>
									</div>
									<div className="flex justify-between border-t pt-2 text-base font-bold">
										<span>Balance Due</span>
										<span>
											{new Intl.NumberFormat("en-US", {
												style: "currency",
												currency: docCurrency,
											}).format((data.balanceDue ?? 0) / 100)}
										</span>
									</div>
								</>
							)}
					</div>
				</div>

				{data.notes && (
					<div className="mb-8">
						<h4 className="mb-2 text-sm font-semibold tracking-wider text-slate-400 uppercase">
							Notes
						</h4>
						<div className="text-sm whitespace-pre-wrap text-slate-700">
							{data.notes}
						</div>
					</div>
				)}

				{Array.isArray(data.terms) && data.terms.length > 0 && (
					<div className="mb-8">
						<h4 className="mb-2 text-sm font-semibold tracking-wider text-slate-400 uppercase">
							Terms & Conditions
						</h4>
						<ul className="list-inside list-disc space-y-1 text-sm text-slate-600">
							{data.terms.map((term, idx) => {
								const termText = typeof term === "string" ? term : term.text;
								return (
									<li
										key={
											typeof term === "string" ? term : `${term.text}-${idx}`
										}
									>
										{termText}
									</li>
								);
							})}
						</ul>
					</div>
				)}

				{type === "invoice" && data.payments && data.payments.length > 0 && (
					<div className="mb-8">
						<h4 className="mb-4 text-sm font-semibold tracking-wider text-slate-400 uppercase">
							Payment History
						</h4>
						<div className="overflow-hidden rounded-md border">
							<table className="w-full text-left text-sm">
								<thead className="border-b bg-slate-50 text-slate-500">
									<tr>
										<th className="px-4 py-2 font-medium">Date</th>
										<th className="px-4 py-2 font-medium">Method</th>
										<th className="px-4 py-2 text-right font-medium">Amount</th>
										<th className="px-4 py-2 text-right font-medium">
											Receipt
										</th>
									</tr>
								</thead>
								<tbody className="divide-y">
									{data.payments.map((p) => (
										<tr key={p.id}>
											<td className="px-4 py-2">
												{new Date(p.paymentDate).toLocaleDateString()}
											</td>
											<td className="px-4 py-2">
												{p.paymentMethod.replace("_", " ")}
											</td>
											<td className="px-4 py-2 text-right font-medium text-slate-700">
												{new Intl.NumberFormat("en-US", {
													style: "currency",
													currency: docCurrency,
												}).format(p.amount / 100)}
											</td>
											<td className="px-4 py-2 text-right">
												<a
													className="text-primary text-xs font-medium underline"
													href={`/public/receipt/${p.id}`}
													rel="noreferrer"
													target="_blank"
												>
													Download
												</a>
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					</div>
				)}

				{effectiveSignature && (
					<div className="mt-16 inline-block border-t pt-8 pr-16">
						{/* biome-ignore lint/performance/noImgElement: dynamic user-uploaded signature */}
						<img
							alt="Signature"
							className="mb-2 h-16 object-contain"
							src={effectiveSignature}
						/>
						<div className="text-sm font-medium">
							{effectiveSignerName || "Authorized Signature"}
						</div>
						{isSigned && (
							<div className="text-muted-foreground mt-1 text-xs">
								Digitally Signed & Verified
							</div>
						)}
					</div>
				)}
			</div>
		</div>
	);
}
