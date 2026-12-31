const COUNTRY_TO_CURRENCY: Record<string, string> = {
	IN: "INR",
	INDIA: "INR",
	US: "USD",
	USA: "USD",
	"UNITED STATES": "USD",
	GB: "GBP",
	UK: "GBP",
	"UNITED KINGDOM": "GBP",
	AE: "AED",
	UAE: "AED",
	SG: "SGD",
	AU: "AUD",
	CA: "CAD",
	DE: "EUR",
	FR: "EUR",
	ES: "EUR",
	IT: "EUR",
	NL: "EUR",
	IE: "EUR",
};

/**
 * Resolves the default currency from organization settings, country, pincode, or browser locale,
 * falling back to "INR".
 */
export function resolveDefaultCurrency(input?: {
	currency?: string | null;
	country?: string | null;
	pincode?: string | null;
	locale?: string | null;
}): string {
	const explicit = input?.currency?.trim().toUpperCase();
	if (explicit && explicit.length === 3) {
		return explicit;
	}

	const country = input?.country?.trim().toUpperCase();
	if (country && COUNTRY_TO_CURRENCY[country]) {
		return COUNTRY_TO_CURRENCY[country];
	}

	const pincode = input?.pincode?.trim();
	// Indian 6-digit PIN code
	if (pincode && /^[1-9][0-9]{5}$/.test(pincode)) {
		return "INR";
	}
	// US 5-digit ZIP code
	if (pincode && /^\d{5}(-\d{4})?$/.test(pincode)) {
		return "USD";
	}

	const locale = input?.locale?.trim().toUpperCase();
	if (locale) {
		const region = locale.split(/[-_]/)[1];
		if (region && COUNTRY_TO_CURRENCY[region]) {
			return COUNTRY_TO_CURRENCY[region];
		}
	}

	return "INR";
}

/**
 * Formats a whole-unit plan price (e.g. 29 -> $29 or ₹2,450) using Intl.NumberFormat.
 */
export function formatPlanPrice(amountUnits: number, currency = "INR"): string {
	if (!Number.isFinite(amountUnits) || amountUnits <= 0) {
		return "Free";
	}
	const curr = currency.toUpperCase();
	const locale = curr === "INR" ? "en-IN" : "en-US";
	return new Intl.NumberFormat(locale, {
		style: "currency",
		currency: curr,
		maximumFractionDigits: 0,
	}).format(amountUnits);
}
