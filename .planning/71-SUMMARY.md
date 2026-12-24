# Phase 71 Summary: Multi-Currency & Zero-Cost FX Engine

**Status**: Completed (2026-12-23)  
**Milestone**: 24 — Monetization, Portal & Customer Experience  

## Deliverables

1. **Schema Updates (`drizzle/0018_lame_ben_urich.sql`)**
   - Added `baseCurrency` (default `"INR"`) to `organizations`.
   - Added `defaultCurrency` (nullable) to `companies`.
   - Added `currency`, `exchangeRate` (`numeric(18, 6)`), and `baseCurrencyTotal` (`numeric(14, 2)`) to `quotes`, `invoices`, and `payments`.
   - Added `exchange_rates` (`devcrm_exchange_rate`) table with unique index `exchange_rate_base_quote_idx` on `(baseCurrency, quoteCurrency)` and applied migration to Neon `Dev`.

2. **Zero-Cost FX Engine (`src/server/finance/fx-engine.ts`) & Billing Locking**
   - Implemented `getExchangeRate` and `getExchangeRatesForBase` using Frankfurter v2 API (`https://api.frankfurter.dev/v2/rate/{from}/{to}` and `/v2/rates?base={base}`) with 6h Upstash Redis caching (plus dev/test memory fallback) and PostgreSQL `exchange_rates` fallback when unreachable.
   - Added `billingRouter.getExchangeRate`, and updated `createQuote`, `convertToInvoice`, `recordPayment`, and `getLedger` in `src/server/api/routers/billing.ts` to lock `exchangeRate` & `baseCurrencyTotal` at creation and compute ledger balances in `baseCurrency`.

3. **UI & Base-Currency Reporting Integration**
   - Updated `/settings/organization` (`OrganizationProfileForm` + `settingsRouter.updateOrganization`) and `/clients/new` (`crmRouter.createCompany`) for base and client currencies.
   - Created `CurrencyFxControl` (`src/components/billing/shared/currency-fx-control.tsx`) and wired it into Quote (`/billing/quotes/new`) and Invoice (`/billing/invoices/new`) builders with dynamic `Intl.NumberFormat` currency symbols and manual FX override.
   - Updated `DocumentViewer` (`src/components/public/document-viewer.tsx`) to format all amounts via `Intl.NumberFormat` and display base currency equivalents on export invoices.
   - Updated `reportingRouter.getDashboardMetrics`, `dashboardRouter.getMetrics`, and `LedgerView` to aggregate and format multi-currency revenue/balances in `baseCurrency`.

## Verification
- `src/server/finance/__tests__/fx-engine.test.ts` (4 tests) — `pnpm vitest run`: **45/45 test files, 218/218 tests passed**.
- `pnpm tsc --noEmit`: **0 errors**.
- `pnpm biome check --write --diagnostic-level=error` on all 16 Phase 71 files: **0 errors**.
- `pnpm build`: exited `0`.
