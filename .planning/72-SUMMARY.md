# Phase 72 Summary: Accounting, GSTR-1 & Data Portability Exports

**Status**: Completed (2026-12-24)  
**Milestone**: 25 — Accounting, Compliance & Data Portability  

## Deliverables

1. **HSN/SAC Code Support & Feature Flag**
   - Added optional `hsnSacCode` (`varchar(20)`) to `products` in `src/server/db/schema.ts` and generated/applied `drizzle/0019_exotic_true_believers.sql` to Neon `Dev`.
   - Added `hsnSacCode?: string` to `LineItem` (`src/components/clients/line-items-table.tsx`).
   - Registered `accounting_reports` in `src/config/features.ts`, `src/server/api/services/entitlements.ts`, and `src/config/routes.ts` (`DASHBOARD_NAV_CONFIG` linking `/billing/reports`).

2. **GSTR-1 Compliance & Sales Register Export Engine (`src/server/finance/gstr1-export.ts`)**
   - Implemented `classifyGstr1Invoices` and `generateGstr1Report` covering B2B (Table 4), B2C Large > ₹1,00,000 inter-state (Table 5), B2C Small consolidated (Table 7), Exports with LUT (Table 6A), Credit Notes (Table 9B), HSN Summary (Table 12), and Tax Liability Summary (CGST, SGST, IGST, VAT, Sales Tax).
   - Implemented `toGstr1Json` (GST Offline Tool JSON), `toGstr1Csv`, and `toSalesRegisterCsv` (Tally/accounting sales register).

3. **Accounting Reports & Tenant Data Portability**
   - Added `reportingRouter.getAccountingReports` (gated by `entitlementProcedure("accounting_reports")`) and `settingsRouter.exportTenantData` (Owner-only JSON/CSV archive of Companies, Contacts, Deals, Products, and Invoices).
   - Built `/billing/reports` (`src/app/billing/reports/page.tsx`) with date/quarter/month selectors, GSTR-1 section preview + CSV/JSON downloads, Tax Liability Summary, and Tally Sales Register CSV download.
   - Added Owner-only Data Portability Export card to `src/components/settings/organization-profile-form.tsx`.

## Verification
- `src/server/finance/__tests__/gstr1-export.test.ts` (2 tests) — `pnpm vitest run`: **46/46 test files, 220/220 tests passed**.
- `pnpm tsc --noEmit`: **0 errors**.
- `pnpm biome check --write --diagnostic-level=error` on all 11 Phase 72 files: **0 errors**.
- `pnpm build`: exited `0`.
