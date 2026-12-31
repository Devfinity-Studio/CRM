"use client";

import {
	Calendar,
	CheckCircle2,
	Clock,
	Loader2,
	Plus,
	RotateCcw,
	Sparkles,
	Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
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
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { Textarea } from "~/components/ui/textarea";
import { api } from "~/trpc/react";

type TaskStatus = "ALL" | "PENDING" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export function TasksWorkspace() {
	const [statusFilter, setStatusFilter] = useState<TaskStatus>("ALL");
	const [dialogOpen, setDialogOpen] = useState(false);
	const [title, setTitle] = useState("");
	const [description, setDescription] = useState("");
	const [priority, setPriority] = useState<TaskPriority>("MEDIUM");
	const [dueDate, setDueDate] = useState(() => {
		const tomorrow = new Date(Date.now() + 86_400_000);
		return tomorrow.toISOString().slice(0, 16);
	});
	const [dealId, setDealId] = useState<string>("NONE");

	const utils = api.useUtils();
	const layoutQuery = api.dashboard.getLayoutData.useQuery();
	const activeOrgId = layoutQuery.data?.activeOrganization?.id ?? "";
	const pipelinesQuery = api.deals.getPipelines.useQuery(
		{ organizationId: activeOrgId },
		{ enabled: Boolean(activeOrgId) },
	);
	const firstPipelineId = pipelinesQuery.data?.[0]?.id ?? "";
	const dealsQuery = api.deals.getDeals.useQuery(
		{ organizationId: activeOrgId, pipelineId: firstPipelineId },
		{ enabled: Boolean(activeOrgId && firstPipelineId) },
	);
	const tasksQuery = api.marketing.getTasks.useQuery({
		status: statusFilter,
	});

	const createTask = api.marketing.createTask.useMutation({
		onSuccess: () => {
			toast.success("Task scheduled and saved");
			setDialogOpen(false);
			setTitle("");
			setDescription("");
			setPriority("MEDIUM");
			setDealId("NONE");
			void utils.marketing.getTasks.invalidate();
		},
		onError: (err) => {
			toast.error(err.message || "Failed to schedule task");
		},
	});

	const toggleTaskStatus = api.marketing.toggleTaskStatus.useMutation({
		onSuccess: () => {
			void utils.marketing.getTasks.invalidate();
		},
		onError: (err) => {
			toast.error(err.message || "Failed to update task");
		},
	});

	const deleteTask = api.marketing.deleteTask.useMutation({
		onSuccess: () => {
			toast.success("Task deleted");
			void utils.marketing.getTasks.invalidate();
		},
		onError: (err) => {
			toast.error(err.message || "Failed to delete task");
		},
	});

	const handleSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		if (!title.trim()) {
			toast.error("Please enter a task title");
			return;
		}
		const parsedDue = dueDate
			? new Date(dueDate)
			: new Date(Date.now() + 86_400_000);
		createTask.mutate({
			title: title.trim(),
			description: description.trim() || undefined,
			priority,
			dueDate: parsedDue,
			dealId: dealId !== "NONE" ? dealId : undefined,
		});
	};

	const tasks = tasksQuery.data ?? [];
	const pendingCount = tasks.filter((t) => t.status === "PENDING").length;
	const completedCount = tasks.filter((t) => t.status === "COMPLETED").length;

	return (
		<div className="mx-auto flex max-w-[1600px] flex-col gap-6 pb-8">
			{/* Top Control Bar */}
			<section className="border-border/70 bg-card/75 relative overflow-hidden rounded-3xl border p-6 shadow-sm backdrop-blur-md">
				<div className="relative z-10 flex flex-col justify-between gap-4 md:flex-row md:items-center">
					<div className="flex flex-col gap-1.5">
						<div className="flex items-center gap-2.5">
							<span className="border-primary/25 bg-primary/10 text-primary rounded-full border px-2.5 py-0.5 text-xs font-semibold">
								Workflow Productivity
							</span>
							<span className="text-muted-foreground text-xs">
								Tenant-Isolated Follow-up Engine
							</span>
						</div>
						<h1 className="text-foreground text-2xl font-bold tracking-tight sm:text-3xl">
							Tasks &amp; Follow-up Reminders
						</h1>
						<p className="text-muted-foreground text-sm">
							Schedule client touchpoints, track deal SLAs, and manage follow-up
							tasks across your workspace.
						</p>
					</div>

					<div className="flex flex-wrap items-center gap-3">
						<Button
							className="gap-2 rounded-xl shadow-xs"
							onClick={() => setDialogOpen(true)}
							size="sm"
						>
							<Plus className="h-4 w-4" />
							<span>Schedule Task</span>
						</Button>
					</div>
				</div>
				<div className="bg-primary/5 pointer-events-none absolute -top-16 -right-16 h-80 w-80 rounded-full blur-3xl" />
			</section>

			{/* Status Filter Bar */}
			<div className="flex flex-wrap items-center gap-2">
				{(
					[
						{ id: "ALL", label: "All Tasks" },
						{ id: "PENDING", label: "Pending" },
						{ id: "IN_PROGRESS", label: "In Progress" },
						{ id: "COMPLETED", label: "Completed" },
					] as const
				).map((tab) => (
					<Button
						className="rounded-xl"
						key={tab.id}
						onClick={() => setStatusFilter(tab.id)}
						size="sm"
						variant={statusFilter === tab.id ? "default" : "outline"}
					>
						{tab.label}
					</Button>
				))}
			</div>

			{/* 2-Column Task Grid */}
			<div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
				<div className="lg:col-span-8">
					<Card className="border-border/70 bg-card/75 rounded-2xl border backdrop-blur-md">
						<CardHeader className="border-border/60 flex flex-row items-center justify-between border-b pb-4">
							<CardTitle className="text-foreground text-lg font-bold">
								Scheduled Tasks &amp; Reminders
							</CardTitle>
							<Badge variant="outline">{tasks.length} Total</Badge>
						</CardHeader>
						<CardContent className="pt-5">
							{tasksQuery.isLoading ? (
								<div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
									<Loader2 className="h-4 w-4 animate-spin" />
									Loading workspace tasks...
								</div>
							) : tasks.length === 0 ? (
								<div className="border-border/80 bg-accent/20 flex flex-col items-center justify-center rounded-xl border border-dashed p-10 text-center">
									<Clock className="text-muted-foreground mb-2 h-8 w-8" />
									<p className="text-foreground text-sm font-semibold">
										No tasks in this view
									</p>
									<p className="text-muted-foreground mt-1 text-xs">
										Schedule a follow-up reminder to keep your pipeline moving.
									</p>
									<Button
										className="mt-4 gap-1.5 rounded-xl"
										onClick={() => setDialogOpen(true)}
										size="sm"
									>
										<Plus className="h-4 w-4" />
										Schedule Task
									</Button>
								</div>
							) : (
								<div className="space-y-3">
									{tasks.map((t) => {
										const isDone = t.status === "COMPLETED";
										return (
											<div
												className="group border-border/70 bg-background/60 hover:border-primary/40 hover:bg-card flex flex-col justify-between gap-3 rounded-xl border p-4 transition-all sm:flex-row sm:items-center"
												key={t.id}
											>
												<div className="flex items-start gap-3">
													<div className="border-primary/20 bg-primary/10 text-primary mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border">
														<Clock className="h-4 w-4" />
													</div>
													<div className="flex flex-col">
														<p
															className={`text-sm font-semibold transition-colors ${
																isDone
																	? "text-muted-foreground line-through"
																	: "text-foreground group-hover:text-primary"
															}`}
														>
															{t.title}
														</p>
														{t.description && (
															<p className="text-muted-foreground mt-0.5 text-xs">
																{t.description}
															</p>
														)}
														<p className="text-muted-foreground mt-1 text-xs">
															Due{" "}
															<span className="text-foreground/80 font-mono">
																{new Date(t.dueDate).toLocaleString()}
															</span>
														</p>
													</div>
												</div>

												<div className="flex flex-wrap items-center gap-2">
													{t.priority === "URGENT" && (
														<Badge variant="destructive">URGENT</Badge>
													)}
													{t.priority === "HIGH" && (
														<Badge variant="warning">HIGH</Badge>
													)}
													{t.priority === "MEDIUM" && (
														<Badge variant="secondary">MEDIUM</Badge>
													)}
													{t.priority === "LOW" && (
														<Badge variant="outline">LOW</Badge>
													)}

													<Button
														className="h-9"
														disabled={toggleTaskStatus.isPending}
														onClick={() =>
															toggleTaskStatus.mutate({
																taskId: t.id,
																status: isDone ? "PENDING" : "COMPLETED",
															})
														}
														size="sm"
														variant="outline"
													>
														{isDone ? (
															<>
																<RotateCcw className="mr-1 h-3.5 w-3.5" />
																Reopen
															</>
														) : (
															<>
																<CheckCircle2 className="mr-1 h-3.5 w-3.5 text-emerald-500" />
																Complete
															</>
														)}
													</Button>
													<Button
														aria-label="Delete task"
														className="text-muted-foreground hover:text-destructive h-9 w-9 p-0"
														disabled={deleteTask.isPending}
														onClick={() => deleteTask.mutate({ taskId: t.id })}
														size="sm"
														variant="ghost"
													>
														<Trash2 className="h-4 w-4" />
													</Button>
												</div>
											</div>
										);
									})}
								</div>
							)}
						</CardContent>
					</Card>
				</div>

				<div className="space-y-4 lg:col-span-4">
					<Card className="border-border/70 bg-card/75 rounded-2xl border backdrop-blur-md">
						<CardHeader className="border-border/60 border-b pb-4">
							<CardTitle className="text-foreground flex items-center gap-2 text-lg font-bold">
								<Calendar className="text-primary h-4 w-4" />
								Workspace Summary
							</CardTitle>
						</CardHeader>
						<CardContent className="space-y-4 pt-5">
							<div className="grid grid-cols-2 gap-3">
								<div className="border-border/60 bg-background/70 rounded-xl border p-3">
									<p className="text-muted-foreground text-xs">Pending</p>
									<p className="text-foreground mt-1 font-mono text-2xl font-bold">
										{pendingCount}
									</p>
								</div>
								<div className="border-border/60 bg-background/70 rounded-xl border p-3">
									<p className="text-muted-foreground text-xs">Completed</p>
									<p className="mt-1 font-mono text-2xl font-bold text-emerald-500">
										{completedCount}
									</p>
								</div>
							</div>

							<div className="border-border/80 bg-accent/20 flex flex-col items-center justify-center rounded-xl border border-dashed p-6 text-center">
								<div className="bg-primary/10 text-primary mb-3 flex h-12 w-12 items-center justify-center rounded-2xl">
									<Sparkles className="h-6 w-6" />
								</div>
								<h4 className="text-foreground text-sm font-semibold">
									Strict Tenant Isolation
								</h4>
								<p className="text-muted-foreground mt-1 text-xs leading-relaxed">
									Every task and follow-up reminder is scoped strictly to your
									active workspace organization.
								</p>
							</div>
						</CardContent>
					</Card>
				</div>
			</div>

			{/* Schedule Task Modal */}
			<Dialog onOpenChange={setDialogOpen} open={dialogOpen}>
				<DialogContent className="sm:max-w-lg">
					<DialogHeader>
						<DialogTitle>Schedule Follow-up Task</DialogTitle>
						<DialogDescription>
							Create a task or reminder linked to your pipeline or contacts.
						</DialogDescription>
					</DialogHeader>

					<form className="space-y-4" onSubmit={handleSubmit}>
						<div className="space-y-1.5">
							<Label htmlFor="task-title">Task Title *</Label>
							<Input
								id="task-title"
								onChange={(e) => setTitle(e.target.value)}
								placeholder="e.g., Follow up on revised proposal"
								required
								value={title}
							/>
						</div>

						<div className="space-y-1.5">
							<Label htmlFor="task-description">Notes / Description</Label>
							<Textarea
								id="task-description"
								onChange={(e) => setDescription(e.target.value)}
								placeholder="Optional context or call agenda..."
								rows={3}
								value={description}
							/>
						</div>

						<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
							<div className="space-y-1.5">
								<Label htmlFor="task-due">Due Date &amp; Time</Label>
								<Input
									id="task-due"
									onChange={(e) => setDueDate(e.target.value)}
									required
									type="datetime-local"
									value={dueDate}
								/>
							</div>

							<div className="space-y-1.5">
								<Label>Priority</Label>
								<Select
									onValueChange={(val) => setPriority(val as TaskPriority)}
									value={priority}
								>
									<SelectTrigger>
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="LOW">LOW</SelectItem>
										<SelectItem value="MEDIUM">MEDIUM</SelectItem>
										<SelectItem value="HIGH">HIGH</SelectItem>
										<SelectItem value="URGENT">URGENT</SelectItem>
									</SelectContent>
								</Select>
							</div>
						</div>

						<div className="space-y-1.5">
							<Label>Linked Deal (Optional)</Label>
							<Select onValueChange={setDealId} value={dealId}>
								<SelectTrigger>
									<SelectValue placeholder="None" />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="NONE">None</SelectItem>
									{(dealsQuery.data ?? []).map((d) => (
										<SelectItem key={d.id} value={d.id}>
											{d.title}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>

						<DialogFooter>
							<Button
								onClick={() => setDialogOpen(false)}
								type="button"
								variant="outline"
							>
								Cancel
							</Button>
							<Button disabled={createTask.isPending} type="submit">
								{createTask.isPending ? "Saving..." : "Save Task"}
							</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>
		</div>
	);
}
