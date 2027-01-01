export type DocumentFormatType = "QUOTE" | "INVOICE";
export type DocumentBuilderMode =
	| "TEMPLATE"
	| "DRAG_DROP"
	| "HEADER_FOOTER"
	| "HTML"
	| "MAPPED_PAGE";

export type FormatBlockKind =
	| "header"
	| "doc_meta"
	| "party_details"
	| "line_items"
	| "totals"
	| "amount_in_words"
	| "notes_terms"
	| "signature"
	| "footer"
	| "custom_text"
	| "custom_badge"
	| "divider"
	| "spacer"
	| "custom_image";

export interface FormatBlock {
	id: string;
	kind?: FormatBlockKind;
	label: string;
	enabled: boolean;
	customText?: string;
	subText?: string;
	fontSize?: number;
	fontWeight?: "normal" | "medium" | "semibold" | "bold";
	textAlign?: "left" | "center" | "right";
	textColor?: string;
	bgColor?: string;
	borderColor?: string;
	borderWidth?: number;
	borderRadius?: number;
	padding?: number;
	widthPercent?: number;
	freeform?: boolean;
	xPercent?: number;
	yPercent?: number;
	imageUrl?: string;
	heightPx?: number;
}

export interface FormatFieldMapping {
	id: string;
	fieldKey: string;
	label: string;
	xPercent: number;
	yPercent: number;
	fontSize: number;
}

export interface FormatStyleConfig {
	accentColor: string;
	fontFamily: string;
	showBorder: boolean;
}

export const DEFAULT_FORMAT_BLOCKS: FormatBlock[] = [
	{ id: "header", label: "Company Header & Logo", enabled: true },
	{ id: "doc_meta", label: "Document Number & Dates", enabled: true },
	{ id: "party_details", label: "Bill To / Client Details", enabled: true },
	{ id: "line_items", label: "Line Items & HSN/SAC Table", enabled: true },
	{ id: "totals", label: "Subtotal, Tax & Grand Total", enabled: true },
	{ id: "amount_in_words", label: "Total Amount in Words", enabled: true },
	{ id: "notes_terms", label: "Notes & Terms", enabled: true },
	{ id: "signature", label: "Authorized Signature", enabled: true },
	{ id: "footer", label: "Footer Banner / Legal Note", enabled: true },
];

export interface TemplateLockConfig {
	locked: boolean;
	minPlanCode?: string;
	allowEditing: boolean;
}

export const FORMAT_TEMPLATE_PRESETS = [
	{
		key: "classic_indigo",
		name: "Classic Indigo",
		category: "Business",
		description: "Clean B2B layout with Indigo accent bar and structured grid.",
		accentColor: "#4F46E5",
		headerBg: "#EEF2FF",
		defaultLocked: false,
		defaultAllowEditing: true,
	},
	{
		key: "modern_minimal",
		name: "Modern Minimal",
		category: "Minimal",
		description: "Airy Swiss-style typography with subtle hairline dividers.",
		accentColor: "#0F172A",
		headerBg: "#F8FAFC",
		defaultLocked: false,
		defaultAllowEditing: true,
	},
	{
		key: "compact_receipt",
		name: "Compact Statement",
		category: "Compact",
		description: "Condensed single-page layout ideal for quick quotes & bills.",
		accentColor: "#059669",
		headerBg: "#ECFDF5",
		defaultLocked: false,
		defaultAllowEditing: true,
	},
	{
		key: "gst_tax_pro",
		name: "GST Tax Pro",
		category: "Compliance",
		description: "Compliance-ready Indian GST layout with HSN/SAC & CGST/SGST.",
		accentColor: "#0A84FF",
		headerBg: "#EFF6FF",
		defaultLocked: true,
		defaultAllowEditing: true,
	},
	{
		key: "executive_dark",
		name: "Executive Header",
		category: "Enterprise",
		description: "Bold dark slate header band with high-contrast summary box.",
		accentColor: "#1E293B",
		headerBg: "#0F172A",
		defaultLocked: true,
		defaultAllowEditing: false,
	},
	{
		key: "royal_gold",
		name: "Royal Gold Boutique",
		category: "Luxury",
		description:
			"Warm amber-gold accents tailored for agencies & consultancies.",
		accentColor: "#B45309",
		headerBg: "#FFFBEB",
		defaultLocked: true,
		defaultAllowEditing: true,
	},
	{
		key: "tech_mono",
		name: "SaaS & Tech Mono",
		category: "Tech",
		description: "Developer-first monospace metadata with crisp cyan borders.",
		accentColor: "#0891B2",
		headerBg: "#ECFEFF",
		defaultLocked: true,
		defaultAllowEditing: true,
	},
	{
		key: "studio_editorial",
		name: "Studio Editorial",
		category: "Creative",
		description: "Violet-accented studio proposal & creative retainer layout.",
		accentColor: "#7C3AED",
		headerBg: "#F5F3FF",
		defaultLocked: true,
		defaultAllowEditing: false,
	},
] as const;

export const FORMAT_VARIABLES = [
	{ key: "documentNumber", label: "Document No.", sample: "INV-2027-001" },
	{ key: "documentTitle", label: "Title", sample: "TAX INVOICE" },
	{ key: "issueDate", label: "Issue Date", sample: "01 Jan 2027" },
	{ key: "dueDate", label: "Due / Valid Date", sample: "15 Jan 2027" },
	{ key: "orgName", label: "Organization Name", sample: "Devfinity Studio" },
	{ key: "orgGstin", label: "Org GSTIN", sample: "27AABCU9603R1ZM" },
	{
		key: "clientName",
		label: "Client Name",
		sample: "Acme Industries Pvt Ltd",
	},
	{
		key: "clientAddress",
		label: "Client Address",
		sample: "Mumbai, MH 400001",
	},
	{ key: "clientGstin", label: "Client GSTIN", sample: "27AAACR5055K1Z5" },
	{
		key: "lineItemsTable",
		label: "Line Items Table",
		sample:
			'<table style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr style="border-bottom:1px solid #e2e8f0;text-align:left;"><th style="padding:6px 0;">Item</th><th>Qty</th><th style="text-align:right;">Amount</th></tr></thead><tbody><tr><td style="padding:6px 0;">Enterprise CRM License</td><td>1</td><td style="text-align:right;">₹25,000</td></tr></tbody></table>',
	},
	{ key: "subtotal", label: "Subtotal", sample: "₹25,000" },
	{ key: "taxAmount", label: "Tax (18%)", sample: "₹4,500" },
	{ key: "totalAmount", label: "Grand Total", sample: "₹29,500" },
	{
		key: "totalInWords",
		label: "Total in Words",
		sample: "Rupees Twenty-Nine Thousand Five Hundred Only",
	},
	{
		key: "notes",
		label: "Notes / Terms",
		sample: "Payment due within 14 days.",
	},
	{
		key: "signature",
		label: "Authorized Signatory",
		sample: "Authorized Signatory",
	},
] as const;

export const DEFAULT_HTML_TEMPLATE = `<div style="font-family: Inter, sans-serif; color: #0f172a; padding: 28px; border: 1px solid #e2e8f0; border-radius: 12px;">
  <div style="display: flex; justify-content: space-between; border-bottom: 2px solid #0A84FF; padding-bottom: 14px; margin-bottom: 18px;">
    <div>
      <h1 style="margin: 0; font-size: 22px; color: #0A84FF;">{{orgName}}</h1>
      <p style="margin: 4px 0 0; font-size: 12px; color: #64748b;">GSTIN: {{orgGstin}}</p>
    </div>
    <div style="text-align: right;">
      <div style="font-size: 18px; font-weight: 700;">{{documentTitle}}</div>
      <div style="font-size: 12px; color: #475569;">#{{documentNumber}} • {{issueDate}}</div>
    </div>
  </div>
  <div style="margin-bottom: 18px; font-size: 13px;">
    <strong>Bill To:</strong> {{clientName}}<br/>
    <span style="color: #64748b;">{{clientAddress}} (GSTIN: {{clientGstin}})</span>
  </div>
  {{lineItemsTable}}
  <div style="margin-top: 18px; text-align: right; font-size: 13px;">
    <div>Subtotal: <strong>{{subtotal}}</strong></div>
    <div>Tax: <strong>{{taxAmount}}</strong></div>
    <div style="font-size: 16px; margin-top: 6px; color: #0A84FF;">Total: <strong>{{totalAmount}}</strong></div>
    <div style="font-size: 11px; color: #64748b; margin-top: 4px;">{{totalInWords}}</div>
  </div>
  <div style="margin-top: 24px; padding-top: 12px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b;">
    {{notes}}
  </div>
</div>`;

function escapeHtml(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}

/**
 * Replaces `{{key}}` placeholders in a custom HTML template.
 * `lineItemsTable` is allowed as structured HTML; all scalar fields are escaped.
 */
export function renderFormatHtml(
	template: string,
	values: Record<string, string>,
): string {
	return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key) => {
		const raw = values[key] ?? "";
		if (key === "lineItemsTable") return raw;
		return escapeHtml(raw);
	});
}
