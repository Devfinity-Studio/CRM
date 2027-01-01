"use client";

import { FileText, Loader2, Save, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { ClientDropdown } from "~/components/billing/shared/client-dropdown";
import {
	CurrencyFxControl,
	getCurrencySymbol,
} from "~/components/billing/shared/currency-fx-control";
import { PricingSummarySection } from "~/components/billing/shared/pricing-summary-section";
import { SignaturePadModal } from "~/components/billing/shared/signature-pad-modal";
import { TermsAndConditionsSection } from "~/components/billing/shared/terms-and-conditions-section";
import type { LineItem } from "~/components/clients/line-items-table";
import { LineItemsTable } from "~/components/clients/line-items-table";
import { DashboardLayout } from "~/components/layout/dashboard-layout";
import { Button } from "~/components/ui/button";
import { DatePicker } from "~/components/ui/date-picker";
import { FileUploadDropzone } from "~/components/ui/file-upload-dropzone";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { api } from "~/trpc/react";
import type { DocumentData } from "~/types/document";

const defaultDocumentData: DocumentData = {
	logoUrl: "",
	companyId: "",
	showTotalSection: true,
	showTotalInWords: false,
	summariseQuantity: false,
	taxConfig: { type: "none" },
	discount: { type: "total", amount: 0, isPercentage: true },
	additionalCharges: { title: "Extra Charges", amount: 0, isPercentage: false },
	totalLabel: "TOTAL",
	totalInWordsLabel: "Total (in words)",
	totalInWordsValue: "",
	termsTitle: "Terms and conditions",
	termsList: [],
	poNumber: "",
	paymentTerms: "Net 15",
};

export default function NewInvoicePage() {
	const router = useRouter();
	const utils = api.useUtils();
	const [isClient, setIsClient] = useState(false);
	useEffect(() => setIsClient(true), []);

	const [date, setDate] = useState<Date | undefined>(new Date());
	const [dueDate, setDueDate] = useState<Date | undefined>();
	const [invoiceNumber, setInvoiceNumber] = useState("INV-001");
	const [title, setTitle] = useState("Invoice");

	const [items, setItems] = useState<LineItem[]>([]);
	const [invoiceData, setInvoiceData] =
		useState<DocumentData>(defaultDocumentData);
	const [docCurrency, setDocCurrency] = useState("INR");
	const [exchangeRate, setExchangeRate] = useState(1);

	const { data: layoutData } = api.dashboard.getLayoutData.useQuery();
	const baseCurrency = (
		layoutData?.activeOrganization?.currency || "INR"
	).toUpperCase();

	useEffect(() => {
		if (layoutData?.activeOrganization?.currency) {
			setDocCurrency(layoutData.activeOrganization.currency.toUpperCase());
		}
	}, [layoutData?.activeOrganization?.currency]);

	const [signatureModalOpen, setSignatureModalOpen] = useState(false);

	// Calculate subtotal
	const subtotal = items.reduce((sum, item) => sum + item.amount, 0);

	const { data: userSettings } = api.billing.getUserSettings.useQuery();
	const { data: nextNumberData } = api.billing.getNextDocumentNumber.useQuery(
		{ type: "invoice", companyId: invoiceData.companyId },
		{ enabled: !!userSettings }, // Wait for settings to load first
	);

	// Initialize from settings
	useEffect(() => {
		const labels = userSettings?.customLabels as any;
		if (labels?.invoiceTitle) {
			setTitle(labels.invoiceTitle);
		}
	}, [userSettings]);

	useEffect(() => {
		if (nextNumberData?.nextNumber) {
			setInvoiceNumber(nextNumberData.nextNumber);
		}
	}, [nextNumberData?.nextNumber]);

	const createInvoice = api.billing.createInvoice.useMutation({
		onSuccess: () => {
			void utils.billing.getInvoices.invalidate();
			void utils.billing.getProducts.invalidate();
			void utils.dashboard.getLayoutData.invalidate();
		},
		onError: (err) => {
			toast.error(err.message || "Failed to save invoice");
		},
	});

	if (!isClient) return null;

	const handleSave = (mode: "draft" | "proforma" | "send") => {
		if (!invoiceData.companyId) {
			toast.error("Please select a client.");
			return;
		}
		if (!invoiceNumber.trim()) {
			toast.error("Please enter an invoice number.");
			return;
		}
		if (!date) {
			toast.error("Please select an invoice date.");
			return;
		}

		const discountVal =
			invoiceData.discount.type === "none"
				? 0
				: invoiceData.discount.isPercentage
					? (subtotal * (invoiceData.discount.amount || 0)) / 100
					: invoiceData.discount.amount || 0;
		const afterDiscount = Math.max(0, subtotal - discountVal);
		const additionalVal = invoiceData.additionalCharges.amount
			? invoiceData.additionalCharges.isPercentage
				? (afterDiscount * invoiceData.additionalCharges.amount) / 100
				: invoiceData.additionalCharges.amount
			: 0;
		const taxableTotal = Math.max(0, afterDiscount + additionalVal);
		const taxPercent = Number(
			(invoiceData.taxConfig as Record<string, unknown>)?.percent ?? 0,
		);
		const taxAmountUnits = (taxableTotal * taxPercent) / 100;
		const grandTotalUnits = taxableTotal + taxAmountUnits;

		createInvoice.mutate(
			{
				companyId: invoiceData.companyId,
				invoiceNumber: invoiceNumber.trim(),
				title: mode === "proforma" ? "PROFORMA INVOICE" : title,
				date,
				dueDate,
				labels: {},
				customFields: {
					poNumber: invoiceData.poNumber,
					paymentTerms: invoiceData.paymentTerms,
					isProforma: mode === "proforma",
				},
				showTotalInPdf: invoiceData.showTotalSection,
				showTotalInWords: invoiceData.showTotalInWords,
				lineItems: items,
				items,
				taxPercent,
				discountType: invoiceData.discount.isPercentage ? "PERCENT" : "AMOUNT",
				discountValue: Math.round((invoiceData.discount.amount || 0) * 100),
				additionalCharges: invoiceData.additionalCharges,
				subtotal: Math.round(subtotal * 100),
				taxAmount: Math.round(taxAmountUnits * 100),
				totalAmount: Math.round(grandTotalUnits * 100),
				signatureType: "IMAGE",
				signatureData: invoiceData.signatureUrl,
				notes: invoiceData.notes ?? "",
				terms: invoiceData.termsList,
				contactEmail: invoiceData.contactEmail,
				contactPhone: invoiceData.contactPhone,
				status: mode === "send" ? "SENT" : "DRAFT",
				currency: docCurrency,
				exchangeRate,
			},
			{
				onSuccess: () => {
					toast.success(
						mode === "send"
							? "Invoice saved and marked as Sent"
							: mode === "proforma"
								? "Proforma invoice saved"
								: "Invoice draft saved",
					);
					router.push("/billing/invoices");
				},
			},
		);
	};

	return (
		<DashboardLayout>
			<div className="mx-auto max-w-5xl px-3 pt-6 pb-28 sm:px-6 sm:pt-8">
				<div className="border-border/70 mb-6 flex flex-col gap-2 border-b pb-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
					<div>
						<h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
							Create Invoice
						</h2>
						<p className="text-muted-foreground mt-1 text-xs sm:text-sm">
							Build a professional invoice and get paid.
						</p>
					</div>
				</div>

				<div className="border-border/70 bg-card/85 overflow-hidden rounded-2xl border shadow-sm backdrop-blur-md">
					{/* Header Section */}
					<div className="border-border/70 border-b p-4 pb-6 sm:p-8">
						<div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
							{/* Left Side: Title and Client */}
							<div className="flex-1 space-y-6">
								<Input
									className="hover:bg-accent/40 -ml-1 h-12 w-full max-w-sm border-dashed bg-transparent px-2 text-2xl font-bold tracking-tight uppercase sm:text-3xl"
									onChange={(e) => setTitle(e.target.value)}
									value={title}
								/>

								<div className="flex w-full max-w-md flex-col gap-1.5">
									<Label className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
										Invoice To
									</Label>
									<ClientDropdown
										onChange={(val) =>
											setInvoiceData({ ...invoiceData, companyId: val })
										}
										value={invoiceData.companyId || ""}
									/>
									<div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
										<div className="space-y-1">
											<Label className="text-muted-foreground text-xs">
												Contact Email
											</Label>
											<Input
												className="h-10 text-sm"
												onChange={(e) =>
													setInvoiceData({
														...invoiceData,
														contactEmail: e.target.value,
													})
												}
												placeholder="Email address"
												value={invoiceData.contactEmail || ""}
											/>
										</div>
										<div className="space-y-1">
											<Label className="text-muted-foreground text-xs">
												Contact Phone
											</Label>
											<Input
												className="h-10 text-sm"
												onChange={(e) =>
													setInvoiceData({
														...invoiceData,
														contactPhone: e.target.value,
													})
												}
												placeholder="Phone number"
												value={invoiceData.contactPhone || ""}
											/>
										</div>
									</div>
								</div>

								<div className="grid grid-cols-1 gap-4 sm:max-w-md sm:grid-cols-2">
									<div className="flex flex-col gap-1">
										<Label className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
											PO Number
										</Label>
										<Input
											className="h-10 text-sm"
											onChange={(e) =>
												setInvoiceData({
													...invoiceData,
													poNumber: e.target.value,
												})
											}
											placeholder="e.g. PO-10293"
											value={invoiceData.poNumber || ""}
										/>
									</div>
									<div className="flex flex-col gap-1">
										<Label className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
											Payment Terms
										</Label>
										<Select
											onValueChange={(val) =>
												setInvoiceData({ ...invoiceData, paymentTerms: val })
											}
											value={invoiceData.paymentTerms || "Net 15"}
										>
											<SelectTrigger className="h-10">
												<SelectValue placeholder="Select terms" />
											</SelectTrigger>
											<SelectContent>
												<SelectItem value="Due on Receipt">
													Due on Receipt
												</SelectItem>
												<SelectItem value="Net 15">Net 15</SelectItem>
												<SelectItem value="Net 30">Net 30</SelectItem>
												<SelectItem value="Net 45">Net 45</SelectItem>
												<SelectItem value="Net 60">Net 60</SelectItem>
												<SelectItem value="Custom">Custom</SelectItem>
											</SelectContent>
										</Select>
									</div>
								</div>
							</div>

							{/* Right Side: Meta Data & Logo */}
							<div className="w-full space-y-4 lg:max-w-xs">
								{/* Logo Upload Dropzone */}
								<FileUploadDropzone
									className="h-24 w-full"
									currentImageUrl={invoiceData.logoUrl}
									folder="logos"
									onRemove={() =>
										setInvoiceData({ ...invoiceData, logoUrl: undefined })
									}
									onUploadSuccess={(url) =>
										setInvoiceData({ ...invoiceData, logoUrl: url })
									}
								/>

								<div className="grid grid-cols-[100px_1fr] items-start gap-2">
									<Label className="text-muted-foreground mt-2 text-sm font-medium">
										Invoice #
									</Label>
									<div className="space-y-1">
										<Input
											className="h-9 text-sm"
											onChange={(e) => setInvoiceNumber(e.target.value)}
											value={invoiceNumber}
										/>
										{nextNumberData?.lastDocument && (
											<p className="text-muted-foreground text-[10px]">
												Last Invoice: {nextNumberData.lastDocument.number} (
												{new Date(
													nextNumberData.lastDocument.date,
												).toLocaleDateString()}
												)
											</p>
										)}
									</div>
								</div>
								<div className="grid grid-cols-[100px_1fr] items-center gap-2">
									<Label className="text-muted-foreground text-sm font-medium">
										Date
									</Label>
									<DatePicker date={date} setDate={setDate} />
								</div>
								<div className="grid grid-cols-[100px_1fr] items-center gap-2">
									<Label className="text-muted-foreground text-sm font-medium">
										Due Date
									</Label>
									<DatePicker date={dueDate} setDate={setDueDate} />
								</div>
							</div>
						</div>
					</div>

					{/* Line Items Table */}
					<div className="space-y-4 p-4 pb-4 sm:p-8">
						<CurrencyFxControl
							baseCurrency={baseCurrency}
							currency={docCurrency}
							exchangeRate={exchangeRate}
							onCurrencyChange={setDocCurrency}
							onExchangeRateChange={setExchangeRate}
							totalAmountCents={subtotal}
						/>
						<LineItemsTable
							currencySymbol={getCurrencySymbol(docCurrency)}
							items={items}
							onChange={setItems}
						/>
					</div>

					{/* Pricing Summary */}
					<div className="p-4 pb-4 sm:px-8">
						<PricingSummarySection
							currency={docCurrency}
							data={invoiceData}
							onChange={setInvoiceData}
							subtotal={subtotal}
						/>
					</div>

					{/* T&C and Rich Text Blocks */}
					<div className="p-4 pb-8 sm:px-8">
						<TermsAndConditionsSection
							data={invoiceData}
							onChange={setInvoiceData}
						/>
					</div>

					{/* Signatures */}
					<div className="border-border/70 mt-8 flex flex-col items-end border-t p-4 pt-8 pb-8 sm:px-8">
						{invoiceData.signatureUrl ? (
							<div className="flex flex-col items-center gap-2">
								<img
									alt="Signature"
									className="border-border/70 h-24 rounded-lg border object-contain p-2"
									src={invoiceData.signatureUrl}
								/>
								<Button
									className="min-h-[44px] sm:min-h-0"
									onClick={() =>
										setInvoiceData({ ...invoiceData, signatureUrl: undefined })
									}
									size="sm"
									variant="ghost"
								>
									Remove Signature
								</Button>
							</div>
						) : (
							<Button
								className="min-h-[44px] sm:min-h-0"
								onClick={() => setSignatureModalOpen(true)}
								variant="outline"
							>
								Add Signature
							</Button>
						)}
					</div>
				</div>

				{/* Action Buttons at Bottom */}
				<div className="mt-8 flex flex-col justify-end gap-3 sm:flex-row">
					<Button
						className="min-h-[44px] sm:min-h-0"
						disabled={createInvoice.isPending}
						onClick={() => handleSave("draft")}
						type="button"
						variant="outline"
					>
						{createInvoice.isPending ? (
							<Loader2 className="mr-2 h-4 w-4 animate-spin" />
						) : (
							<Save className="mr-2 h-4 w-4" />
						)}
						Save Draft
					</Button>
					<Button
						className="min-h-[44px] sm:min-h-0"
						disabled={createInvoice.isPending}
						onClick={() => handleSave("proforma")}
						type="button"
						variant="secondary"
					>
						<FileText className="mr-2 h-4 w-4" /> Save as Proforma
					</Button>
					<Button
						className="min-h-[44px] sm:min-h-0"
						disabled={createInvoice.isPending}
						onClick={() => handleSave("send")}
						type="button"
					>
						<Send className="mr-2 h-4 w-4" /> Save &amp; Send
					</Button>
				</div>
			</div>

			<SignaturePadModal
				isOpen={signatureModalOpen}
				onClose={() => setSignatureModalOpen(false)}
				onSave={(url) => setInvoiceData({ ...invoiceData, signatureUrl: url })}
			/>
		</DashboardLayout>
	);
}
