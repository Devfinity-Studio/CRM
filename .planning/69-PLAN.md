# Phase 69: Client Self-Serve Portal & Recurring Billing Experience (Milestone 24)

**Goal**: Enable end-clients of each tenant to access a self-serve billing portal (`/c/[orgId]/portal`), manage recurring subscriptions (Pause/Resume/Cancel), view/pay invoices, and download/print official payment receipts (`/public/receipt/[id]`).

## Tasks

1. **Client Self-Serve Portal APIs (`src/server/api/routers/public.ts`)**
   - Add `getClientPortalOverview` (`publicProcedure`, rate-limited) scoped strictly to `organizationId` + verified client email (`companies.email` or `contacts.email`), returning `company`, `organization`, `subscriptions`, `invoices`, and `payments`.
   - Add `updateClientSubscriptionStatus` (`publicProcedure`, rate-limited) allowing verified client email owners to `PAUSE`, `RESUME`, or `CANCEL` their `clientSubscriptions`, emitting `subscription.active` / `subscription.cancelled` domain events.
   - Add `getPublicPaymentReceipt` (`publicProcedure`) returning payment, invoice, company, and organization details for printable/downloadable receipts.

2. **Client Portal UI & Downloadable Receipts**
   - Create `src/app/c/[orgId]/portal/page.tsx` with email lookup, Recurring Subscriptions management cards (Pause/Resume/Cancel), Invoices list with Pay Now links, and Payment History with 1-click Receipt links.
   - Add a `"Client Billing Portal"` link on `src/app/c/[orgId]/page.tsx`.
   - Create `src/app/public/receipt/[id]/page.tsx` with print-to-PDF support (`useReactToPrint`) and structured receipt details.
   - Add a `"Receipt"` link next to each payment in `src/components/public/document-viewer.tsx`.

3. **Verification & Milestone 24 Closeout**
   - Add `src/server/api/__tests__/phase69-client-portal.test.ts` testing tenant-isolated portal lookup, subscription pause/resume/cancel transitions, and receipt retrieval.
   - Run `pnpm tsc --noEmit`, `pnpm biome check --write --diagnostic-level=error`, `pnpm vitest run`, and `pnpm build`.
   - Write `.planning/69-SUMMARY.md` and mark Phase 69 `[x]` in `.planning/ROADMAP.md`, `.planning/REQUIREMENTS.md`, and `.planning/STATE.md`.
