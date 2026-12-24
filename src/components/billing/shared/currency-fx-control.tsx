"use client";

import { RefreshCw } from "lucide-react";
import { useEffect } from "react";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { api } from "~/trpc/react";

const CURRENCIES = [
	{ code: "INR", label: "INR — Indian Rupee" },
	{ code: "USD", label: "USD — US Dollar" },
	{ code: "EUR", label: "EUR — Euro" },
	{ code: "GBP", label: "GBP — British Pound" },
	{ code: "AUD", label: "AUD — Australian Dollar" },
	{ code: "CAD", label: "CAD — Canadian Dollar" },
	{ code: "SGD", label: "SGD — Singapore Dollar" },
	{ code: "AED", label: "AED — UAE Dirham" },
	{ code: "JPY", label: "JPY — Japanese Yen" },
];

export function getCurrencySymbol(currency: string): string {
	try {
		const parts = new Intl.NumberFormat("en-US", {
			style: "currency",
			currency: currency.toUpperCase(),
		}).formatToParts(0);
		return parts.find((p) => p.type === "currency")?.value ?? currency;
	} catch {
		return currency;
	}
}

interface CurrencyFxControlProps {
	currency: string;
	baseCurrency: string;
	exchangeRate: number;
	totalAmountCents: number;
	onCurrencyChange: (currency: string) => void;
	onExchangeRateChange: (rate: number) => void;
}

export function CurrencyFxControl({
	currency,
	baseCurrency,
	exchangeRate,
	totalAmountCents,
	onCurrencyChange,
	onExchangeRateChange,
}: CurrencyFxControlProps) {
	const isForeign = currency.toUpperCase() !== baseCurrency.toUpperCase();

	const { data: fxData, isFetching } = api.billing.getExchangeRate.useQuery(
		{
			fromCurrency: currency,
			toCurrency: baseCurrency,
		},
		{
			enabled: isForeign,
			staleTime: 60 * 60 * 1000,
		},
	);

	useEffect(() => {
		if (!isForeign) {
			onExchangeRateChange(1);
			return;
		}
		if (fxData?.rate && Number.isFinite(fxData.rate)) {
			onExchangeRateChange(fxData.rate);
		}
	}, [isForeign, fxData?.rate, onExchangeRateChange]);

	const convertedFormatted = new Intl.NumberFormat("en-US", {
		style: "currency",
		currency: baseCurrency.toUpperCase(),
	}).format((totalAmountCents / 100) * (exchangeRate || 1));

	return (
		<div className="border-border/70 bg-muted/30 space-y-3 rounded-xl border p-3.5">
			<div className="grid gap-3 sm:grid-cols-2">
				<div className="space-y-1.5">
					<Label className="text-xs font-medium">Document Currency</Label>
					<Select onValueChange={onCurrencyChange} value={currency}>
						<SelectTrigger className="h-9 text-xs">
							<SelectValue placeholder="Currency" />
						</SelectTrigger>
						<SelectContent>
							{CURRENCIES.map((c) => (
								<SelectItem key={c.code} value={c.code}>
									{c.label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>

				{isForeign && (
					<div className="space-y-1.5">
						<Label className="flex items-center justify-between text-xs font-medium">
							<span>
								FX Rate (1 {currency} → {baseCurrency})
							</span>
							{isFetching && (
								<RefreshCw className="text-muted-foreground h-3 w-3 animate-spin" />
							)}
						</Label>
						<Input
							className="h-9 font-mono text-xs"
							min="0.000001"
							onChange={(e) => {
								const val = Number(e.target.value);
								if (Number.isFinite(val) && val > 0) {
									onExchangeRateChange(val);
								}
							}}
							step="0.000001"
							type="number"
							value={exchangeRate}
						/>
					</div>
				)}
			</div>

			{isForeign && (
				<p className="text-muted-foreground text-xs">
					Locked base currency equivalent:{" "}
					<span className="text-foreground font-semibold">
						{convertedFormatted}
					</span>{" "}
					{fxData?.provider ? `(${fxData.provider})` : ""}
				</p>
			)}
		</div>
	);
}
