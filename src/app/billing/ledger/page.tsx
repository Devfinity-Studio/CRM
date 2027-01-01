"use client";

import { BookOpen, Download, Loader2, Users } from "lucide-react";
import { useState } from "react";
import { DashboardLayout } from "~/components/layout/dashboard-layout";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { api } from "~/trpc/react";

const fmt = (n: number) =>
	new Intl.NumberFormat("en-IN", {
		style: "currency",
		currency: "INR",
		maximumFractionDigits: 0,
	}).format(n);

export default function AccountsAndPartyLedgerPage() {
	const [tab, setTab] = useState("accounts");
	const { data: accountsData, isLoading: loadingAccounts } =
		api.commercial.getAccountsLedger.useQuery();
	const { data: partyRows, isLoading: loadingParty } =
		api.commercial.getPartyLedger.useQuery();

	const exportCsv = () => {
		const entries = accountsData?.entries ?? [];
		const lines = [
			"Date,Voucher,Account Head,Party,Particulars,Debit,Credit",
			...entries.map(
				(e) =>
					`"${new Date(e.date).toLocaleDateString()}","${e.voucherNo}","${e.accountHead}","${e.partyName}","${e.particulars}",${e.debit},${e.credit}`,
			),
		];
		const blob = new Blob([lines.join("\n")], { type: "text/csv" });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = "accounts-ledger.csv";
		a.click();
		URL.revokeObjectURL(url);
	};

	return (
		<DashboardLayout>
			<div className="space-y-6">
				<div className="flex flex-wrap items-center justify-between gap-4">
					<div>
						<h1 className="text-2xl font-bold tracking-tight">
							Accounts &amp; Party Ledger
						</h1>
						<p className="text-muted-foreground text-sm">
							Double-entry sales &amp; receipt journal alongside party-wise
							receivable balances.
						</p>
					</div>
					<Button onClick={exportCsv} variant="outline">
						<Download className="mr-2 h-4 w-4" />
						Export Ledger CSV
					</Button>
				</div>

				{/* Accounts Summary Cards */}
				<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
					<Card className="rounded-2xl">
						<CardHeader className="pb-2">
							<CardTitle className="text-muted-foreground text-xs font-medium uppercase">
								Accounts Receivable
							</CardTitle>
						</CardHeader>
						<CardContent className="text-2xl font-bold tabular-nums">
							{fmt(accountsData?.summary.accountsReceivable ?? 0)}
						</CardContent>
					</Card>
					<Card className="rounded-2xl">
						<CardHeader className="pb-2">
							<CardTitle className="text-muted-foreground text-xs font-medium uppercase">
								Sales Revenue
							</CardTitle>
						</CardHeader>
						<CardContent className="text-2xl font-bold tabular-nums">
							{fmt(accountsData?.summary.salesRevenue ?? 0)}
						</CardContent>
					</Card>
					<Card className="rounded-2xl">
						<CardHeader className="pb-2">
							<CardTitle className="text-muted-foreground text-xs font-medium uppercase">
								Output Tax Payable
							</CardTitle>
						</CardHeader>
						<CardContent className="text-2xl font-bold tabular-nums">
							{fmt(accountsData?.summary.taxPayable ?? 0)}
						</CardContent>
					</Card>
					<Card className="rounded-2xl">
						<CardHeader className="pb-2">
							<CardTitle className="text-muted-foreground text-xs font-medium uppercase">
								Cash &amp; Bank Receipts
							</CardTitle>
						</CardHeader>
						<CardContent className="text-2xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
							{fmt(accountsData?.summary.cashAndBankReceipts ?? 0)}
						</CardContent>
					</Card>
				</div>

				<Tabs onValueChange={setTab} value={tab}>
					<TabsList>
						<TabsTrigger value="accounts">
							<BookOpen className="mr-2 h-4 w-4" />
							Accounts Ledger (Journal)
						</TabsTrigger>
						<TabsTrigger value="party">
							<Users className="mr-2 h-4 w-4" />
							Party Ledger
						</TabsTrigger>
					</TabsList>

					<TabsContent value="accounts">
						<Card className="rounded-2xl">
							<CardContent className="pt-6">
								{loadingAccounts ? (
									<div className="flex justify-center py-8">
										<Loader2 className="text-primary h-6 w-6 animate-spin" />
									</div>
								) : !accountsData?.entries.length ? (
									<p className="text-muted-foreground py-8 text-center text-sm">
										No posted invoices or receipts yet.
									</p>
								) : (
									<div className="overflow-x-auto">
										<table className="w-full text-left text-sm">
											<thead>
												<tr className="border-border/60 text-muted-foreground border-b text-xs uppercase">
													<th className="py-2.5 pr-4">Date</th>
													<th className="py-2.5 pr-4">Voucher</th>
													<th className="py-2.5 pr-4">Account Head</th>
													<th className="py-2.5 pr-4">Party</th>
													<th className="py-2.5 pr-4 text-right">Debit</th>
													<th className="py-2.5 text-right">Credit</th>
												</tr>
											</thead>
											<tbody className="divide-border/50 divide-y">
												{accountsData.entries.map((e) => (
													<tr key={e.id}>
														<td className="py-2.5 pr-4 text-xs">
															{new Date(e.date).toLocaleDateString()}
														</td>
														<td className="py-2.5 pr-4 font-mono text-xs font-semibold">
															{e.voucherNo}
														</td>
														<td className="py-2.5 pr-4 text-xs">
															{e.accountHead}
														</td>
														<td className="py-2.5 pr-4 font-medium">
															{e.partyName}
														</td>
														<td className="py-2.5 pr-4 text-right tabular-nums">
															{e.debit > 0 ? fmt(e.debit) : "—"}
														</td>
														<td className="py-2.5 text-right text-emerald-600 tabular-nums dark:text-emerald-400">
															{e.credit > 0 ? fmt(e.credit) : "—"}
														</td>
													</tr>
												))}
											</tbody>
										</table>
									</div>
								)}
							</CardContent>
						</Card>
					</TabsContent>

					<TabsContent value="party">
						<Card className="rounded-2xl">
							<CardContent className="pt-6">
								{loadingParty ? (
									<div className="flex justify-center py-8">
										<Loader2 className="text-primary h-6 w-6 animate-spin" />
									</div>
								) : !partyRows?.length ? (
									<p className="text-muted-foreground py-8 text-center text-sm">
										No party ledger accounts found.
									</p>
								) : (
									<div className="overflow-x-auto">
										<table className="w-full text-left text-sm">
											<thead>
												<tr className="border-border/60 text-muted-foreground border-b text-xs uppercase">
													<th className="py-2.5 pr-4">Party Name</th>
													<th className="py-2.5 pr-4">GSTIN</th>
													<th className="py-2.5 pr-4 text-right">
														Total Billed (Dr)
													</th>
													<th className="py-2.5 pr-4 text-right">
														Total Paid (Cr)
													</th>
													<th className="py-2.5 text-right">Closing Balance</th>
												</tr>
											</thead>
											<tbody className="divide-border/50 divide-y">
												{partyRows.map((p) => (
													<tr key={p.companyId}>
														<td className="py-2.5 pr-4 font-medium">
															{p.companyName}
														</td>
														<td className="text-muted-foreground py-2.5 pr-4 font-mono text-xs">
															{p.gstin || "—"}
														</td>
														<td className="py-2.5 pr-4 text-right tabular-nums">
															{fmt(p.totalDebit)}
														</td>
														<td className="py-2.5 pr-4 text-right text-emerald-600 tabular-nums dark:text-emerald-400">
															{fmt(p.totalCredit)}
														</td>
														<td className="py-2.5 text-right font-semibold tabular-nums">
															<Badge
																variant={
																	p.closingBalance > 0
																		? "destructive"
																		: "secondary"
																}
															>
																{fmt(p.closingBalance)}
															</Badge>
														</td>
													</tr>
												))}
											</tbody>
										</table>
									</div>
								)}
							</CardContent>
						</Card>
					</TabsContent>
				</Tabs>
			</div>
		</DashboardLayout>
	);
}
