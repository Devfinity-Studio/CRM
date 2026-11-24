# Phase 63 Validation Strategy: Self-Serve Tenant Onboarding, Attribution & Dynamic Quota Gating

## Overview
This document defines the automated verification matrix, regression testing suite, and typecheck/build gates required to sign off Phase 63.

---

## 1. Automated Vitest Test Matrix

| Test Suite File | Coverage Target | Verification Criteria & Hardening Assertions |
| :--- | :--- | :--- |
| `src/server/api/__tests__/onboarding-attribution.test.ts` | Onboarding, Attribution & Starter Seeding | 1. Verifies `tenantAttributions` record creation with query params (`source`, `feature`, `vertical`, `utm_*`).<br>2. **Cookie Survival Assertion**: Verifies fallback to `devfinity_attr` cookie when input params are empty (simulating OAuth/OTP return) and asserts cookie invalidation upon write.<br>3. Verifies atomic initialization of `subscriptions` table with Free plan tier.<br>4. Verifies seeding of vertical-tailored sample company, contact, and starter invoice/quote.<br>5. Verifies deep-link URL calculation (`/dashboard/[feature]` vs `/dashboard`). |
| `src/lib/features/__tests__/quota-engine.test.ts` | Quota & Entitlement Engine | 1. Evaluates limits for `maxEmployees`, `monthlyInvoices`, `monthlyQuotes`, `maxContacts`.<br>2. Verifies SuperAdmin `quotaOverrides` supersede plan tier defaults.<br>3. **Concurrency-Safe Lock Assertion**: Executes parallel simultaneous invocations of `assertTenantQuota` at boundary threshold, verifying `pg_advisory_xact_lock` prevents race-condition overages.<br>4. Verifies `assertTenantQuota` correctly rejects actions when ceiling reached (`allowed: false`).<br>5. Confirms unlimited tier handles `-1` values correctly without throwing. |
| `src/server/api/__tests__/payment-reconciliation.test.ts` | Dual Webhook Reconciliation & Idempotency | 1. **Raw-Body Verification Assertion**: Tests Razorpay HMAC-SHA256 signature against exact raw request body buffer, confirming rejection of tampered bodies and tolerance to re-serialization variations.<br>2. Ingests Dodo Payments `subscription.created` and `subscription.renewed` events.<br>3. Ingests Razorpay `subscription.charged` and `payment.authorized` events.<br>4. **Atomic Deduplication Assertion**: Delivers identical `(gateway, eventId)` webhook concurrently, asserting single DB write and duplicate returns 200 OK without re-applying upgrades.<br>5. **Cache Invalidation Assertion**: Verifies `revalidateTag` / `revalidatePath` triggered on successful tier upgrade. |
| `src/server/api/__tests__/superadmin-attribution.test.ts` | SuperAdmin Attribution & Growth Procedure | 1. Verifies `superadmin.getAttributionMetrics` calculates tenant signups grouped by `feature` and `vertical`.<br>2. Verifies conversion rate calculations (Free to Paid).<br>3. Enforces superadmin authorization guard (rejects regular tenant users). |

---

## 2. Type Safety & Strict Verification Commands

1. **Unit Test Suite**:
   ```bash
   pnpm vitest run src/server/api/__tests__/onboarding-attribution.test.ts src/lib/features/__tests__/quota-engine.test.ts src/server/api/__tests__/payment-reconciliation.test.ts src/server/api/__tests__/superadmin-attribution.test.ts
   ```
2. **Full Regression Test Suite**:
   ```bash
   pnpm test
   ```
   (Must maintain 100% pass rate across all 37+ test files).
3. **TypeScript Typecheck**:
   ```bash
   pnpm tsc --noEmit
   ```
   (Zero errors in all newly created and modified files).
4. **Next.js Production Build**:
   ```bash
   pnpm build
   ```
   (All app routes, API routes, and SSG/ISR pages must build cleanly with exit code 0).

---

## 3. Standing Environment Variables Check
Confirm that all new environment variables are documented and populated:
- `RAZORPAY_KEY_ID` (added to `.env`, `.env.example`, `src/env.js`)
- `RAZORPAY_KEY_SECRET` (added to `.env`, `.env.example`, `src/env.js`)
- `RAZORPAY_WEBHOOK_SECRET` (added to `.env`, `.env.example`, `src/env.js`)
- Existing Dodo & ConfigCat keys intact.
