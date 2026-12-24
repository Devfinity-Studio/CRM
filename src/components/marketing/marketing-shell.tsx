import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type React from "react";
import { Button } from "~/components/ui/button";
import { SITE_CONFIG } from "~/config/site";

export function MarketingShell({ children }: { children: React.ReactNode }) {
	return (
		<div className="bg-background text-foreground flex min-h-dvh flex-col">
			{/* Sticky Glassmorphic Navbar */}
			<header className="border-border/60 bg-background/80 sticky top-0 z-50 border-b backdrop-blur-xl">
				<div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
					<Link className="flex items-center gap-2.5" href="/">
						<div className="border-border/80 bg-card flex h-9 w-9 items-center justify-center rounded-xl border p-1.5 shadow-xs">
							<Image
								alt={SITE_CONFIG.name}
								className="h-full w-full object-contain"
								height={28}
								src="/devfinity.png"
								width={28}
							/>
						</div>
						<span className="text-lg font-bold tracking-tight">
							{SITE_CONFIG.name}
						</span>
					</Link>

					<nav className="text-muted-foreground hidden items-center gap-7 text-sm font-medium md:flex">
						<Link
							className="hover:text-foreground transition-colors"
							href="/#features"
						>
							Features
						</Link>
						<Link
							className="hover:text-foreground transition-colors"
							href="/pricing"
						>
							Pricing
						</Link>
						<Link
							className="hover:text-foreground transition-colors"
							href="/solutions/invoicing/tech-agencies"
						>
							Docs / Solutions
						</Link>
					</nav>

					<div className="flex items-center gap-2.5">
						<Link href="/login">
							<Button size="sm" variant="ghost">
								Log In
							</Button>
						</Link>
						<Link href="/register">
							<Button className="gap-1.5 rounded-xl shadow-xs" size="sm">
								Start Free
								<ArrowRight className="h-3.5 w-3.5" />
							</Button>
						</Link>
					</div>
				</div>
			</header>

			<main className="flex-1">{children}</main>

			{/* Structured Footer */}
			<footer className="border-border/70 bg-card/40 border-t">
				<div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
					<div className="space-y-3">
						<div className="flex items-center gap-2">
							<Image
								alt={SITE_CONFIG.name}
								className="h-6 w-6 object-contain"
								height={24}
								src="/devfinity.png"
								width={24}
							/>
							<span className="text-base font-bold">{SITE_CONFIG.name}</span>
						</div>
						<p className="text-muted-foreground text-xs leading-relaxed">
							{SITE_CONFIG.tagline}. Built for high-velocity B2B teams across
							sales, invoicing, and compliance.
						</p>
					</div>

					<div className="space-y-2.5 text-xs">
						<p className="text-foreground font-semibold tracking-wider uppercase">
							Product
						</p>
						<ul className="text-muted-foreground space-y-2">
							<li>
								<Link className="hover:text-foreground" href="/#features">
									Features
								</Link>
							</li>
							<li>
								<Link className="hover:text-foreground" href="/pricing">
									Live Pricing
								</Link>
							</li>
							<li>
								<Link
									className="hover:text-foreground"
									href="/solutions/deals/saas-startups"
								>
									Solutions
								</Link>
							</li>
						</ul>
					</div>

					<div className="space-y-2.5 text-xs">
						<p className="text-foreground font-semibold tracking-wider uppercase">
							Legal &amp; Compliance
						</p>
						<ul className="text-muted-foreground space-y-2">
							<li>
								<Link className="hover:text-foreground" href="/privacy">
									Privacy Policy
								</Link>
							</li>
							<li>
								<Link className="hover:text-foreground" href="/terms">
									Terms of Service
								</Link>
							</li>
							<li>
								<Link className="hover:text-foreground" href="/refund">
									Refund &amp; Cancellation Policy
								</Link>
							</li>
						</ul>
					</div>

					<div className="space-y-2.5 text-xs">
						<p className="text-foreground font-semibold tracking-wider uppercase">
							Support
						</p>
						<p className="text-muted-foreground">
							Questions or enterprise onboarding?
						</p>
						<a
							className="text-primary inline-block font-medium hover:underline"
							href={`mailto:${SITE_CONFIG.supportEmail}`}
						>
							{SITE_CONFIG.supportEmail}
						</a>
					</div>
				</div>
				<div className="border-border/60 text-muted-foreground border-t py-5 text-center text-xs">
					© {new Date().getFullYear()} {SITE_CONFIG.name} (Devfinity). All
					rights reserved.
				</div>
			</footer>
		</div>
	);
}
