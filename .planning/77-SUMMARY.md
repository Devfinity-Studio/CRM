# Phase 77 Summary: 3-Way Gateway Sync (SuperAdmin ↔ Dodo Payments ↔ Razorpay)

## Implemented Changes
1. **Razorpay & Bidirectional Plan Sync (`src/server/payments/razorpay-plan-sync.ts`)**
   - Added `planName` tracking to `billing.razorpay_plan_map` so plan name edits in SuperAdmin or Dodo automatically mint updated Razorpay plans.
   - Removed deactivated (`isActive: false`) plans from `billing.razorpay_plan_map` during sync.
   - Propagated price/name updates from unmapped Razorpay plans into `subscriptionPlans` and cross-pushed them to Dodo Payments via `syncAllGatewaysBidirectional`.
2. **Webhook Lifecycle & Cache Invalidation Parity (`src/app/api/webhooks/razorpay/route.ts`)**
   - Added handling for `subscription.cancelled`, `subscription.halted`, and `subscription.completed` events to transition `subscriptions.status` (`CANCELED` / `PAST_DUE`).
   - Added `revalidateTag(\`tenant-entitlements-${organizationId}\`)`, `revalidatePath("/settings/billing")`, and `revalidatePath("/upgrade")` alongside dashboard revalidation.
3. **SuperAdmin Sync Visibility (`src/server/api/routers/superadmin.ts`, `src/app/superadmin/plans/page.tsx`)**
   - Exposed `dodoSynced` and `razorpaySynced` flags per plan in `superadmin.getPlans`.
   - Updated `/superadmin/plans` with per-plan `Dodo Synced`/`Dodo Pending` and `Razorpay Synced`/`Razorpay Pending` badges and unified **Sync Gateways (Dodo ↔ Razorpay)** button.
4. **Tests (`src/server/payments/__tests__/three-way-sync.test.ts`)**
   - Added unit tests covering plan name change propagation, deactivated plan removal, and Razorpay `subscription.cancelled` webhook + cache invalidation.

## Verification
- `pnpm biome check --write --diagnostic-level=error ...`: Passed
- `pnpm tsc --noEmit`: Passed (0 errors)
- `pnpm vitest run`: Passed (51 test files, 237 tests)
