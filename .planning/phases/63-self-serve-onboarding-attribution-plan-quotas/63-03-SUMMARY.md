# Plan 63-03 Summary: Dual Gateway Webhook Reconciliation (Dodo & Razorpay) and SuperAdmin Attribution Widget

## Execution Overview
- **Completed On**: 2026-11-25
- **Scope**: Integrated Razorpay domestic INR payment webhook handler with raw-body HMAC-SHA256 verification, atomic event deduplication via `paymentWebhookEvents` composite unique index `(gateway, eventId)`, harmonized Dodo Payments webhooks with cache invalidation (`revalidateTag` / `revalidatePath`), and built `superadmin.getAttributionMetrics` procedure and visual conversion funnel card in `/superadmin`.
- **Verification**: 7/7 unit tests passing across `payment-reconciliation.test.ts` and `superadmin-attribution.test.ts`, 40/40 test files passing (183/183 tests green) in the full project suite, and clean Next.js 15 production build.

## Key Deliverables
1. **Environment Variables Configuration**:
   - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` added to `.env`, `.env.example`, and validated in `src/env.js`.
2. **Payment Webhook Audit & Idempotency Table (`src/server/db/schema.ts`)**:
   - `paymentWebhookEvents`: Composite unique index on `(gateway, eventId)` guaranteeing atomic deduplication and idempotent `200 OK` responses on gateway retries.
3. **Razorpay Client & Raw-Body Webhook Handler (`src/server/payments/razorpay-client.ts`, `src/app/api/webhooks/razorpay/route.ts`)**:
   - `validateRazorpayWebhookSignature`: Verifies HMAC-SHA256 against exact raw request text with `timingSafeEqual`.
   - `/api/webhooks/razorpay`: Atomic transaction updating `subscriptions` and `organizations.planId`, with immediate Next.js cache and ConfigCat user context invalidation (`revalidateTag`, `revalidatePath`).
4. **Dodo Payments Harmonization (`src/app/api/webhooks/dodo/route.ts`)**:
   - Records incoming events in `paymentWebhookEvents` and triggers cache tag invalidation on tier upgrades.
5. **SuperAdmin Attribution & Growth Dashboard (`src/server/api/routers/superadmin.ts`, `src/app/superadmin/page.tsx`)**:
   - `superadmin.getAttributionMetrics`: Aggregates signups by feature, vertical, and top solution paths, calculating Free-to-Paid conversion percentages.
   - Visual dashboard widget displaying conversion rates, paid subscriber counts, and top converting solution landing pages.
6. **Testing**:
   - Verified raw-body HMAC validation, tampered payload rejection, duplicate event handling, cache revalidation, and SuperAdmin metrics aggregation.
