# Phase 77 Plan: 3-Way Gateway Sync (SuperAdmin ↔ Dodo Payments ↔ Razorpay)

## Objective
Ensure seamless, verified 3-way synchronization between **SuperAdmin**, **Dodo Payments**, and **Razorpay** for plans, pricing, names, deactivation, and subscription lifecycle webhooks.

## Tasks
1. **Harden Razorpay & Dodo Bidirectional Plan Sync (`src/server/payments/razorpay-plan-sync.ts`, `src/server/payments/gateway-sync.ts`)**
   - Track `planName` alongside `monthlyAmountSubunits` / `yearlyAmountSubunits` in `billing.razorpay_plan_map` so name or price edits from either SuperAdmin or Dodo automatically mint updated Razorpay plan mappings.
   - Remove deactivated (`isActive: false`) plans from `billing.razorpay_plan_map` on sync.
   - Propagate updates from newly created/unmapped Razorpay plans into `subscriptionPlans` and cross-push to Dodo Payments.
2. **Webhook Lifecycle & Cache Invalidation Parity (`src/app/api/webhooks/razorpay/route.ts`)**
   - Handle `subscription.cancelled`, `subscription.halted`, and `subscription.completed` events in `/api/webhooks/razorpay` to keep `subscriptions.status` in sync with PostgreSQL.
   - Invalidate `tenant-entitlements-${organizationId}`, `/settings/billing`, `/dashboard`, and `/upgrade` on Razorpay webhook updates.
3. **SuperAdmin 3-Way Sync Status Visibility (`src/server/api/routers/superadmin.ts`, `src/app/superadmin/plans/page.tsx`)**
   - Expose per-plan `dodoSynced` and `razorpaySynced` status flags in `superadmin.getPlans` and render live status badges + **Sync All Gateways (Dodo ↔ Razorpay)** trigger in `/superadmin/plans`.
4. **Verification (`src/server/api/__tests__/region-gateway-sync.test.ts`)**
   - Expand Vitest coverage for 3-way sync (SuperAdmin → Dodo + Razorpay, Dodo → Software → Razorpay, Razorpay → Software → Dodo, and Razorpay cancellation webhook).
   - Run `pnpm biome check`, `pnpm tsc --noEmit`, `pnpm vitest run`, and verify live API connectivity against configured Dodo & Razorpay credentials.
