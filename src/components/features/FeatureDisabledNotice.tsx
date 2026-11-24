import React from "react";

export function FeatureDisabledNotice({
	featureName,
	customMessage,
}: {
	readonly featureName: string;
	readonly customMessage?: string;
}) {
	return (
		<div className="border-border/70 bg-card/50 flex min-h-[320px] flex-col items-center justify-center rounded-3xl border border-dashed p-8 text-center backdrop-blur-md">
			<div className="bg-muted text-muted-foreground flex h-12 w-12 items-center justify-center rounded-2xl">
				<span className="text-xl font-bold">🔒</span>
			</div>
			<h3 className="text-foreground mt-4 text-lg font-bold">
				{featureName} is Unavailable
			</h3>
			<p className="text-muted-foreground mt-1.5 max-w-md text-sm leading-relaxed">
				{customMessage ??
					"This capability is not currently active for your organization. Contact your administrator or support to enable this feature."}
			</p>
		</div>
	);
}
