"use client";

import { ArrowRight, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type React from "react";
import { useState } from "react";
import { BrandLogo } from "~/components/brand/brand-logo";
import { Button } from "~/components/ui/button";
import { SITE_CONFIG } from "~/config/site";

export interface MarketingShellProps {
	children: React.ReactNode;
	registerHref?: string;
}

const NAV_ITEMS = [
	{ label: "Features", href: "/features", matchPrefix: "/features" },
	{ label: "Pricing", href: "/pricing", matchPrefix: "/pricing" },
	{
		label: "Solutions",
		href: "/solutions/invoicing/tech-agencies",
		matchPrefix: "/solutions",
	},
] as const;

export function MarketingShell({
	children,
	registerHref = "/register",
}: MarketingShellProps) {
	const pathname = usePathname();
	const [mobileOpen, setMobileOpen] = useState(false);

	return (
		<div className="bg-background text-foreground flex min-h-dvh flex-col">
			{/* Sticky Glassmorphic Navbar (Devfinity Studio Parity) */}
			<header className="sticky top-0 z-50 w-full border-b border-black/[0.06] bg-white/75 backdrop-blur-md transition-all duration-300 supports-[backdrop-filter]:bg-white/60 dark:border-white/10 dark:bg-zinc-950/80 dark:supports-[backdrop-filter]:bg-zinc-950/70">
				<div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
					<Link
						className="group flex items-center space-x-2.5 select-none"
						href="/"
					>
						<BrandLogo
							className="group-hover:border-zinc-900/35 group-hover:shadow-md group-hover:shadow-black/5 dark:group-hover:border-white/40 dark:group-hover:shadow-white/5"
							iconClassName="transition-transform duration-300 group-hover:scale-110"
							size="sm"
							variant="badge"
						/>
						<div className="flex flex-col">
							<span className="text-xl font-extrabold tracking-tight text-zinc-900 transition-colors group-hover:text-blue-600 dark:text-zinc-100 dark:group-hover:text-blue-400">
								Dev<span className="text-primary">CRM</span>
							</span>
							<span className="-mt-1 font-mono text-[10px] font-semibold tracking-wider text-zinc-600 uppercase dark:text-zinc-400">
								Devfinity
							</span>
						</div>
					</Link>

					<nav
						aria-label="Main navigation"
						className="hidden items-center space-x-1 rounded-full border border-black/[0.05] bg-black/[0.03] p-1.5 md:flex dark:border-white/10 dark:bg-white/[0.05]"
					>
						{NAV_ITEMS.map((item) => {
							const isActive =
								pathname === item.matchPrefix ||
								pathname?.startsWith(`${item.matchPrefix}/`);
							return (
								<Link
									className={`relative rounded-full px-5 py-2 text-sm font-medium transition-all duration-200 ${
										isActive
											? "border border-blue-200/70 bg-gradient-to-r from-blue-50 via-indigo-50 to-purple-50 font-semibold text-blue-700 shadow-xs dark:border-blue-500/40 dark:from-blue-950/80 dark:via-indigo-950/80 dark:to-purple-950/80 dark:text-blue-300"
											: "text-zinc-600 hover:bg-white hover:text-zinc-900 hover:shadow-sm dark:text-zinc-300 dark:hover:bg-zinc-800/90 dark:hover:text-white"
									}`}
									href={item.href}
									key={item.href}
								>
									{item.label}
									{isActive && (
										<span className="absolute bottom-1 left-1/2 h-1 w-4 -translate-x-1/2 rounded-full bg-gradient-to-r from-blue-600 via-violet-600 to-emerald-500" />
									)}
								</Link>
							);
						})}
					</nav>

					<div className="flex items-center gap-2">
						<Link className="hidden sm:inline-flex" href="/login">
							<Button
								className="rounded-full px-4 font-medium"
								size="sm"
								variant="ghost"
							>
								Log In
							</Button>
						</Link>
						<Link href={registerHref}>
							<Button
								className="glow-btn-primary hover-shimmer-sweep gap-1.5 rounded-full bg-gradient-to-r from-[#0A84FF] to-indigo-600 px-5 text-white hover:from-blue-600 hover:to-indigo-700"
								size="sm"
							>
								Start Free
								<ArrowRight className="h-3.5 w-3.5" />
							</Button>
						</Link>
						<button
							aria-expanded={mobileOpen}
							aria-label={
								mobileOpen ? "Close navigation menu" : "Open navigation menu"
							}
							className="inline-flex items-center justify-center rounded-xl p-2 text-zinc-700 transition-colors hover:bg-black/[0.05] md:hidden dark:text-zinc-200 dark:hover:bg-white/10"
							onClick={() => setMobileOpen((prev) => !prev)}
							type="button"
						>
							{mobileOpen ? (
								<X className="h-5 w-5" />
							) : (
								<Menu className="h-5 w-5" />
							)}
						</button>
					</div>
				</div>

				{mobileOpen && (
					<div className="border-t border-black/[0.06] bg-white/95 px-4 py-4 backdrop-blur-xl md:hidden dark:border-white/10 dark:bg-zinc-950/95">
						<nav aria-label="Mobile navigation" className="space-y-1.5">
							{NAV_ITEMS.map((item) => {
								const isActive =
									pathname === item.matchPrefix ||
									pathname?.startsWith(`${item.matchPrefix}/`);
								return (
									<Link
										className={`block rounded-xl px-4 py-2.5 text-sm font-medium transition-colors ${
											isActive
												? "bg-blue-50 font-semibold text-blue-600 dark:bg-blue-950/60 dark:text-blue-300"
												: "text-zinc-700 hover:bg-black/[0.04] dark:text-zinc-300 dark:hover:bg-white/10"
										}`}
										href={item.href}
										key={item.href}
										onClick={() => setMobileOpen(false)}
									>
										{item.label}
									</Link>
								);
							})}
							<Link
								className="block rounded-xl px-4 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-black/[0.04] dark:text-zinc-300 dark:hover:bg-white/10"
								href="/login"
								onClick={() => setMobileOpen(false)}
							>
								Log In
							</Link>
						</nav>
					</div>
				)}
			</header>

			<main className="flex-1">{children}</main>

			{/* Structured Footer (Devfinity Studio Parity) */}
			<footer className="relative overflow-hidden border-t border-black/[0.06] bg-white/75 backdrop-blur-md transition-colors dark:border-white/10 dark:bg-zinc-950/80">
				<div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-blue-500/40 via-orange-400/40 via-violet-500/40 to-emerald-500/40" />
				<div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
					<div className="space-y-3">
						<Link
							className="group flex items-center space-x-2.5 select-none"
							href="/"
						>
							<BrandLogo
								className="group-hover:border-zinc-900/35 group-hover:shadow-md group-hover:shadow-black/5 dark:group-hover:border-white/40 dark:group-hover:shadow-white/5"
								iconClassName="transition-transform duration-300 group-hover:scale-110"
								size="xs"
								variant="badge"
							/>
							<div className="flex items-center space-x-2">
								<span className="text-lg font-extrabold tracking-tight text-zinc-900 transition-colors group-hover:text-blue-600 dark:text-white dark:group-hover:text-blue-400">
									Dev<span className="text-primary">CRM</span>
								</span>
								<span className="rounded-full border border-blue-200/70 bg-gradient-to-r from-blue-50 to-purple-50 px-2 py-0.5 font-mono text-xs font-semibold text-blue-600 dark:border-blue-500/30 dark:from-blue-950/60 dark:to-purple-950/60 dark:text-blue-300">
									Devfinity
								</span>
							</div>
						</Link>
						<p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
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
								<Link className="hover:text-foreground" href="/features">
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
									href="/solutions/invoicing/tech-agencies"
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
				<div className="border-t border-black/[0.05] py-5 text-center font-mono text-xs text-zinc-600 dark:border-white/10 dark:text-zinc-400">
					© {new Date().getFullYear()} Devfinity Studio. All rights reserved.
				</div>
			</footer>
		</div>
	);
}
