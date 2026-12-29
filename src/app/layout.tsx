import "@/styles/globals.css";

import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Outfit } from "next/font/google";

import { SessionProvider } from "next-auth/react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { TRPCReactProvider } from "@/trpc/react";

function resolveBaseSiteUrl(): string {
	const raw = process.env.NEXTAUTH_URL?.trim().replace(/^["']|["']$/g, "");
	if (!raw) return "https://crm.devfinity.net";
	const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
	try {
		return new URL(candidate).toString().replace(/\/$/, "");
	} catch {
		return "https://crm.devfinity.net";
	}
}

const baseSiteUrl = resolveBaseSiteUrl();

export const metadata: Metadata = {
	metadataBase: new URL(baseSiteUrl),
	title: "DevCRM — Flagship B2B CRM, Sales Pipeline & Revenue Platform",
	description:
		"Modern B2B CRM, Sales Pipeline Kanban, Quote E-Signatures, Multi-currency GST/VAT Invoicing, Online Invoice Payments, and GSTR-1 Exports.",
	alternates: {
		canonical: "/",
	},
	openGraph: {
		type: "website",
		url: baseSiteUrl,
		siteName: "DevCRM",
		title: "DevCRM — Flagship B2B CRM, Sales Pipeline & Revenue Platform",
		description:
			"Close deals, sign quotes, and get paid faster with multi-currency GST/VAT invoicing, Razorpay/Stripe checkouts, and GSTR-1 exports.",
		images: [
			{
				url: "/og-image.png",
				width: 1200,
				height: 630,
				alt: "DevCRM Platform",
			},
		],
	},
	twitter: {
		card: "summary_large_image",
		title: "DevCRM — Flagship B2B CRM & Revenue Platform",
		description:
			"Multi-tenant B2B CRM, Quote E-Sign, Multi-Currency Invoicing, and GSTR-1 Exports.",
		images: ["/og-image.png"],
	},
	manifest: "/site.webmanifest",
	icons: {
		icon: [
			{ url: "/favicons/favicon.svg", type: "image/svg+xml" },
			{ url: "/favicons/favicon.ico" },
			{ url: "/favicons/favicon-16x16.png", sizes: "16x16", type: "image/png" },
			{ url: "/favicons/favicon-32x32.png", sizes: "32x32", type: "image/png" },
			{
				url: "/favicons/android-chrome-192x192.png",
				sizes: "192x192",
				type: "image/png",
			},
			{
				url: "/favicons/android-chrome-512x512.png",
				sizes: "512x512",
				type: "image/png",
			},
		],
		apple: [
			{
				url: "/favicons/apple-touch-icon.png",
				sizes: "180x180",
				type: "image/png",
			},
		],
		shortcut: ["/favicon.ico"],
	},
};

export const viewport: Viewport = {
	width: "device-width",
	initialScale: 1,
	maximumScale: 5,
	themeColor: [
		{ media: "(prefers-color-scheme: light)", color: "#fafafa" },
		{ media: "(prefers-color-scheme: dark)", color: "#0d1117" },
	],
};

const outfit = Outfit({
	subsets: ["latin"],
	variable: "--font-outfit",
});

const jetbrainsMono = JetBrains_Mono({
	subsets: ["latin"],
	variable: "--font-jetbrains-mono",
});

export default async function RootLayout({
	children,
}: Readonly<{ children: React.ReactNode }>) {
	return (
		<html
			className={`${outfit.variable} ${jetbrainsMono.variable} scroll-smooth`}
			lang="en"
		>
			<body className="bg-background text-foreground flex min-h-dvh flex-col">
				<SessionProvider>
					<TRPCReactProvider>
						<TooltipProvider delayDuration={150}>
							<div className="flex min-h-dvh flex-1 flex-col">{children}</div>
						</TooltipProvider>
					</TRPCReactProvider>
				</SessionProvider>
				<Toaster />
			</body>
		</html>
	);
}
