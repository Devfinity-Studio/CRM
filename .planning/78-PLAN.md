# Phase 78 Plan: Commercial & Accounting Suite Expansion

## Objective
Add Proforma Invoices, Delivery Challans, Accounts Ledger, Party Ledger, Receipts/Payments Register, Product Catalogues (with public share view) & Ads navigation, and Payment/Follow-up Reminders.

## Tasks
1. **Drizzle Schema & Migrations (`src/server/db/schema.ts`)**
   - Add `proformaInvoices`, `deliveryChallans`, `productCatalogues`, and `reminders` tables with `organizationId` foreign keys and indexes.
   - Generate and apply Drizzle migrations to both Dev and Production Neon databases.
2. **tRPC Commercial Router (`src/server/api/routers/commercial.ts`, `src/server/api/root.ts`)**
   - Implement tenant-scoped CRUD + conversion flows (`convertProformaToInvoice`, `convertChallanToInvoice`), `getAccountsLedger`, `getPartyLedger`, `listReceipts` / `recordReceipt`, `listCatalogues` / `createCatalogue`, and `listReminders` / `createReminder` / `sendReminderNow`.
   - Expose public catalogue fetch in `publicRouter`.
3. **UI Pages & Navigation**
   - Add `/billing/proforma`, `/billing/challans`, `/billing/payments`, `/billing/ledger`, `/inventory/catalogues`, `/public/catalogue/[id]`, and `/reminders`.
   - Surface all routes (plus `/marketing/ads`) in `DashboardLayout` and `src/config/routes.ts`.
4. **Verification**
   - Add Vitest coverage in `src/server/api/__tests__/commercial-suite.test.ts`.
   - Run `pnpm biome check`, `pnpm tsc --noEmit`, `pnpm vitest run`, and push to `dev` & `prod`.
