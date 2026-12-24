"use client";

import {
	endOfMonth,
	endOfQuarter,
	format,
	startOfMonth,
	startOfQuarter,
	subMonths,
} from "date-fns";
import {
	Download,
	FileSpreadsheet,
	FileText,
	Loader2,
	Receipt,
	ShieldCheck,
} from "lucide-react";
import { useMemo, useState } from "react";
import { DashboardLayout } from "~/components/layout/dashboard-layout";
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

function triggerDownload(content: string, filename: string, mimeType: string) {
	const blob = new Blob([content], { type: mimeType });
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	a.remove();
	URL.revokeObjectURL(url);
}

export default function AccountingReportsPage() {
	const [startDate, setStartDate] = useState<Date>(() =>
		startOfMonth(new Date()),
	);
	const [endDate, setEndDate] = useState<Date>(() => endOfMonth(new Date()));

	const { data, isLoading, error } =
		api.reporting.getAccountingReports.useQuery({
			startDate,
			endDate,
		});

	const currency = data?.baseCurrency || "INR";
	const fmt = useMemo(
		() => (val: number) =>
			new Intl.NumberFormat("en-US", {
				style: "currency",
				currency,
			}).format(val),
		[currency],
	);

	const applyPreset = (preset: "thisMonth" | "lastMonth" | "thisQuarter") => {
		const now = new Date();
		if (preset === "thisMonth") {
			setStartDate(startOfMonth(now));
			setEndDate(endOfMonth(now));
		} else if (preset === "lastMonth") {
			const prev = subMonths(now, 1);
			setStartDate(startOfMonth(prev));
			setEndDate(endOfMonth(prev));
		} else {
			setStartDate(startOfQuarter(now));
			setEndDate(endOfQuarter(now));
		}
	};

	const periodSuffix = `${format(startDate, "yyyy-MM-dd")}_to_${format(endDate, "yyyy-MM-dd")}`;

	return (
		<DashboardLayout>
			<div className="mx-auto flex max-w-6xl flex-col gap-6 p-4 pb-16 sm:p-6 lg:p-8">
				<div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
					<div className="space-y-1">
						<div className="flex items-center gap-2">
							<Badge variant="outline">Compliance &amp; Accounting</Badge>
							<span className="text-muted-foreground text-xs">
								GSTR-1 &amp; Tally Ready
							</span>
						</div>
						<h1 className="text-foreground text-2xl font-bold tracking-tight sm:text-3xl">
							Accounting &amp; Tax Reports
						</h1>
						<p className="text-muted-foreground text-xs sm:text-sm">
							Export GST Offline Tool JSON, multi-section GSTR-1 CSV, tax
							liability summaries, and Tally sales registers.
						</p>
					</div>

					<div className="flex flex-wrap items-center gap-2">
						<Button
							onClick={() => applyPreset("thisMonth")}
							size="sm"
							type="button"
							variant="outline"
						>
							This Month
						</Button>
						<Button
							onClick={() => applyPreset("lastMonth")}
							size="sm"
							type="button"
							variant="outline"
						>
							Last Month
						</Button>
						<Button
							onClick={() => applyPreset("thisQuarter")}
							size="sm"
							type="button"
							variant="outline"
						>
							This Quarter
						</Button>
					</div>
				</div>

				<Card className="border-border/70 bg-card/80 backdrop-blur-sm">
					<CardContent className="flex flex-wrap items-end gap-4 pt-6">
						<div className="space-y-1.5">
							<Label className="text-xs">Start Date</Label>
							<Input
								onChange={(e) =>
									e.target.value && setStartDate(new Date(e.target.value))
								}
								type="date"
								value={format(startDate, "yyyy-MM-dd")}
							/>
						</div>
						<div className="space-y-1.5">
							<Label className="text-xs">End Date</Label>
							<Input
								onChange={(e) =>
									e.target.value &&
									setEndDate(new Date(`${e.target.value}T23:59:59`))
								}
								type="date"
								value={format(endDate, "yyyy-MM-dd")}
							/>
						</div>
					</CardContent>
				</Card>

				{isLoading ? (
					<div className="text-muted-foreground flex items-center gap-2 py-12 text-sm">
						<Loader2 className="h-4 w-4 animate-spin" />
						Generating compliance &amp; tax summaries...
					</div>
				) : error ? (
					<Card className="border-destructive/30 bg-destructive/5">
						<CardHeader>
							<CardTitle className="text-destructive text-base">
								Unable to Load Accounting Reports
							</CardTitle>
							<CardDescription>{error.message}</CardDescription>
						</CardHeader>
					</Card>
				) : data ? (
					<>
						{/* GSTR-1 Export Card */}
						<Card className="border-border/70 bg-card/80 backdrop-blur-sm">
							<CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
								<div>
									<CardTitle className="flex items-center gap-2 text-lg">
										<ShieldCheck className="text-primary h-5 w-5" />
										GSTR-1 Compliance Export
									</CardTitle>
									<CardDescription>
										Filing Period: {data.report.filingPeriod} · GSTIN:{" "}
										{data.report.organizationGstin || "Not Configured"}
									</CardDescription>
								</div>
								<div className="flex flex-wrap gap-2">
									<Button
										onClick={() =>
											triggerDownload(
												data.gstr1Csv,
												`gstr1_${periodSuffix}.csv`,
												"text/csv;charset=utf-8",
											)
										}
										size="sm"
										type="button"
										variant="outline"
									>
										<FileSpreadsheet className="mr-2 h-4 w-4" />
										Download CSV
									</Button>
									<Button
										onClick={() =>
											triggerDownload(
												data.gstr1Json,
												`gstr1_${periodSuffix}.json`,
												"application/json",
											)
										}
										size="sm"
										type="button"
									>
										<Download className="mr-2 h-4 w-4" />
										Download GST JSON
									</Button>
								</div>
							</CardHeader>
							<CardContent>
								<div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
									{[
										{
											label: "B2B (Table 4)",
											count: data.report.b2b.length,
											total: data.report.b2b.reduce(
												(s, r) => s + r.totalValue,
												0,
											),
										},
										{
											label: "B2C Large (Table 5)",
											count: data.report.b2cl.length,
											total: data.report.b2cl.reduce(
												(s, r) => s + r.totalValue,
												0,
											),
										},
										{
											label: "B2C Small (Table 7)",
											count: data.report.b2cs.length,
											total: data.report.b2cs.reduce(
												(s, r) => s + r.totalValue,
												0,
											),
										},
										{
											label: "Exports (Table 6A)",
											count: data.report.exports.length,
											total: data.report.exports.reduce(
												(s, r) => s + r.totalValueInr,
												0,
											),
										},
										{
											label: "Credit Notes (9B)",
											count: data.report.creditNotes.length,
											total: data.report.creditNotes.reduce(
												(s, r) => s + r.totalValue,
												0,
											),
										},
										{
											label: "HSN Codes (12)",
											count: data.report.hsnSummary.length,
											total: data.report.hsnSummary.reduce(
												(s, r) => s + r.totalValue,
												0,
											),
										},
									].map((sec) => (
										<div
											className="border-border/60 bg-muted/30 rounded-xl border p-3"
											key={sec.label}
										>
											<p className="text-muted-foreground text-xs">
												{sec.label}
											</p>
											<p className="text-foreground mt-1 text-lg font-bold">
												{sec.count}
											</p>
											<p className="text-muted-foreground font-mono text-xs">
												{fmt(sec.total)}
											</p>
										</div>
									))}
								</div>
							</CardContent>
						</Card>

						<div className="grid gap-6 lg:grid-cols-2">
							{/* Tax Liability Summary */}
							<Card className="border-border/70 bg-card/80 backdrop-blur-sm">
								<CardHeader>
									<CardTitle className="flex items-center gap-2 text-lg">
										<Receipt className="text-primary h-5 w-5" />
										Tax Liability Summary
									</CardTitle>
									<CardDescription>
										Output tax breakdown across GST, VAT, and Sales Tax for the
										selected period.
									</CardDescription>
								</CardHeader>
								<CardContent className="space-y-2.5 text-sm">
									<div className="flex justify-between">
										<span className="text-muted-foreground">
											Taxable Turnover
										</span>
										<span className="font-semibold">
											{fmt(data.report.taxLiability.taxableTurnover)}
										</span>
									</div>
									<div className="flex justify-between">
										<span className="text-muted-foreground">Output CGST</span>
										<span>{fmt(data.report.taxLiability.cgst)}</span>
									</div>
									<div className="flex justify-between">
										<span className="text-muted-foreground">Output SGST</span>
										<span>{fmt(data.report.taxLiability.sgst)}</span>
									</div>
									<div className="flex justify-between">
										<span className="text-muted-foreground">Output IGST</span>
										<span>{fmt(data.report.taxLiability.igst)}</span>
									</div>
									<div className="flex justify-between">
										<span className="text-muted-foreground">VAT</span>
										<span>{fmt(data.report.taxLiability.vat)}</span>
									</div>
									<div className="flex justify-between">
										<span className="text-muted-foreground">Sales Tax</span>
										<span>{fmt(data.report.taxLiability.salesTax)}</span>
									</div>
									<div className="border-border flex justify-between border-t pt-2 font-bold">
										<span>Total Output Tax</span>
										<span>{fmt(data.report.taxLiability.totalTax)}</span>
									</div>
								</CardContent>
							</Card>

							{/* Tally / Accounting Sales Register */}
							<Card className="border-border/70 bg-card/80 backdrop-blur-sm">
								<CardHeader>
									<CardTitle className="flex items-center gap-2 text-lg">
										<FileText className="text-primary h-5 w-5" />
										Tally / Accounting Sales Register
									</CardTitle>
									<CardDescription>
										Download a clean voucher-level CSV (`Date`, `Voucher No`,
										`Party Name`, `GSTIN`, `Taxable Value`, `CGST`, `SGST`,
										`IGST`, `Total`, `Status`).
									</CardDescription>
								</CardHeader>
								<CardContent className="flex flex-col justify-between gap-4">
									<p className="text-muted-foreground text-xs">
										Ready for direct import into Tally Prime, Zoho Books, or
										QuickBooks.
									</p>
									<Button
										className="w-fit"
										onClick={() =>
											triggerDownload(
												data.salesRegisterCsv,
												`sales_register_${periodSuffix}.csv`,
												"text/csv;charset=utf-8",
											)
										}
										type="button"
									>
										<Download className="mr-2 h-4 w-4" />
										Download Sales Register CSV
									</Button>
								</CardContent>
							</Card>
						</div>
					</>
				) : null}
			</div>
		</DashboardLayout>
	);
}
