"use client";

import { BellRing, Check, Loader2, Mail, Plus, Trash2 } from "lucide-react";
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

export default function RemindersPage() {
	const utils = api.useUtils();
	const { data, isLoading } = api.commercial.listReminders.useQuery();

	const [open, setOpen] = useState(false);
	const [title, setTitle] = useState("");
	const [reminderType, setReminderType] = useState<
		"PAYMENT" | "FOLLOW_UP" | "QUOTE_EXPIRY" | "RENEWAL"
	>("PAYMENT");
	const [dueAt, setDueAt] = useState(new Date().toISOString().slice(0, 10));
	const [recipientEmail, setRecipientEmail] = useState("");
	const [notes, setNotes] = useState("");

	const createMutation = api.commercial.createReminder.useMutation({
		onSuccess: () => {
			toast.success("Reminder scheduled");
			setOpen(false);
			setTitle("");
			setRecipientEmail("");
			setNotes("");
			void utils.commercial.listReminders.invalidate();
		},
		onError: (err) => toast.error(err.message),
	});

	const sendMutation = api.commercial.sendReminderNow.useMutation({
		onSuccess: () => {
			toast.success("Reminder email queued via outbox");
			void utils.commercial.listReminders.invalidate();
		},
		onError: (err) => toast.error(err.message),
	});

	const updateMutation = api.commercial.updateReminderStatus.useMutation({
		onSuccess: () => {
			toast.success("Reminder updated");
			void utils.commercial.listReminders.invalidate();
		},
	});

	const deleteMutation = api.commercial.deleteReminder.useMutation({
		onSuccess: () => {
			toast.success("Reminder deleted");
			void utils.commercial.listReminders.invalidate();
		},
	});

	return (
		<DashboardLayout>
			<div className="space-y-6">
				<div className="flex flex-wrap items-center justify-between gap-4">
					<div>
						<h1 className="text-2xl font-bold tracking-tight">
							Payment &amp; Follow-up Reminders
						</h1>
						<p className="text-muted-foreground text-sm">
							Send 1-click payment nudges for due invoices and manage scheduled
							customer follow-ups.
						</p>
					</div>
					<Button className="rounded-xl" onClick={() => setOpen(true)}>
						<Plus className="mr-2 h-4 w-4" />
						Schedule Reminder
					</Button>
				</div>

				{/* Due Invoices Quick Reminders */}
				{Boolean(data?.dueInvoices?.length) && (
					<Card className="rounded-2xl border-amber-500/30 bg-amber-500/5">
						<CardHeader>
							<CardTitle className="flex items-center gap-2 text-base">
								<BellRing className="h-4 w-4 text-amber-600" />
								Unpaid Invoices Needing Follow-Up ({data?.dueInvoices.length})
							</CardTitle>
						</CardHeader>
						<CardContent className="space-y-2">
							{data?.dueInvoices.map((inv) => (
								<div
									className="border-border/60 bg-background/80 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm"
									key={inv.id}
								>
									<div>
										<span className="font-mono font-semibold">
											{inv.invoiceNumber}
										</span>{" "}
										<span className="text-muted-foreground text-xs">
											— Balance: ₹{inv.balanceDue} (Due{" "}
											{new Date(inv.dueDate).toLocaleDateString()})
										</span>
									</div>
									<Button
										disabled={sendMutation.isPending || !inv.contactEmail}
										onClick={() => {
											if (!inv.contactEmail) return;
											sendMutation.mutate({
												recipientEmail: inv.contactEmail,
												subject: `Payment Reminder: Invoice ${inv.invoiceNumber}`,
												message: `Hello,\n\nThis is a friendly reminder that Invoice ${inv.invoiceNumber} has a balance due of ${inv.currency} ${inv.balanceDue}.\n\nThank you!`,
											});
										}}
										size="sm"
										variant="outline"
									>
										<Mail className="mr-1.5 h-3.5 w-3.5" />
										{inv.contactEmail ? "Send Email Reminder" : "No Email"}
									</Button>
								</div>
							))}
						</CardContent>
					</Card>
				)}

				<Card className="rounded-2xl">
					<CardHeader>
						<CardTitle className="text-base">Scheduled Reminders</CardTitle>
					</CardHeader>
					<CardContent>
						{isLoading ? (
							<div className="flex justify-center py-8">
								<Loader2 className="text-primary h-6 w-6 animate-spin" />
							</div>
						) : !data?.reminders?.length ? (
							<p className="text-muted-foreground py-8 text-center text-sm">
								No custom reminders scheduled yet.
							</p>
						) : (
							<div className="space-y-2">
								{data.reminders.map((r) => (
									<div
										className="border-border/60 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm"
										key={r.id}
									>
										<div>
											<div className="flex items-center gap-2 font-medium">
												{r.title}
												<Badge variant="outline">{r.reminderType}</Badge>
												<Badge variant="secondary">{r.status}</Badge>
											</div>
											<p className="text-muted-foreground text-xs">
												Due {new Date(r.dueAt).toLocaleDateString()}
												{r.recipientEmail ? ` • ${r.recipientEmail}` : ""}
											</p>
										</div>
										<div className="flex items-center gap-2">
											{r.recipientEmail && r.status === "PENDING" && (
												<Button
													onClick={() =>
														sendMutation.mutate({
															id: r.id,
															recipientEmail: r.recipientEmail!,
															subject: `Reminder: ${r.title}`,
															message: r.notes || r.title,
														})
													}
													size="sm"
													variant="outline"
												>
													<Mail className="mr-1.5 h-3.5 w-3.5" />
													Send Now
												</Button>
											)}
											{r.status !== "COMPLETED" && (
												<Button
													onClick={() =>
														updateMutation.mutate({
															id: r.id,
															status: "COMPLETED",
														})
													}
													size="sm"
													variant="ghost"
												>
													<Check className="h-4 w-4 text-emerald-500" />
												</Button>
											)}
											<Button
												onClick={() => deleteMutation.mutate({ id: r.id })}
												size="sm"
												variant="ghost"
											>
												<Trash2 className="h-4 w-4 text-rose-500" />
											</Button>
										</div>
									</div>
								))}
							</div>
						)}
					</CardContent>
				</Card>

				<Dialog onOpenChange={setOpen} open={open}>
					<DialogContent className="rounded-2xl sm:max-w-md">
						<DialogHeader>
							<DialogTitle>Schedule Reminder</DialogTitle>
						</DialogHeader>
						<div className="space-y-3 py-2">
							<div>
								<Label>Title</Label>
								<Input
									onChange={(e) => setTitle(e.target.value)}
									placeholder="e.g. Follow up on Invoice #1042"
									value={title}
								/>
							</div>
							<div className="grid grid-cols-2 gap-3">
								<div>
									<Label>Type</Label>
									<select
										className="border-input bg-background mt-1 w-full rounded-md border px-3 py-2 text-sm"
										onChange={(e) =>
											setReminderType(
												e.target.value as
													| "PAYMENT"
													| "FOLLOW_UP"
													| "QUOTE_EXPIRY"
													| "RENEWAL",
											)
										}
										value={reminderType}
									>
										<option value="PAYMENT">Payment</option>
										<option value="FOLLOW_UP">Follow Up</option>
										<option value="QUOTE_EXPIRY">Quote Expiry</option>
										<option value="RENEWAL">Renewal</option>
									</select>
								</div>
								<div>
									<Label>Due Date</Label>
									<Input
										onChange={(e) => setDueAt(e.target.value)}
										type="date"
										value={dueAt}
									/>
								</div>
							</div>
							<div>
								<Label>Recipient Email (optional)</Label>
								<Input
									onChange={(e) => setRecipientEmail(e.target.value)}
									placeholder="client@company.com"
									type="email"
									value={recipientEmail}
								/>
							</div>
							<div>
								<Label>Message / Notes</Label>
								<Input
									onChange={(e) => setNotes(e.target.value)}
									placeholder="Reminder message..."
									value={notes}
								/>
							</div>
						</div>
						<DialogFooter>
							<Button onClick={() => setOpen(false)} variant="outline">
								Cancel
							</Button>
							<Button
								disabled={createMutation.isPending}
								onClick={() => {
									if (!title.trim()) {
										toast.error("Title is required");
										return;
									}
									createMutation.mutate({
										title,
										reminderType,
										dueAt,
										recipientEmail: recipientEmail || undefined,
										notes: notes || undefined,
									});
								}}
							>
								Save Reminder
							</Button>
						</DialogFooter>
					</DialogContent>
				</Dialog>
			</div>
		</DashboardLayout>
	);
}
