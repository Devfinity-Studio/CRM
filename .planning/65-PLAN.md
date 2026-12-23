# Phase 65 Plan: Loops, Scale, Reliability & Durable Transactional Outbox

**Milestone:** Milestone 23 — Hardening, Scale & Admin-Handled Control Plane
**Phase:** 65
**Status:** Executing

## Goal
Eliminate event-bus recursion risks and FK bugs, batch and lock cron/renewal workers with time budgets, convert reporting/dashboard aggregations to SQL with composite indexes and cursor pagination, and implement a durable transactional outbox for Svix webhooks and live Resend emails.

## Execution Plan

### 1. Schema: Composite Indexes & `outbox_jobs` Table
- Add composite indexes in `src/server/db/schema.ts`:
  - `invoices`: `(organizationId, status, createdAt)` and `(organizationId, dueDate)`
  - `deals`: `(organizationId, status, createdAt)` and `(organizationId, stageId)`
  - `quotes`: `(organizationId, status, createdAt)` and `(organizationId, dueDate)`
  - `contacts`: `(organizationId, createdAt)`
- Add `outboxJobs` (`devcrm_outbox_job`) table with `id`, `organizationId`, `jobType` (`WEBHOOK` | `EMAIL`), `payload` (jsonb), `status` (`PENDING` | `PROCESSING` | `COMPLETED` | `DEAD_LETTER`), `attempts`, `maxAttempts`, `nextRetryAt`, `lastError`, `createdAt`, `updatedAt`.
- Generate migration via `pnpm drizzle-kit generate`.

### 2. Event Bus Recursion Guard & FK Fix (`src/server/events/event-bus.ts`)
- Add `ExecutionContext` (`correlationId`, `depth`, `visitedRuleIds`) to `emitDomainEvent`.
- Hard-stop at `depth > 3` and skip rules already in `visitedRuleIds` for `(correlationId, targetEntityId)`, logging `SKIPPED_CYCLE` into `automationLogs`.
- Fix `CREATE_NOTIFICATION` fallback from `"system"` to actual `OWNER`/`ADMIN` user IDs from `organizationMembers`.

### 3. Batched, Locked, Time-Budgeted Cron & Renewals
- Refactor `src/app/api/cron/process-automations/route.ts`:
  - Eliminate N+1 `automationLogs.findFirst` using `LEFT JOIN` / `NOT EXISTS`.
  - Paginate records in batches of `100`.
  - Guard against overlapping runs with distributed Redis lock (`acquireDistributedLock` / `releaseDistributedLock` in `src/lib/redis.ts`).
  - Enforce a 45-second soft execution deadline.
- Refactor `src/server/api/services/subscription-engine.ts` (`processSubscriptionRenewals`):
  - Cursor-paginate due subscriptions in batches of `100`.
  - Wrap each renewal's invoice creation + `nextRenewalDate` update inside `db.transaction()`.

### 4. SQL Aggregations, `tenantProcedure` Alignment & Cursor Pagination
- Refactor `src/server/api/routers/reporting.ts` (`getDashboardMetrics`) to use `tenantProcedure` and Drizzle SQL `SUM()`/`COUNT()`/`GROUP BY` queries + real monthly SQL aggregates for `chartData`.
- Migrate `src/server/api/routers/dashboard.ts` (`getMetrics`) to `tenantProcedure`.
- Add cursor-based pagination (`cursor`, `limit`) to Companies, Contacts, closed Deals, and `crmRouter.getUnifiedTimeline`.

### 5. Durable Transactional Outbox (`mailer.ts`, `dispatch.ts`, `/api/cron/process-outbox`)
- Create `src/server/notifications/mailer.ts` using `resend` when `RESEND_API_KEY` is set, logging cleanly in dev/test, and recording into `communications`.
- Update `src/server/webhooks/dispatch.ts` and automation/receipt dispatchers to enqueue into `outbox_jobs`.
- Create `src/app/api/cron/process-outbox/route.ts` (protected by timing-safe `CRON_SECRET`) to claim and process `PENDING` jobs with exponential backoff (`1m`, `5m`, `15m`, `1h`, `4h`) and transition exhausted jobs to `DEAD_LETTER`.

### 6. Verification
- Add Vitest tests for event bus cycle/depth cutoff, notification owner resolution, outbox retry + dead-letter transitions, and SQL aggregation parity in `reportingRouter`.
- Run `pnpm tsc --noEmit`, `pnpm biome check`, `pnpm vitest run`, and `pnpm build`.
