"use client";

import { Loader2, Package } from "lucide-react";
import { useParams } from "next/navigation";
import { Badge } from "~/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { api } from "~/trpc/react";

export default function PublicCataloguePage() {
	const params = useParams<{ id: string }>();
	const { data, isLoading, error } = api.public.getPublicCatalogue.useQuery(
		{ id: params.id },
		{ enabled: Boolean(params.id) },
	);

	if (isLoading) {
		return (
			<div className="flex min-h-dvh items-center justify-center">
				<Loader2 className="text-primary h-8 w-8 animate-spin" />
			</div>
		);
	}

	if (error || !data) {
		return (
			<div className="flex min-h-dvh flex-col items-center justify-center p-6 text-center">
				<h1 className="text-xl font-bold">Catalogue Unavailable</h1>
				<p className="text-muted-foreground mt-1 text-sm">
					This product catalogue may have been set to private or removed.
				</p>
			</div>
		);
	}

	const currency = data.organization?.baseCurrency || "INR";

	return (
		<div className="bg-background min-h-dvh px-4 py-10 sm:px-8">
			<div className="mx-auto max-w-5xl space-y-8">
				<div className="border-border/60 border-b pb-6">
					<p className="text-primary text-xs font-semibold tracking-wider uppercase">
						{data.organization?.name || "Digital Catalogue"}
					</p>
					<h1 className="mt-1 text-3xl font-bold tracking-tight">
						{data.catalogue.title}
					</h1>
					{data.catalogue.description && (
						<p className="text-muted-foreground mt-2 text-sm">
							{data.catalogue.description}
						</p>
					)}
				</div>

				<div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
					{data.products.map((prod) => (
						<Card className="rounded-2xl" key={prod.id}>
							<CardHeader className="pb-2">
								<div className="flex items-start justify-between gap-2">
									<CardTitle className="flex items-center gap-2 text-base">
										<Package className="text-primary h-4 w-4" />
										{prod.name}
									</CardTitle>
									<Badge variant="outline">{prod.type}</Badge>
								</div>
								{prod.sku && (
									<p className="text-muted-foreground font-mono text-xs">
										SKU: {prod.sku}
									</p>
								)}
							</CardHeader>
							<CardContent className="space-y-3">
								{prod.description && (
									<p className="text-muted-foreground text-xs">
										{prod.description}
									</p>
								)}
								<div className="text-xl font-bold tabular-nums">
									{new Intl.NumberFormat("en-IN", {
										style: "currency",
										currency,
									}).format(prod.unitPrice)}
								</div>
							</CardContent>
						</Card>
					))}
				</div>
			</div>
		</div>
	);
}
