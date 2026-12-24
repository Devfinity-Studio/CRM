# Phase 68 Summary: Tenant Online Invoice Payments

**Status**: Completed (2026-12-23)  
**Milestone**: 24 — Monetization, Portal & Customer Experience  

## Deliverables

1. **Encrypted Tenant Payment Gateway Credentials**
   - Added `ENCRYPTION_KEY` (32-byte / 64-char hex, required in production, optional in dev/test) to `src/env.js`, `.env`, and `.env.example`.
   - Extended `src/server/security/encryption.ts` with `encryptSecret`, `decryptSecret`, and `maskSecret` using AES-256-GCM (`enc:v1:<iv>:<tag>:<ciphertext>`) with a dev/test fallback only when `NODE_ENV !== "production"`.
   - Added `tenantPaymentGatewayProviderEnum` (`RAZORPAY | STRIPE`) and `tenantPaymentGateways` (`devcrm_tenant_payment_gateway`) in `src/server/db/schema.ts` with unique index `tenant_payment_gateway_org_provider_idx` on `(organizationId, provider)`.
   - Generated and applied `drizzle/0017_medical_rafael_vega.sql` to Neon `Dev`.

2. **Tenant Payment Settings (`/settings/payments`)**
   - Registered `online_invoice_payments` in `src/config/features.ts` and `src/server/api/services/entitlements.ts`.
   - Created `src/server/api/routers/payment-gateways.ts` (`list`, `upsert`, `toggleActive`, `toggleTestMode`, `remove`) gated by `entitlementProcedure("online_invoice_payments")` and tenant owner/admin role checks, returning only masked last-4 secrets.
   - Registered `paymentGateways` on `src/server/api/root.ts`, added `"Payment Gateways"` to `src/app/settings/layout.tsx`, and built `src/app/settings/payments/page.tsx` with Razorpay/Stripe credential forms, active/test-mode switches, and copyable webhook URLs (`/api/webhooks/tenant-payments/[provider]/[orgId]`).

3. **Public Invoice "Pay Now" Checkout Flow (`/public/invoice/[id]`)**
   - Updated `publicRouter.getPublicInvoice` to return `activeGateways` (`provider`, `publicKey`, `isTestMode`) and organization currency/branding without exposing secrets.
   - Added `publicRouter.createInvoiceCheckout` (IP rate-limited) validating payable statuses (`SENT`, `VIEWED`, `PARTIALLY_PAID`, `OVERDUE` with `balanceDue > 0`) and creating Razorpay Orders or Stripe Checkout Sessions via `src/server/payments/tenant-gateway.ts`.
   - Updated `src/components/public/document-viewer.tsx` with a prominent **Pay Now** button and checkout modal (supporting full/partial amounts, Razorpay Checkout modal, Stripe redirect, and offline payment fallback).

4. **Idempotent Tenant Payment Webhook Reconciliation**
   - Created `src/app/api/webhooks/tenant-payments/[provider]/[orgId]/route.ts` reading raw request text, verifying Razorpay (`x-razorpay-signature`) and Stripe (`stripe-signature`) HMAC-SHA256 signatures against the tenant's decrypted `encryptedWebhookSecret`, claiming events idempotently in `paymentWebhookEvents`, recording payments + updating `balanceDue`/`status` (`PARTIALLY_PAID` / `PAID`) inside `db.transaction()`, emitting `invoice.paid`, and enqueueing receipt emails via `outbox_jobs`.

## Verification
- **Tests**: `src/server/api/__tests__/phase68-tenant-payments.test.ts` (9 tests) — `pnpm vitest run`: **44/44 test files, 214/214 tests passed**.
- **Typecheck**: `pnpm tsc --noEmit`: **0 errors**.
- **Lint/Format**: `pnpm biome check --write --diagnostic-level=error` on all Phase 68 files: **0 errors**.
- **Build**: `pnpm build`: exited `0` (all routes compiled cleanly).
