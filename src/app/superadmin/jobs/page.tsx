"use client";

import { RefreshCw, RotateCcw } from "lucide-react";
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
import { api } from "~/trpc/react";

export default function SuperAdminJobsPage() {
	const utils = api.useUtils();
	const {
		data: jobs,
		isLoading,
		refetch,
	} = api.superadmin.getOutboxJobs.useQuery();

	const replayMutation = api.superadmin.replayOutboxJob.useMutation({
		onSuccess: () => {
			toast.success("Job re-queued as PENDING");
			utils.superadmin.getOutboxJobs.invalidate();
		},
		onError: (err) => toast.error(err.message),
	});

	return (
		<div className="space-y-8">
			<div className="flex items-center justify-between">
				<div>
					<h1 className="text-3xl font-bold">Durable Outbox Jobs</h1>
					<p className="text-muted-foreground mt-1">
						Inspect webhook and email delivery jobs and replay DEAD_LETTER
						failures.
					</p>
				</div>
				<Button onClick={() => refetch()} size="sm" variant="outline">
					<RefreshCw className="mr-2 h-4 w-4" />
					Refresh
				</Button>
			</div>

			<Card>
				<CardHeader>
					<CardTitle>Recent Jobs ({jobs?.length ?? 0})</CardTitle>
					<CardDescription>
						Jobs exceeding max retries move to DEAD_LETTER until manually
						replayed.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-3">
					{isLoading ? (
						<p className="text-muted-foreground text-sm">
							Loading outbox jobs...
						</p>
					) : jobs?.length === 0 ? (
						<p className="text-muted-foreground text-sm">
							No outbox jobs recorded yet.
						</p>
					) : (
						jobs?.map((job) => (
							<div
								className="border-border/70 flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between"
								key={job.id}
							>
								<div className="space-y-1">
									<div className="flex items-center gap-2">
										<Badge variant="outline">{job.jobType}</Badge>
										<Badge
											variant={
												job.status === "DEAD_LETTER"
													? "destructive"
													: job.status === "COMPLETED"
														? "default"
														: "secondary"
											}
										>
											{job.status}
										</Badge>
										<span className="text-muted-foreground font-mono text-xs">
											Attempts: {job.attempts}/{job.maxAttempts}
										</span>
									</div>
									{job.lastError && (
										<p className="text-destructive text-xs">{job.lastError}</p>
									)}
								</div>
								{job.status === "DEAD_LETTER" && (
									<Button
										disabled={replayMutation.isPending}
										onClick={() => replayMutation.mutate({ id: job.id })}
										size="sm"
										variant="secondary"
									>
										<RotateCcw className="mr-1.5 h-3.5 w-3.5" />
										Replay Job
									</Button>
								)}
							</div>
						))
					)}
				</CardContent>
			</Card>
		</div>
	);
}
