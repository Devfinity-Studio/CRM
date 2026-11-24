import { ImageResponse } from "next/og";
import { FEATURE_REGISTRY } from "~/lib/features/registry";
import { getVerticalBySlug } from "~/lib/seo/solutions-data";

export const alt = "DevCRM Solution Overview";
export const size = {
	width: 1200,
	height: 630,
};
export const contentType = "image/png";

interface ImageProps {
	params: Promise<{
		feature: string;
		vertical: string;
	}>;
}

export default async function Image({ params }: ImageProps) {
	const { feature: featureKey, vertical: verticalSlug } = await params;
	const feature = FEATURE_REGISTRY[featureKey];
	const vertical = getVerticalBySlug(verticalSlug);

	const featureTitle = feature?.name ?? "Enterprise CRM Infrastructure";
	const verticalTitle = vertical?.name ?? "Modern B2B Teams";

	return new ImageResponse(
		(
			<div
				style={{
					height: "100%",
					width: "100%",
					display: "flex",
					flexDirection: "column",
					justifyContent: "space-between",
					backgroundColor: "#09090b",
					padding: "80px",
					fontFamily: "sans-serif",
					color: "#fafafa",
					border: "16px solid #18181b",
				}}
			>
				{/* Header */}
				<div
					style={{
						display: "flex",
						alignItems: "center",
						justifyContent: "space-between",
					}}
				>
					<div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
						<div
							style={{
								height: "48px",
								width: "48px",
								borderRadius: "14px",
								backgroundColor: "#3b82f6",
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
								color: "#ffffff",
								fontSize: "24px",
								fontWeight: "bold",
							}}
						>
							D
						</div>
						<span
							style={{ fontSize: "32px", fontWeight: "800", letterSpacing: "-1px" }}
						>
							Dev<span style={{ color: "#3b82f6" }}>CRM</span>
						</span>
					</div>

					<div
						style={{
							backgroundColor: "#27272a",
							padding: "10px 24px",
							borderRadius: "9999px",
							fontSize: "18px",
							fontWeight: "600",
							color: "#a1a1aa",
							border: "1px solid #3f3f46",
						}}
					>
						Tailored Solution
					</div>
				</div>

				{/* Body Content */}
				<div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
					<span
						style={{
							fontSize: "22px",
							color: "#3b82f6",
							fontWeight: "700",
							textTransform: "uppercase",
							letterSpacing: "1px",
						}}
					>
						{verticalTitle}
					</span>
					<h1
						style={{
							fontSize: "56px",
							fontWeight: "900",
							lineHeight: 1.15,
							letterSpacing: "-2px",
							color: "#ffffff",
							margin: 0,
						}}
					>
						{featureTitle}
					</h1>
					<p style={{ fontSize: "24px", color: "#a1a1aa", margin: 0, maxWidth: "900px" }}>
						Zero-lag pipeline management, quote conversions, and multi-tenant ledger control built for high-growth operations.
					</p>
				</div>

				{/* Footer Bar */}
				<div
					style={{
						display: "flex",
						alignItems: "center",
						justifyContent: "space-between",
						borderTop: "1px solid #27272a",
						paddingTop: "32px",
						fontSize: "18px",
						color: "#71717a",
					}}
				>
					<span>devcrm.io/solutions</span>
					<span style={{ color: "#22c55e", fontWeight: "600" }}>
						✓ Free Tier Available · Instant Workspace
					</span>
				</div>
			</div>
		),
		{
			...size,
		},
	);
}
