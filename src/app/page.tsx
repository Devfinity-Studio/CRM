import {
	ArrowRight,
	BarChart3,
	CheckCircle2,
	DollarSign,
	Layers,
	Shield,
	Sparkles,
	Users,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Button } from "~/components/ui/button";
import {
	BRAND_CONFIG,
	CMS_CONTENT,
	getRemoteBannerConfig,
	type FeatureIconIdentifier,
} from "~/config";
import { HydrateClient } from "~/trpc/server";

const BANNER_VARIANT_STYLES = {
	primary: {
		banner: "bg-primary/10 border-primary/20 text-foreground border-b",
		badge: "bg-primary text-primary-foreground",
	},
	warning: {
		banner: "bg-amber-500/10 border-amber-500/20 text-foreground border-b",
		badge: "bg-amber-500 text-white",
	},
	success: {
		banner: "bg-emerald-500/10 border-emerald-500/20 text-foreground border-b",
		badge: "bg-emerald-600 text-white",
	},
	info: {
		banner: "bg-sky-500/10 border-sky-500/20 text-foreground border-b",
		badge: "bg-sky-600 text-white",
	},
} as const;

const ICON_MAP: Record<FeatureIconIdentifier, typeof Layers> = {
	Layers,
	DollarSign,
	BarChart3,
	Shield,
	Users,
	Sparkles,
};

const COLOR_VARIANT_MAP: Record<
	"primary" | "emerald" | "sky" | "amber" | "purple",
	string
> = {
	primary: "border-primary/20 bg-primary/10 text-primary",
	emerald: "border-emerald-500/20 bg-emerald-500/10 text-emerald-500",
	sky: "border-sky-500/20 bg-sky-500/10 text-sky-500",
	amber: "border-amber-500/20 bg-amber-500/10 text-amber-500",
	purple: "border-purple-500/20 bg-purple-500/10 text-purple-500",
};

export default async function Home() {
	const { hero, showcase } = CMS_CONTENT;
	const banner = await getRemoteBannerConfig();
	const bannerStyle =
		BANNER_VARIANT_STYLES[banner.variant] ?? BANNER_VARIANT_STYLES.primary;

	return (
		<HydrateClient>
			<div className="bg-background text-foreground flex min-h-dvh flex-col">
				{/* Dynamic Remote Announcement Banner */}
				{banner.isEnabled && (
					<aside
						aria-label="Announcement"
						className={`${bannerStyle.banner} px-4 py-2 text-center text-xs`}
					>
						<span
							className={`${bannerStyle.badge} mr-2 rounded-full px-2 py-0.5 font-semibold`}
						>
							{banner.badge}
						</span>
						<span>{banner.message}</span>
						{banner.link && (
							<Link
								className="text-primary hover:underline ml-2 font-medium"
								href={banner.link.href}
							>
								{banner.link.label} &rarr;
							</Link>
						)}
					</aside>
				)}

				{/* Top Navigation Bar */}
				<header className="border-border/70 bg-card/85 sticky top-0 z-30 border-b backdrop-blur-md">
					<div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
						<Link
							className="flex items-center gap-2.5 text-lg font-bold tracking-tight"
							href="/"
						>
							<div className="bg-card border-border/80 flex h-9 w-9 items-center justify-center rounded-xl border p-1 shadow-xs">
								<Image
									alt={BRAND_CONFIG.assets.alt}
									className="h-full w-full object-contain"
									height={32}
									priority
									src={BRAND_CONFIG.assets.icon}
									width={32}
								/>
							</div>
							<span>
								Dev<span className="text-primary">CRM</span>
							</span>
						</Link>

						<div className="flex items-center gap-3">
							<Button
								asChild
								className="min-h-[44px] rounded-xl sm:min-h-9"
								variant="ghost"
							>
								<Link href="/login">Sign In</Link>
							</Button>
							<Button
								asChild
								className="min-h-[44px] rounded-xl font-semibold sm:min-h-9"
							>
								<Link href="/register">
									<span>Get Started</span>
									<ArrowRight className="ml-1.5 h-4 w-4" />
								</Link>
							</Button>
						</div>
					</div>
				</header>

				{/* Hero Section */}
				<main className="flex-1">
					<section className="relative overflow-hidden px-4 pt-16 pb-20 sm:px-6 lg:pt-24 lg:pb-32">
						<div className="mx-auto max-w-5xl space-y-6 text-center">
							<div className="border-primary/20 bg-primary/10 text-primary inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold">
								<Sparkles className="h-3.5 w-3.5" />
								<span>{hero.badgeText}</span>
							</div>

							<h1 className="text-foreground text-4xl font-extrabold tracking-tight sm:text-6xl lg:text-7xl">
								{hero.headlineMain}{" "}
								<br className="hidden sm:inline" />
								<span className="text-primary">
									{hero.headlineHighlight}
								</span>
							</h1>

							<p className="text-muted-foreground mx-auto max-w-2xl text-base leading-relaxed sm:text-xl">
								{hero.description}
							</p>

							<div className="flex flex-col items-center justify-center gap-3 pt-4 sm:flex-row">
								<Button
									asChild
									className="min-h-[44px] w-full rounded-xl px-6 text-sm font-semibold shadow-md sm:w-auto"
								>
									<Link href={hero.primaryCta.href}>
										{hero.primaryCta.label}
										<ArrowRight className="ml-2 h-4 w-4" />
									</Link>
								</Button>
							</div>

							<div className="text-muted-foreground flex flex-wrap items-center justify-center gap-6 pt-8 text-xs">
								{hero.trustBadges.map((badge) => (
									<div
										className="flex items-center gap-1.5"
										key={badge.label}
									>
										<CheckCircle2 className="h-4 w-4 text-emerald-500" />
										<span>{badge.label}</span>
									</div>
								))}
							</div>
						</div>
					</section>

					{/* Platform Capabilities Grid */}
					<section className="border-border/70 bg-card/40 border-t py-16 sm:py-24">
						<div className="mx-auto max-w-7xl px-4 sm:px-6">
							<div className="mb-12 space-y-2 text-center sm:mb-16">
								<h2 className="text-foreground text-2xl font-bold tracking-tight sm:text-3xl">
									{showcase.sectionTitle}
								</h2>
								<p className="text-muted-foreground mx-auto max-w-xl text-xs sm:text-sm">
									{showcase.sectionSubtitle}
								</p>
							</div>

							<div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
								{showcase.cards.map((card) => {
									const IconComponent =
										ICON_MAP[card.icon] ?? Layers;
									const colorStyle =
										COLOR_VARIANT_MAP[card.colorVariant] ??
										COLOR_VARIANT_MAP.primary;

									return (
										<div
											className="border-border/70 bg-card/85 space-y-3 rounded-3xl border p-6 shadow-sm backdrop-blur-md"
											key={card.id}
										>
											<div
												className={`flex h-10 w-10 items-center justify-center rounded-2xl border ${colorStyle}`}
											>
												<IconComponent className="h-5 w-5" />
											</div>
											<h3 className="text-foreground text-base font-bold">
												{card.title}
											</h3>
											<p className="text-muted-foreground text-xs leading-relaxed">
												{card.description}
											</p>
										</div>
									);
								})}
							</div>
						</div>
					</section>
				</main>

				{/* Footer */}
				<footer className="border-border/70 bg-card/85 border-t py-8">
					<div className="text-muted-foreground mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs sm:flex-row sm:px-6">
						<p>{BRAND_CONFIG.getCopyrightText()}</p>
						<div className="flex items-center gap-4">
							{BRAND_CONFIG.footerNav.map((nav) => (
								<Link
									className="hover:text-foreground"
									href={nav.href}
									key={nav.label}
								>
									{nav.label}
								</Link>
							))}
						</div>
					</div>
				</footer>
			</div>
		</HydrateClient>
	);
}
