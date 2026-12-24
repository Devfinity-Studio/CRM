# Phase 72: Accounting, GSTR-1 & Data Portability Exports (Milestone 25)

**Goal**: Provide Indian GST GSTR-1 compliance exports (JSON & CSV), tax liability summaries, Tally/accounting sales register CSV, HSN/SAC line-item grouping, and owner-only full tenant data portability archives.

## Tasks

1. **HSN/SAC Code Support & Feature Flag**
   - Add optional `hsnSacCode` (`varchar(20)`) to `products` in `src/server/db/schema.ts` and generate/apply Drizzle migration.
   - Add optional `hsnSacCode` to `LineItem` (`src/components/clients/line-items-table.tsx`) and `billingRouter.createProduct`.
   - Register `accounting_reports` feature flag in `src/config/features.ts`, `src/server/api/services/entitlements.ts`, and `src/config/routes.ts` (`DASHBOARD_NAV_CONFIG`).

2. **GSTR-1 Compliance & Sales Register Engine (`src/server/finance/gstr1-export.ts`)**
   - Classify finalized invoices and credit notes for `(organizationId, startDate, endDate)` into:
     - **B2B (Table 4):** GST-registered buyers (`gstin` present) with GSTIN, invoice number/date, place of supply, reverse charge flag, taxable value, CGST/SGST/IGST split, and total value.
     - **B2C Large (Table 5):** Inter-state unregistered invoices with total value > ₹1,00,000.
     - **B2C Small (Table 7):** Consolidated rate-wise summary of remaining unregistered sales.
     - **Exports (Table 6A):** Zero-rated export invoices (foreign currency or export country, with/without LUT flag and foreign currency value).
     - **Credit Notes (Table 9B):** `CREDIT_NOTE_ISSUED` invoices linked to original invoice number/date.
     - **HSN Summary (Table 12):** Aggregated quantity, taxable value, and tax split grouped by `hsnSacCode`.
   - Generate both **GST Offline Tool JSON** and **CSV** formats, plus **Tally / Accounting Sales Register CSV** (`Date`, `Voucher No`, `Party Name`, `GSTIN`, `Taxable Value`, `CGST`, `SGST`, `IGST`, `Total`, `Status`) and **Tax Liability Summary** (CGST, SGST, IGST, VAT, Sales Tax).

3. **Accounting Reports & Tenant Data Portability**
   - Add `reportingRouter.getAccountingReports` (gated by `entitlementProcedure("accounting_reports")`) and `settingsRouter.exportTenantData` (owner-only archive of Companies, Contacts, Deals, Products, and Invoices).
   - Build `/billing/reports` (`src/app/billing/reports/page.tsx`) wrapped in `DashboardLayout` and linked in sidebar navigation with date/quarter/month selectors, GSTR-1 section preview + CSV/JSON downloads, Tax Liability Summary, and Tally Sales Register CSV download.
   - Add Owner-only 1-click JSON/CSV Tenant Data Export card in `/settings/organization` (`src/components/settings/organization-profile-form.tsx`).

4. **Verification**
   - Add `src/server/finance/__tests__/gstr1-export.test.ts` testing B2B, B2C Large (> ₹1L inter-state), B2C Small, Export LUT, Credit Notes, HSN grouping, Sales Register CSV, and GST Offline JSON.
   - Run `pnpm tsc --noEmit`, `pnpm biome check --write --diagnostic-level=error` on touched files, `pnpm vitest run`, and `pnpm build`.
   - Write `.planning/72-SUMMARY.md`.
