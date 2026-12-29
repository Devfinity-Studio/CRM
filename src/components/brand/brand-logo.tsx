import { cn } from "~/lib/utils";

const LOGO_PATH_D =
	"M636.65 938.46c-1.6,0.17 -3.19,0.33 -4.8,0.48 1.61,-0.15 3.21,-0.31 4.8,-0.48zm313.78 -349.39c0,180.58 -138.03,330.47 -313.78,349.39 -1.62,0.1 -3.22,0.26 -4.8,0.48 -30.14,4.22 -53.54,30.12 -53.63,61.25l-0.42 178.82 62.3 0.1c307.32,-19.47 552.7,-276.96 552.7,-588.96 0,-324.58 -265.56,-590.15 -590.15,-590.15l-542.52 0c-33.07,0 -60.13,27.06 -60.13,60.13l0 504.22 0 51.61 188.6 0c28.39,0 51.61,-23.22 51.61,-51.61l0 -322.7c0,-2.19 1.79,-3.97 3.97,-3.97l354.87 0c193.26,0 351.39,158.12 351.39,351.39zm-565.33 -180.3l0 256.21 96.05 0 0 -165.01c0,-7.89 6.45,-14.34 14.34,-14.34l89.73 0c62.11,0 112.91,50.81 112.91,112.91l0 1.95c0,55.2 -45.16,100.37 -100.37,100.37l-108.86 0 -7.76 0 -216.78 0c-110.61,0 -201.1,90.49 -201.1,201.09l0 2.24c0,117.99 96.53,214.51 214.52,214.51 116.11,0 211.12,-95 211.12,-211.11l0 -67.67 -103.8 0.04 0 66.98c0,59.98 -49.08,109.07 -109.07,109.07 -60.96,0 -110.83,-49.88 -110.83,-110.83l0 -0.46c0,-56.79 46.45,-103.25 103.25,-103.25l116.64 0.02 223.1 0c107.22,0 194.96,-87.73 194.96,-194.96l0 -6.29c0,-120.62 -98.7,-219.32 -219.32,-219.32l-170.89 0c-15.31,0 -27.85,12.53 -27.85,27.84z";

const SIZE_CLASSES = {
	xs: {
		badge: "h-8 w-8 rounded-lg p-1",
		mark: "h-6 w-6",
	},
	sm: {
		badge: "h-10 w-10 rounded-xl p-1.5",
		mark: "h-7 w-7",
	},
	md: {
		badge: "h-12 w-12 rounded-xl p-1.5",
		mark: "h-9 w-9",
	},
	lg: {
		badge: "h-16 w-16 rounded-2xl p-2",
		mark: "h-12 w-12",
	},
} as const;

export interface BrandLogoProps {
	size?: keyof typeof SIZE_CLASSES;
	variant?: "badge" | "mark" | "accent";
	className?: string;
	iconClassName?: string;
}

/**
 * Vector BrandLogo sourced from public/Logo.svg matching DevfinityFrontend's
 * monochrome adaptive studio aesthetic (obsidian black in Light Mode, pure white in Dark Mode).
 */
export function BrandLogo({
	size = "sm",
	variant = "badge",
	className,
	iconClassName,
}: BrandLogoProps) {
	const svg = (
		<svg
			aria-label="Devfinity CRM Logo"
			className={cn(
				variant === "mark" ? SIZE_CLASSES[size].mark : "h-full w-full",
				variant === "badge" && "text-zinc-950 dark:text-white",
				variant === "mark" && "text-zinc-950 dark:text-white",
				iconClassName,
			)}
			clipRule="evenodd"
			fillRule="evenodd"
			role="img"
			viewBox="0 0 1192.8 1179.11"
			xmlns="http://www.w3.org/2000/svg"
		>
			<path d={LOGO_PATH_D} fill="currentColor" />
		</svg>
	);

	if (variant === "mark") {
		return <span className={cn("inline-flex shrink-0", className)}>{svg}</span>;
	}

	if (variant === "accent") {
		return (
			<div
				className={cn(
					"flex shrink-0 items-center justify-center bg-gradient-to-br from-[#0A84FF] to-indigo-600 text-white shadow-sm ring-1 ring-blue-500/20",
					SIZE_CLASSES[size].badge,
					className,
				)}
			>
				{svg}
			</div>
		);
	}

	return (
		<div
			className={cn(
				"relative flex shrink-0 items-center justify-center overflow-hidden border border-zinc-200/90 bg-white shadow-xs transition-all duration-300 dark:border-zinc-700/80 dark:bg-zinc-950",
				SIZE_CLASSES[size].badge,
				className,
			)}
		>
			{svg}
		</div>
	);
}
