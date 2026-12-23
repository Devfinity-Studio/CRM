import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "~/server/auth";

export default async function SuperAdminLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	const session = await auth();

	if (!session?.user) {
		redirect("/login");
	}

	if (session.user.systemRole !== "SUPER_ADMIN") {
		redirect("/dashboard");
	}

	return (
		<div className="bg-background flex min-h-dvh flex-col">
			<header className="border-border/70 bg-card/85 sticky top-0 z-40 border-b px-4 py-3.5 backdrop-blur-md sm:px-6">
				<div className="mx-auto flex max-w-7xl items-center justify-between">
					<div className="flex items-center gap-6">
						<Link
							className="text-foreground flex items-center gap-2 text-lg font-bold tracking-tight"
							href="/superadmin"
						>
							<span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
							<span>SuperAdmin</span>
						</Link>
						<nav className="flex items-center gap-1 sm:gap-2">
							<Link
								className="text-muted-foreground hover:bg-accent/60 hover:text-foreground rounded-xl px-3 py-1.5 text-xs font-medium transition-colors"
								href="/superadmin"
							>
								Overview
							</Link>
							<Link
								className="text-muted-foreground hover:bg-accent/60 hover:text-foreground rounded-xl px-3 py-1.5 text-xs font-medium transition-colors"
								href="/superadmin/tenants"
							>
								Tenants
							</Link>
							<Link
								className="text-muted-foreground hover:bg-accent/60 hover:text-foreground rounded-xl px-3 py-1.5 text-xs font-medium transition-colors"
								href="/superadmin/plans"
							>
								Plans
							</Link>
							<Link
								className="text-muted-foreground hover:bg-accent/60 hover:text-foreground rounded-xl px-3 py-1.5 text-xs font-medium transition-colors"
								href="/superadmin/features"
							>
								Features
							</Link>
							<Link
								className="text-muted-foreground hover:bg-accent/60 hover:text-foreground rounded-xl px-3 py-1.5 text-xs font-medium transition-colors"
								href="/superadmin/taxes"
							>
								Taxes
							</Link>
							<Link
								className="text-muted-foreground hover:bg-accent/60 hover:text-foreground rounded-xl px-3 py-1.5 text-xs font-medium transition-colors"
								href="/superadmin/templates"
							>
								Templates
							</Link>
							<Link
								className="text-muted-foreground hover:bg-accent/60 hover:text-foreground rounded-xl px-3 py-1.5 text-xs font-medium transition-colors"
								href="/superadmin/jobs"
							>
								Jobs
							</Link>
							<Link
								className="text-muted-foreground hover:bg-accent/60 hover:text-foreground rounded-xl px-3 py-1.5 text-xs font-medium transition-colors"
								href="/superadmin/integrations"
							>
								Integrations
							</Link>
							<Link
								className="text-muted-foreground hover:bg-accent/60 hover:text-foreground rounded-xl px-3 py-1.5 text-xs font-medium transition-colors"
								href="/superadmin/audit"
							>
								Audit Trail
							</Link>
							<Link
								className="text-muted-foreground hover:bg-accent/60 hover:text-foreground rounded-xl px-3 py-1.5 text-xs font-medium transition-colors"
								href="/superadmin/users"
							>
								Global Users
							</Link>
							<Link
								className="text-muted-foreground hover:bg-accent/60 hover:text-foreground rounded-xl px-3 py-1.5 text-xs font-medium transition-colors"
								href="/superadmin/settings"
							>
								Settings
							</Link>
						</nav>
					</div>
					<div className="text-muted-foreground flex items-center gap-3 text-xs">
						<span className="hidden font-mono sm:inline-block">
							{session.user.email}
						</span>
						<Link
							className="border-border/70 bg-background/50 text-foreground hover:bg-accent rounded-xl border px-3 py-1.5 font-medium"
							href="/dashboard"
						>
							CRM App →
						</Link>
					</div>
				</div>
			</header>
			<main className="mx-auto w-full max-w-7xl flex-1 p-4 pb-20 sm:p-6 md:p-8">
				{children}
			</main>
		</div>
	);
}
