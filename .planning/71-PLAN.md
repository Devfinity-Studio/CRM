# Phase 71: Multi-Currency & Zero-Cost FX Engine (Milestone 24)

**Goal**: Enable multi-currency quoting, invoicing, and payments with locked historical exchange rates powered by the zero-cost Frankfurter v2 API, cached in Upstash Redis and PostgreSQL, with consistent base-currency reporting.

## Tasks

1. **Schema Updates (`drizzle-kit generate` + Neon `Dev` Migration)**
   - Add `baseCurrency` (`varchar(3)`, default `"INR"`) to `organizations`.
   - Add `defaultCurrency` (`varchar(3)`, nullable) to `companies`.
   - Add `currency` (`varchar(3)`, default `"INR"`), `exchangeRate` (`numeric(18, 6)`, default `"1.000000"`), and `baseCurrencyTotal` (`numeric(14, 2)`) to `quotes`, `invoices`, and `payments`.
   - Add `exchangeRates` (`devcrm_exchange_rate`) table (`id`, `baseCurrency`, `quoteCurrency`, `rate`, `provider`, `fetchedAt`, unique index on `(baseCurrency, quoteCurrency)`).

2. **Zero-Cost FX Service (`src/server/finance/fx-engine.ts`) & Billing Integration**
   - Fetch reference exchange rates from Frankfurter v2 API (`https://api.frankfurter.dev/v2/rate/{base}/{quote}` and `/v2/rates?base={base}`) with no API key required.
   - Cache rates in Upstash Redis (6h TTL) and persist to `exchange_rates` in PostgreSQL as a resilient fallback if the external API is unreachable.
   - Provide `computeBaseCurrencyTotal(amountCents, exchangeRate)` locking `baseCurrencyTotal` (`(amountCents / 100) * exchangeRate`, formatted to 2 decimals) and `exchangeRate` at quote/invoice/payment creation.
   - Expose `billingRouter.getExchangeRate` and support `currency` + optional manual `exchangeRate` override on `createQuote`, `convertToInvoice`, `createInvoice`, and `recordPayment`.

3. **UI & Reporting Integration**
   - Add `baseCurrency` selector in `/settings/organization` (`OrganizationProfileForm`) and optional `defaultCurrency` selector in `/clients/new`.
   - Add currency selector + live/editable FX rate box in Quote (`/billing/quotes/new`) and Invoice (`/billing/invoices/new`) builders; format amounts via `Intl.NumberFormat` instead of hardcoded `$` or `₹`.
   - Display invoice currency alongside base currency equivalent on export invoices in `DocumentViewer`.
   - Update `dashboardRouter.getMetrics`, `reportingRouter.getDashboardMetrics`, `billingRouter.getLedger`, and `LedgerView` to aggregate revenue and balances consistently in the organization's `baseCurrency` using `baseCurrencyTotal`.

4. **Verification & Tests**
   - Add `src/server/finance/__tests__/fx-engine.test.ts` covering Frankfurter fetch + DB fallback, locked FX math (`total * exchangeRate = baseCurrencyTotal`), and multi-currency revenue aggregation into base currency.
   - Run `pnpm tsc --noEmit`, `pnpm biome check --write --diagnostic-level=error` on touched files, `pnpm vitest run`, and `pnpm build`.
   - Write `.planning/71-SUMMARY.md`.
