import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { Button } from "~/components/ui/button";

export default function MaintenancePage() {
	return (
		<main className="bg-background text-foreground flex min-h-dvh flex-col items-center justify-center px-4 text-center">
			<div className="border-border/80 bg-card/85 max-w-md space-y-5 rounded-3xl border p-8 shadow-xl backdrop-blur-md">
				<div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/20 bg-amber-500/10 text-amber-500">
					<ShieldAlert className="h-7 w-7" />
				</div>
				<div className="space-y-2">
					<h1 className="text-2xl font-bold tracking-tight">
						Scheduled Maintenance
					</h1>
					<p className="text-muted-foreground text-sm leading-relaxed">
						DevCRM is currently undergoing scheduled platform maintenance to
						improve performance and security. Please check back shortly.
					</p>
				</div>
				<div className="pt-2">
					<Button asChild className="rounded-xl" variant="outline">
						<Link href="/login">SuperAdmin Sign In</Link>
					</Button>
				</div>
			</div>
		</main>
	);
}
