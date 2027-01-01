const ONES = [
	"",
	"One",
	"Two",
	"Three",
	"Four",
	"Five",
	"Six",
	"Seven",
	"Eight",
	"Nine",
	"Ten",
	"Eleven",
	"Twelve",
	"Thirteen",
	"Fourteen",
	"Fifteen",
	"Sixteen",
	"Seventeen",
	"Eighteen",
	"Nineteen",
];

const TENS = [
	"",
	"",
	"Twenty",
	"Thirty",
	"Forty",
	"Fifty",
	"Sixty",
	"Seventy",
	"Eighty",
	"Ninety",
];

const CURRENCY_UNITS: Record<string, { major: string; minor: string }> = {
	INR: { major: "Rupees", minor: "Paise" },
	USD: { major: "Dollars", minor: "Cents" },
	EUR: { major: "Euros", minor: "Cents" },
	GBP: { major: "Pounds", minor: "Pence" },
	AED: { major: "Dirhams", minor: "Fils" },
	SGD: { major: "Singapore Dollars", minor: "Cents" },
	AUD: { major: "Australian Dollars", minor: "Cents" },
	CAD: { major: "Canadian Dollars", minor: "Cents" },
};

function convertBelowThousand(n: number): string {
	if (n === 0) return "";
	if (n < 20) return ONES[n] ?? "";
	if (n < 100) {
		const t = Math.floor(n / 10);
		const o = n % 10;
		return `${TENS[t] ?? ""}${o > 0 ? ` ${ONES[o]}` : ""}`.trim();
	}
	const h = Math.floor(n / 100);
	const rem = n % 100;
	return `${ONES[h]} Hundred${rem > 0 ? ` ${convertBelowThousand(rem)}` : ""}`.trim();
}

function convertIndianInteger(n: number): string {
	if (n === 0) return "Zero";
	const parts: string[] = [];

	const crore = Math.floor(n / 10_000_000);
	n %= 10_000_000;
	if (crore > 0) parts.push(`${convertIndianInteger(crore)} Crore`);

	const lakh = Math.floor(n / 100_000);
	n %= 100_000;
	if (lakh > 0) parts.push(`${convertBelowThousand(lakh)} Lakh`);

	const thousand = Math.floor(n / 1000);
	n %= 1000;
	if (thousand > 0) parts.push(`${convertBelowThousand(thousand)} Thousand`);

	if (n > 0) parts.push(convertBelowThousand(n));

	return parts.join(" ").trim();
}

function convertInternationalInteger(n: number): string {
	if (n === 0) return "Zero";
	const scales = ["", "Thousand", "Million", "Billion", "Trillion"];
	const parts: string[] = [];
	let scaleIdx = 0;

	while (n > 0) {
		const chunk = n % 1000;
		if (chunk > 0) {
			const words = convertBelowThousand(chunk);
			const scale = scales[scaleIdx];
			parts.unshift(scale ? `${words} ${scale}` : words);
		}
		n = Math.floor(n / 1000);
		scaleIdx++;
	}

	return parts.join(" ").trim();
}

/**
 * Converts a monetary amount (in whole units, e.g. 1500.50) into capitalized
 * human-readable words using Indian (Lakhs/Crores) for INR or International
 * numbering for other currencies.
 */
export function amountToWords(amount: number, currency = "INR"): string {
	if (!Number.isFinite(amount) || amount < 0) {
		return "Zero Only";
	}
	const curr = currency.toUpperCase();
	const unit = CURRENCY_UNITS[curr] ?? { major: curr, minor: "Cents" };

	const rounded = Math.round(amount * 100);
	const whole = Math.floor(rounded / 100);
	const fraction = rounded % 100;

	const wholeWords =
		curr === "INR"
			? convertIndianInteger(whole)
			: convertInternationalInteger(whole);

	if (fraction > 0) {
		const fracWords = convertBelowThousand(fraction);
		return `${unit.major} ${wholeWords} and ${fracWords} ${unit.minor} Only`;
	}

	return `${unit.major} ${wholeWords} Only`;
}
