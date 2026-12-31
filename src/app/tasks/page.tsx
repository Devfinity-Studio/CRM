import { DashboardLayout } from "~/components/layout/dashboard-layout";
import { TasksWorkspace } from "~/components/tasks/tasks-workspace";
import { auth } from "~/server/auth";

export default async function TasksPage() {
	const session = await auth();

	return (
		<DashboardLayout
			userEmail={session?.user?.email || "rep@devcrm.io"}
			userName={session?.user?.name || "Sales Rep"}
			userRole={session?.user?.systemRole || "USER"}
		>
			<TasksWorkspace />
		</DashboardLayout>
	);
}
