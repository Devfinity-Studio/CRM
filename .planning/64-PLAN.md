# Phase 64 Plan: Security Hardening, Runtime Guardrails & Baseline Typecheck

**Milestone:** Milestone 23 — Hardening, Scale & Admin-Handled Control Plane
**Phase:** 64
**Status:** Executing

## Goal
Establish a zero-error TypeScript baseline, harden secret validation and webhook idempotency, enforce tenant suspension and API key scoping/expiration, and add Edge-compatible Redis maintenance mode and sliding-window rate limiting.

## Execution Plan

### 1. Fix Pre-Existing `tsc --noEmit` Errors
- Fix `src/app/api/cron/process-automations/route.ts` (remove invalid `q.updatedAt` reference on `quotes`, fix raw `sql` column reference on `organizationMembers`, handle undefined array elements).
- Fix `src/app/api/webhooks/ads/route.ts` (remove invalid `source` column from `contacts` insert, handle `newContact` nullability).
- Fix `src/server/api/routers/public.ts` and `src/server/api/services/platform-billing.ts` type mismatches.
- Fix test caller contexts missing `impersonatedOrgId` (or make `impersonatedOrgId` optional in `createTRPCContext` return / caller helper) and any other reported `TS` errors so `pnpm tsc --noEmit` exits `0`.

### 2. Strict Env Validation & Timing-Safe Secrets
- Declare `CRON_SECRET`, `AD_WEBHOOK_SECRET`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RESEND_API_KEY`, and `NEXTAUTH_URL` in `src/env.js`, `.env`, and `.env.example` (optional in dev/test, fail closed in production).
- Implement a shared `timingSafeCompare(a, b)` helper using `crypto.timingSafeEqual` and apply it in `src/app/api/cron/process-automations/route.ts` and `src/app/api/webhooks/ads/route.ts`.

### 3. Atomic Dodo Webhook Idempotency (`src/app/api/webhooks/dodo/route.ts`)
- Remove the in-memory `processedWebhookIds` `Set`.
- Use `paymentWebhookEvents` unique constraint `(gateway, eventId)` to claim the webhook *before* calling `handlePlatformBillingWebhook(db, event)` via `INSERT ... ON CONFLICT DO NOTHING RETURNING id`.
- If no row is returned, immediately return `200` `{ received: true, duplicate: true }`.
- Remove silent `catch {}` block; on handler failure, mark the event `FAILED` or delete the claim so gateway retries succeed.

### 4. Tenant Suspension & API Key Expiration / Scoping
- Enforce `organizations.isActive === true` in `src/server/api/trpc.ts` (`tenantProcedure` and `createTRPCContext`), `src/app/api/leads/route.ts`, and `src/app/api/webhooks/ads/route.ts` (throwing `FORBIDDEN` / `403` `TENANT_SUSPENDED` unless active Super Admin impersonation is present).
- Enforce `apiKeys.expiresAt` in `createTRPCContext` and `/api/leads` (reject expired keys with `UNAUTHORIZED` / `401`).
- Add `scopes` (`jsonb` string array) and `lastUsedAt` to `devcrm_api_key` in `src/server/db/schema.ts`, generate migration via `pnpm drizzle-kit generate`, enforce scopes on API key requests, and update `src/components/settings/api-keys-manager.tsx` + `src/server/api/routers/apiKeys.ts` to select and display scopes.

### 5. Edge-Compatible Maintenance Mode & Rate Limiting
- Install `@upstash/redis` and `@upstash/ratelimit` with a clean in-memory dev/test fallback ONLY when `NODE_ENV !== "production"`.
- Sync `globalSettings.maintenanceMode` to Upstash Redis in `superadmin.updateGlobalSettings`.
- Enforce maintenance mode in `src/middleware.ts` (reading from Edge-compatible Redis) and `createTRPCContext`, redirecting non-`SUPER_ADMIN` users to `/maintenance` while allowing `/superadmin/*`, `/api/auth/*`, and `/maintenance`.
- Apply sliding-window rate limiting (by IP and `organizationId`) to `/api/leads`, `/api/webhooks/ads`, `/public/*`, `/c/[orgId]`, `/api/v1/*`, and auth routes.

### 6. Verification
- Add Vitest unit tests covering timing-safe auth, Dodo duplicate webhook rejection before handler execution, suspended org blocking, expired/under-scoped API key rejection, and maintenance mode bypass for `SUPER_ADMIN`.
- Run `pnpm tsc --noEmit`, `pnpm biome check`, `pnpm vitest run`, and `pnpm build` with 0 errors.
