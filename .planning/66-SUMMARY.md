# Phase 66 Summary: Admin-Handled Dynamic Control Plane & Config Registry

**Milestone:** Milestone 23 — Hardening, Scale & Admin-Handled Control Plane
**Phase:** 66
**Status:** Completed

## Deliverables Completed

1. **Centralized Typed Config Registry (`src/config/`)**:
   - Created Zod-typed modules: `src/config/site.ts`, `src/config/routes.ts`, `src/config/features.ts`, `src/config/limits.ts`, and `src/config/permissions.ts`.
   - Wired `src/middleware.ts` (`PROTECTED_ROUTES`, `AUTH_ROUTES`, `MAINTENANCE_BYPASS_ROUTES`) and `src/components/layout/dashboard-layout.tsx` (`ALLOWED_UNONBOARDED_ROUTES`) to import from `src/config/routes.ts`.

2. **Database-Backed Dynamic Config Tables (`src/server/db/schema.ts`)**:
   - Extended `globalSettings` with `rolloutConfig` (`jsonb` for `0–100%` rollout and plan cohort targeting).
   - Added `systemConfig` (`devcrm_system_config`), `taxRules` (`devcrm_tax_rule`), and `emailTemplates` (`devcrm_email_template`).
   - Generated Drizzle migration `drizzle/0016_left_inhumans.sql`.

3. **Cached Runtime Resolver & DB-Backed Tax Engine**:
   - Created `src/server/config/runtime-config.ts`:
     - `resolveFeatureFlag` with 5-layer precedence (`GLOBAL_KILL_SWITCH` -> `TENANT_OVERRIDE` -> `PLAN_ENTITLEMENT` -> `PERCENTAGE_ROLLOUT` -> `STATIC_DEFAULT`) and deterministic SHA-256 `computeRolloutBucket`.
     - `getSystemConfig` backed by Upstash Redis (60s TTL, dev/test memory fallback) with `invalidateSystemConfigCache`.
   - Added `resolveRegionalTax` in `src/server/api/services/tax-engine.ts` to resolve active DB `tax_rules` (60s Redis cache) with seamless fallback to static maps.
   - Added `configRouter.getClientFlags` (`src/server/api/routers/config.ts`) and rendered the global announcement banner in `DashboardLayout`.

4. **Super Admin Control Plane UI (`/superadmin/*`)**:
   - Extended `/superadmin/features` with rollout percentage sliders (`0–100%`) and plan cohort toggles (`FREE`, `PRO`, `ENTERPRISE`).
   - Extended `/superadmin/settings` to manage `system_config` keys (`announcement_banner`, `maintenance_message`, `signup_freeze`, `default_trial_days`, `max_upload_mb`, `rate_limit_per_min`).
   - Added `/superadmin/taxes`, `/superadmin/templates` (with `{{variable}}` live preview + test email dispatch), and `/superadmin/jobs` (with 1-click `DEAD_LETTER` replay).
   - Logged `beforeState`/`afterState` diffs via `logSuperAdminAction` on SuperAdmin mutations.

## Verification Results
- `pnpm tsc --noEmit`: **0 errors**.
- `pnpm biome check --write --diagnostic-level=error` on all 19 Phase 66 files: **0 errors**.
- `pnpm vitest run`: **43/43 test files passed (205/205 tests green)**, including 4 new test suites in `src/server/api/__tests__/phase66-control-plane.test.ts`.
- `pnpm build`: **Succeeded cleanly** across all 119 routes.
