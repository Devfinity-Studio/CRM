"use client";

import { Mail, Save, Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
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
import { Textarea } from "~/components/ui/textarea";
import { api } from "~/trpc/react";

export default function SuperAdminTemplatesPage() {
	const utils = api.useUtils();
	const { data: templates } = api.superadmin.getEmailTemplates.useQuery();

	const [key, setKey] = useState("invoice_due_reminder");
	const [name, setName] = useState("Invoice Due Reminder");
	const [subject, setSubject] = useState(
		"Reminder: Invoice {{invoiceNumber}} is due",
	);
	const [bodyHtml, setBodyHtml] = useState(
		"<p>Hi {{customerName}},</p><p>Your invoice <strong>{{invoiceNumber}}</strong> for {{amount}} is due on {{dueDate}}.</p>",
	);
	const [testEmail, setTestEmail] = useState("");

	const upsertMutation = api.superadmin.upsertEmailTemplate.useMutation({
		onSuccess: () => {
			toast.success("Email template saved");
			utils.superadmin.getEmailTemplates.invalidate();
		},
		onError: (err) => toast.error(err.message),
	});

	const sendTestMutation = api.superadmin.sendTestTemplateEmail.useMutation({
		onSuccess: (res) => {
			toast.success(
				res.sent
					? "Test email dispatched via Resend"
					: `Simulated test email (${res.skippedReason || "dev mode"})`,
			);
		},
		onError: (err) => toast.error(err.message),
	});

	const renderedPreview = bodyHtml
		.replace(/\{\{invoiceNumber\}\}/g, "INV-2026-0042")
		.replace(/\{\{customerName\}\}/g, "Sarah Jenkins")
		.replace(/\{\{amount\}\}/g, "$1,500.00")
		.replace(/\{\{dueDate\}\}/g, "Dec 31, 2026");

	return (
		<div className="space-y-8">
			<div>
				<h1 className="text-3xl font-bold">Email Templates</h1>
				<p className="text-muted-foreground mt-1">
					Edit transactional email templates with variable substitution and live
					preview.
				</p>
			</div>

			<div className="grid gap-6 lg:grid-cols-2">
				<Card>
					<CardHeader>
						<CardTitle>Template Editor</CardTitle>
						<CardDescription>
							Use {"{{variable}}"} placeholders for dynamic fields.
						</CardDescription>
					</CardHeader>
					<CardContent className="space-y-4">
						{templates && templates.length > 0 && (
							<div className="flex flex-wrap gap-2">
								{templates.map((t) => (
									<Button
										key={t.id}
										onClick={() => {
											setKey(t.key);
											setName(t.name);
											setSubject(t.subject);
											setBodyHtml(t.bodyHtml);
										}}
										size="sm"
										variant="outline"
									>
										{t.key}
									</Button>
								))}
							</div>
						)}

						<div className="grid gap-3 sm:grid-cols-2">
							<div className="space-y-1.5">
								<Label className="text-xs">Template Key</Label>
								<Input onChange={(e) => setKey(e.target.value)} value={key} />
							</div>
							<div className="space-y-1.5">
								<Label className="text-xs">Display Name</Label>
								<Input onChange={(e) => setName(e.target.value)} value={name} />
							</div>
						</div>

						<div className="space-y-1.5">
							<Label className="text-xs">Subject</Label>
							<Input
								onChange={(e) => setSubject(e.target.value)}
								value={subject}
							/>
						</div>

						<div className="space-y-1.5">
							<Label className="text-xs">HTML Body</Label>
							<Textarea
								className="min-h-[160px] font-mono text-xs"
								onChange={(e) => setBodyHtml(e.target.value)}
								value={bodyHtml}
							/>
						</div>

						<Button
							disabled={upsertMutation.isPending}
							onClick={() =>
								upsertMutation.mutate({
									key,
									name,
									subject,
									bodyHtml,
									variables: [
										"invoiceNumber",
										"customerName",
										"amount",
										"dueDate",
									],
									isActive: true,
								})
							}
						>
							<Save className="mr-2 h-4 w-4" />
							Save Template
						</Button>
					</CardContent>
				</Card>

				<Card>
					<CardHeader>
						<CardTitle className="flex items-center gap-2">
							<Mail className="h-5 w-5" />
							Live Preview & Test Dispatch
						</CardTitle>
					</CardHeader>
					<CardContent className="space-y-6">
						<div className="border-border/70 bg-background/60 rounded-2xl border p-4">
							<p className="text-muted-foreground text-xs">Subject Preview:</p>
							<p className="mb-3 text-sm font-semibold">
								{subject.replace(/\{\{invoiceNumber\}\}/g, "INV-2026-0042")}
							</p>
							<div
								className="prose prose-sm dark:prose-invert max-w-none text-sm"
								// biome-ignore lint/security/noDangerouslySetInnerHtml: controlled admin preview
								dangerouslySetInnerHTML={{ __html: renderedPreview }}
							/>
						</div>

						<div className="flex gap-2">
							<Input
								onChange={(e) => setTestEmail(e.target.value)}
								placeholder="recipient@example.com"
								type="email"
								value={testEmail}
							/>
							<Button
								disabled={!testEmail || sendTestMutation.isPending}
								onClick={() =>
									sendTestMutation.mutate({
										to: testEmail,
										subject,
										bodyHtml: renderedPreview,
									})
								}
								variant="secondary"
							>
								<Send className="mr-2 h-4 w-4" />
								Send Test
							</Button>
						</div>
					</CardContent>
				</Card>
			</div>
		</div>
	);
}
