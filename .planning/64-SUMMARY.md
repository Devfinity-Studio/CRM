# Phase 64 Summary: Security Hardening, Runtime Guardrails & Baseline Typecheck

**Milestone:** Milestone 23 — Hardening, Scale & Admin-Handled Control Plane
**Phase:** 64
**Status:** Completed

## Deliverables Completed

1. **Zero-Error TypeScript Baseline (`pnpm tsc --noEmit`)**:
   - Fixed `src/app/api/cron/process-automations/route.ts` (replaced invalid `q.updatedAt`, replaced raw `sql` column reference with `organizationMembers.organizationId`, added null guard on `orgUsers[0]`).
   - Fixed `src/app/api/webhooks/ads/route.ts` (removed invalid `source` column on `contacts` insert, added null guard on `newContact`).
   - Fixed `src/server/api/routers/public.ts` (imported Drizzle tables directly from `~/server/db/schema`, removed invalid `source`/`subtotal`/`taxAmount`/`organization` references).
   - Fixed `src/server/api/services/platform-billing.ts`, `src/server/api/services/entitlements.ts`, `src/server/api/services/quota-engine.ts`, `src/server/api/routers/billing.ts` (removed duplicate `recordPayment` and `generateStatement` blocks), `src/server/api/routers/reporting.ts`, `src/server/api/routers/settings.ts`, `src/server/api/routers/deals.ts`, `src/server/api/routers/client-subscriptions.ts`, `src/server/api/routers/superadmin.ts`, UI components (`separator.tsx`, `tooltip.tsx`, `use-tour.tsx`, `record-payment-dialog.tsx`, `UpgradeModal.tsx`, `activity-timeline.tsx`, `organization-profile-form.tsx`, `automations/page.tsx`, `billing/quotes/new/page.tsx`, `public/*/page.tsx`, `settings/billing/page.tsx`, `settings/branding/page.tsx`, `superadmin/*/page.tsx`), and `TRPCContextResult` typing (`Session | null`, optional `headers`, `impersonatedOrgId`, `apiKeyScopes`, `maintenanceMode`).

2. **Strict Env Validation & Timing-Safe Secrets**:
   - Added `CRON_SECRET`, `AD_WEBHOOK_SECRET`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RESEND_API_KEY`, and `NEXTAUTH_URL` to `src/env.js`, `.env`, and `.env.example` (fail-closed in production for `CRON_SECRET` and `AD_WEBHOOK_SECRET`, optional for external provider keys).
   - Created `src/lib/security/timing-safe.ts` (`timingSafeCompare` via SHA-256 + `crypto.timingSafeEqual`) and wired it into `/api/cron/process-automations` and `/api/webhooks/ads`.

3. **Atomic Dodo Webhook Idempotency (`src/app/api/webhooks/dodo/route.ts`)**:
   - Removed the in-memory `processedWebhookIds` `Set`.
   - Implemented atomic pre-handler claim via `INSERT INTO devcrm_payment_webhook_event ... ON CONFLICT DO NOTHING RETURNING id` using the composite unique index `(gateway, eventId)`.
   - Returns HTTP `200` `{ received: true, duplicate: true }` before invoking `handlePlatformBillingWebhook` when a duplicate is detected, and deletes the claim on handler failure so retries succeed.

4. **Tenant Suspension & API Key Expiration / Scoping**:
   - Enforced `organizations.isActive === true` in `tenantProcedure` (`src/server/api/trpc.ts`, allowing active SuperAdmin impersonation), `/api/leads`, and `/api/webhooks/ads`, returning `FORBIDDEN` / `403 TENANT_SUSPENDED`.
   - Enforced `apiKeys.expiresAt` (rejecting expired keys with `401` / null session) and `lastUsedAt` tracking in `createTRPCContext` and `/api/leads`.
   - Added `scopes` (`jsonb` `string[]`) and `lastUsedAt` to `devcrm_api_key` in `src/server/db/schema.ts`, generated Drizzle migration `drizzle/0014_eminent_silvermane.sql`, enforced `"leads:write"` scope on `/api/leads`, and updated `apiKeys.create` + `ApiKeysManager` (`/settings/api-keys`) to select and display scopes.

5. **Edge-Compatible Maintenance Mode & Sliding-Window Rate Limiting**:
   - Installed `@upstash/redis` and `@upstash/ratelimit` and created `src/lib/redis.ts` (with in-memory dev/test fallback strictly when `NODE_ENV !== "production"` and fail-closed rate limiting in production when unconfigured).
   - Synced `globalSettings.maintenanceMode` to Redis in `superadmin.updateGlobalSettings`.
   - Created `src/app/maintenance/page.tsx` and enforced maintenance mode in `src/middleware.ts` and `protectedProcedure` (`src/server/api/trpc.ts`), bypassing for `SUPER_ADMIN`, `/superadmin/*`, `/admin/*`, `/api/auth/*`, `/login`, and `/maintenance`.
   - Applied sliding-window rate limiting (by IP and `organizationId`) across `/api/leads`, `/api/webhooks/ads`, `/api/v1/me`, `/public/*`, `/c/[orgId]`, and `/api/auth/*`.

## Verification Results
- `pnpm tsc --noEmit`: **0 errors**.
- `pnpm biome check --write` on all 14 Phase 64 files: **0 errors**.
- `pnpm vitest run`: **41/41 test files passed (194/194 tests green)**, including 11 new tests in `src/server/api/__tests__/phase64-security.test.ts`.
- `pnpm build`: **Succeeded cleanly** across all routes including `/maintenance`.
