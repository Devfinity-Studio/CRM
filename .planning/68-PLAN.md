# Phase 68: Tenant Online Invoice Payments (Milestone 24)

**Goal**: Enable tenants to connect their own Razorpay or Stripe credentials (AES-256-GCM encrypted at rest), accept online payments directly from `/public/invoice/[id]`, and reconcile payments idempotently via tenant-scoped webhooks.

## Tasks

1. **Encryption & `tenant_payment_gateways` Schema**
   - Add `ENCRYPTION_KEY` (32-byte hex, optional in dev/test, required in production) to `src/env.js`, `.env`, and `.env.example`.
   - Extend `src/server/security/encryption.ts` with `encryptSecret`, `decryptSecret`, and `maskSecret` using AES-256-GCM (`ENCRYPTION_KEY` 32-byte hex, with dev/test fallback only when `NODE_ENV !== "production"`).
   - Add `tenantPaymentGatewayProviderEnum` (`'RAZORPAY' | 'STRIPE'`) and `tenantPaymentGateways` (`devcrm_tenant_payment_gateway`) table in `src/server/db/schema.ts` with unique index `tenant_payment_gateway_org_provider_idx` on `(organizationId, provider)`.
   - Generate migration with `pnpm drizzle-kit generate` and apply to Neon `Dev`.

2. **Feature Flag & Tenant Payment Settings (`/settings/payments`)**
   - Register `online_invoice_payments` in `src/config/features.ts` and `src/server/api/services/entitlements.ts`.
   - Create `src/server/api/routers/payment-gateways.ts` (`list`, `upsert`, `toggleActive`, `toggleTestMode`, `remove`) gated by `entitlementProcedure("online_invoice_payments")` and tenant owner/admin role checks, returning only masked last-4 secrets (`secretKeyMasked`, `webhookSecretMasked`).
   - Register `paymentGateways` on `src/server/api/root.ts`.
   - Add `"Payment Gateways"` to `src/app/settings/layout.tsx` and build `src/app/settings/payments/page.tsx` with Razorpay & Stripe configuration cards, active/test-mode toggles, and copyable tenant webhook URL (`/api/webhooks/tenant-payments/[provider]/[orgId]`).

3. **Public Invoice "Pay Now" Checkout Flow (`/public/invoice/[id]`)**
   - Update `publicRouter.getPublicInvoice` to return `activeGateways` (`provider`, `publicKey`, `isTestMode` — never secrets) and `organization` (`name`, `logoUrl`, `currency`).
   - Add `publicRouter.createInvoiceCheckout` (`publicProcedure`, IP rate-limited via `checkRateLimit`) validating payable status (`SENT`, `VIEWED`, `PARTIALLY_PAID`, `OVERDUE` with `balanceDue > 0`), validating optional partial amount (`> 0 && <= balanceDue`), and creating a Razorpay Order or Stripe Checkout Session using the tenant's decrypted `encryptedSecretKey`.
   - Update `src/components/public/document-viewer.tsx` to display a prominent **Pay Now** button + provider/amount dialog (supporting Razorpay Checkout modal and Stripe Checkout URL redirect) when an active gateway is configured and `balanceDue > 0`, while preserving offline bank details fallback.

4. **Idempotent Tenant Payment Webhook Reconciliation**
   - Create `src/app/api/webhooks/tenant-payments/[provider]/[orgId]/route.ts`.
   - Read raw request body via `await req.text()`, verify Razorpay (`x-razorpay-signature` HMAC-SHA256) or Stripe (`stripe-signature` `t=...,v1=...` HMAC-SHA256 with replay tolerance) against the tenant's decrypted `encryptedWebhookSecret`.
   - Claim event idempotently in `paymentWebhookEvents` (`onConflictDoNothing().returning()`) before processing; release claim on unhandled failure.
   - Inside `db.transaction()`: insert into `payments`, decrement `invoices.balanceDue` & increment `invoices.amountPaid`, transition invoice status to `PARTIALLY_PAID` or `PAID` (with `paidAt`), emit `invoice.paid` on `event-bus.ts`, and enqueue a payment receipt email via `enqueueOutboxJob` (`EMAIL`).

5. **Verification & Tests**
   - Add `src/server/api/__tests__/phase68-tenant-payments.test.ts` covering AES-256-GCM secret roundtrip, masked secret responses, `createInvoiceCheckout` rejection on `DRAFT`/`PAID` invoices, and idempotent webhook reconciliation (partial + full payment).
   - Run `pnpm tsc --noEmit`, `pnpm biome check --write --diagnostic-level=error` on touched files, `pnpm vitest run`, and `pnpm build`.
   - Write `.planning/68-SUMMARY.md`.
