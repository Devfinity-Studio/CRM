# Phase 65 Summary: Loops, Scale, Reliability & Durable Transactional Outbox

**Milestone:** Milestone 23 — Hardening, Scale & Admin-Handled Control Plane
**Phase:** 65
**Status:** Completed

## Deliverables Completed

1. **Event Bus Recursion Guard & FK Fix (`src/server/events/event-bus.ts`)**:
   - Added `ExecutionContext` (`correlationId`, `depth`, `visitedRuleIds`) to `emitDomainEvent`.
   - Hard-stops execution at `depth > 3` and blocks rules already in `visitedRuleIds` for the same `(correlationId, targetEntityId)`, logging `SKIPPED_CYCLE` into `automationLogs`.
   - Replaced `"system"` fallback in `CREATE_NOTIFICATION` with actual organization `OWNER`/`ADMIN` user resolution from `organizationMembers`.

2. **Batched, Locked, Time-Budgeted Cron & Renewals**:
   - Refactored `src/app/api/cron/process-automations/route.ts`: eliminated N+1 `automationLogs.findFirst` queries via `LEFT JOIN` + `isNull(automationLogs.id)`, paginated batches of `100`, added distributed Redis lock (`acquireDistributedLock` / `releaseDistributedLock` in `src/lib/redis.ts`), and enforced a 45-second soft deadline.
   - Refactored `src/server/api/services/subscription-engine.ts` (`processSubscriptionRenewals`): cursor-paginated due subscriptions in batches of `100` and wrapped each renewal's invoice creation + `nextRenewalDate` update inside `db.transaction()`.

3. **SQL Aggregations, `tenantProcedure` Alignment & Indexes**:
   - Refactored `src/server/api/routers/reporting.ts` (`getDashboardMetrics`) to `tenantProcedure`, replaced in-memory `.reduce()`/`.filter()` loops with Drizzle SQL `SUM()`/`COUNT()`/`GROUP BY` queries, and replaced hardcoded `chartData` with real monthly SQL aggregates.
   - Migrated `src/server/api/routers/dashboard.ts` (`getMetrics`) to `tenantProcedure`.
   - Added composite indexes in `src/server/db/schema.ts` across `invoices`, `deals`, `quotes`, and `contacts`, plus cursor-based pagination (`cursor`, `limit`) on `getContacts`, `getCompanies`, `getUnifiedTimeline`, and `getDeals`.

4. **Durable Transactional Outbox & Live Resend Mailer**:
   - Installed `resend` and created `src/server/notifications/mailer.ts` (`sendTransactionalEmail`, sending via Resend when `RESEND_API_KEY` is configured and logging cleanly in dev/test while recording to `communications`).
   - Added `outbox_jobs` (`devcrm_outbox_job`) table in `src/server/db/schema.ts` and generated Drizzle migration `drizzle/0015_ambiguous_gressill.sql`.
   - Updated `src/server/webhooks/dispatch.ts` and automation email actions to enqueue into `outbox_jobs`.
   - Created `src/server/outbox/outbox.ts` and `src/app/api/cron/process-outbox/route.ts` (protected by timing-safe `CRON_SECRET` and distributed Redis lock) with exponential backoff (`1m, 5m, 15m, 1h, 4h`) and `DEAD_LETTER` transition.

## Verification Results
- `pnpm tsc --noEmit`: **0 errors**.
- `pnpm biome check --write --diagnostic-level=error` on all 15 Phase 65 files: **0 errors**.
- `pnpm vitest run`: **42/42 test files passed (201/201 tests green)**, including 7 new tests in `src/server/api/__tests__/phase65-reliability.test.ts`.
- `pnpm build`: **Succeeded cleanly**.
