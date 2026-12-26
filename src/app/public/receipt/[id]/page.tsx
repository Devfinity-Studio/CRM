"use client";

import { AlertCircle, CheckCircle2, Printer } from "lucide-react";
import React, { use, useRef } from "react";
import { useReactToPrint } from "react-to-print";
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { api } from "~/trpc/react";

export default function PublicPaymentReceiptPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const resolvedParams = use(params);
	const printRef = useRef<HTMLDivElement>(null);

	const handlePrint = useReactToPrint({
		contentRef: printRef,
		documentTitle: `Receipt_${resolvedParams.id.slice(0, 8)}`,
	});

	const { data, isLoading, error } =
		api.public.getPublicPaymentReceipt.useQuery(
			{ paymentId: resolvedParams.id },
			{ retry: false },
		);

	if (isLoading) {
		return (
			<div className="bg-background flex min-h-dvh items-center justify-center">
				<div className="text-muted-foreground animate-pulse text-xs font-medium">
					Loading Payment Receipt...
				</div>
			</div>
		);
	}

	if (error || !data) {
		return (
			<div className="bg-background flex min-h-dvh items-center justify-center p-4">
				<Alert className="max-w-md" variant="destructive">
					<AlertCircle className="h-4 w-4" />
					<AlertTitle>Receipt Not Found</AlertTitle>
					<AlertDescription className="text-xs">
						{error?.message || "This payment receipt could not be found."}
					</AlertDescription>
				</Alert>
			</div>
		);
	}

	const { payment, invoice, organization } = data;
	const formattedAmount = new Intl.NumberFormat("en-US", {
		style: "currency",
		currency: (payment.currency || "USD").toUpperCase(),
	}).format(payment.amount / 100);

	return (
		<div className="bg-background min-h-dvh px-4 py-8">
			<div className="mx-auto max-w-2xl space-y-4">
				<div className="flex justify-end">
					<Button onClick={handlePrint} variant="outline">
						<Printer className="mr-2 h-4 w-4" />
						Print / Download PDF
					</Button>
				</div>

				<div
					className="rounded-2xl border bg-white p-8 text-black shadow-sm"
					ref={printRef}
				>
					<div className="flex items-start justify-between border-b border-slate-200 pb-6">
						<div>
							<h1 className="text-xl font-bold">
								{organization?.name || "Merchant"}
							</h1>
							{organization?.gstin && (
								<p className="text-xs text-slate-500">
									GSTIN: {organization.gstin}
								</p>
							)}
						</div>
						<div className="text-right">
							<div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
								<CheckCircle2 className="h-3.5 w-3.5" />
								Payment Receipt
							</div>
							<p className="mt-2 font-mono text-xs text-slate-500">
								#{payment.id.slice(0, 12).toUpperCase()}
							</p>
						</div>
					</div>

					<div className="my-8 rounded-xl bg-slate-50 p-6 text-center">
						<p className="text-xs font-medium tracking-wider text-slate-500 uppercase">
							Amount Paid
						</p>
						<p className="mt-1 text-3xl font-extrabold text-slate-900">
							{formattedAmount}
						</p>
						<p className="mt-1 text-xs text-slate-500">
							Paid on {new Date(payment.paymentDate).toLocaleDateString()}
						</p>
					</div>

					<div className="space-y-3 text-sm">
						<div className="flex justify-between border-b border-slate-100 pb-2">
							<span className="text-slate-500">Billed To</span>
							<span className="font-medium">
								{invoice?.company?.name || "Client"}
							</span>
						</div>
						<div className="flex justify-between border-b border-slate-100 pb-2">
							<span className="text-slate-500">Invoice Number</span>
							<span className="font-medium">
								{invoice?.invoiceNumber || "—"}
							</span>
						</div>
						<div className="flex justify-between border-b border-slate-100 pb-2">
							<span className="text-slate-500">Payment Method</span>
							<span className="font-medium">
								{payment.paymentMethod.replace("_", " ")}
							</span>
						</div>
						{payment.referenceNumber && (
							<div className="flex justify-between border-b border-slate-100 pb-2">
								<span className="text-slate-500">Reference / TXN ID</span>
								<span className="font-mono text-xs">
									{payment.referenceNumber}
								</span>
							</div>
						)}
					</div>
				</div>
			</div>
		</div>
	);
}
