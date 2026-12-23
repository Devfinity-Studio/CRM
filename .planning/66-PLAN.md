# Phase 66 Plan: Admin-Handled Dynamic Control Plane & Config Registry

**Milestone:** Milestone 23 — Hardening, Scale & Admin-Handled Control Plane
**Phase:** 66
**Status:** Executing

## Goal
Move operational settings, feature rollouts, tax slabs, and email templates out of hardcoded code into a centralized typed config registry and database-backed dynamic control plane managed live from `/superadmin` with Redis caching and diff audit logging.

## Execution Plan

### 1. Centralized Typed Config Registry (`src/config/`)
- `src/config/site.ts`: Zod-typed app metadata and domain defaults.
- `src/config/routes.ts`: Single source of truth for protected routes, auth routes, maintenance bypass routes, and dashboard nav items; wire `src/middleware.ts` and `DashboardLayout` to import from here.
- `src/config/features.ts`: Canonical feature flag keys, descriptions, and defaults.
- `src/config/limits.ts`: Default pagination sizes, rate-limit thresholds, and upload limits/MIME types.
- `src/config/permissions.ts`: RBAC permission matrix defaults.

### 2. Database-Backed Dynamic Config Tables (`src/server/db/schema.ts` + `drizzle-kit generate`)
- Extend `globalSettings` with `rolloutConfig` (`jsonb` storing per-flag percentage rollouts `0–100` and plan cohort targeting).
- Add `systemConfig` (`devcrm_system_config`: `key` unique, `value` jsonb, `valueType`, `category`, `description`, `updatedAt`, `updatedBy`).
- Add `taxRules` (`devcrm_tax_rule`: `id`, `countryCode`, `stateCode`, `taxType`, `ratePercent`, `splitConfig` jsonb, `isActive`, `effectiveFrom`).
- Add `emailTemplates` (`devcrm_email_template`: `key` unique, `name`, `subject`, `bodyHtml`, `variables` jsonb, `isActive`, `updatedAt`).

### 3. Cached Runtime Resolver (`src/server/config/runtime-config.ts`)
- Implement `resolveFeatureFlag(key, { organizationId, planCode })` with 5-layer precedence:
  1. Global kill switch
  2. Per-tenant override
  3. Subscription plan entitlement
  4. Deterministic percentage rollout / plan targeting (SHA-256 hash of `key:organizationId`)
  5. Static default in `src/config/features.ts`
- Implement `getSystemConfig(key)` backed by Upstash Redis (60s TTL) with immediate invalidation on SuperAdmin updates.
- Refactor `src/server/api/services/tax-engine.ts` (`resolveRegionalTax`) to query cached `tax_rules` in PostgreSQL, falling back to static maps when no DB rule exists.
- Add `configRouter` (`getClientFlags`) in `src/server/api/routers/config.ts` and render the global announcement banner in `DashboardLayout`.

### 4. Super Admin Control Plane UI (`/superadmin/*`)
- Extend `/superadmin/features` with rollout percentage sliders (`0–100%`), plan cohort targeting, and kill-switch toggles.
- Extend `/superadmin/settings` to manage `system_config` keys (maintenance banner/message, signup freeze, trial days, upload & rate limits).
- Add `/superadmin/taxes` (CRUD for `tax_rules` + seed from static defaults).
- Add `/superadmin/templates` (edit `email_templates` with `{{variable}}` preview + "Send Test Email").
- Add `/superadmin/jobs` (inspect `outbox_jobs` including `DEAD_LETTER` with 1-click "Replay Job").
- Ensure SuperAdmin mutations log `beforeState`/`afterState` diffs via `logSuperAdminAction`.

### 5. Verification
- Add Vitest tests covering 5-layer flag precedence, deterministic rollout hashing, Redis cache invalidation, DB-backed tax lookup with fallback, and audit logging.
- Run `pnpm tsc --noEmit`, `pnpm biome check`, `pnpm vitest run`, and `pnpm build`.
