# Phase 70: Automated Playwright E2E Suite (Milestone 24)

**Goal**: Establish a deterministic Playwright E2E test suite covering authentication/onboarding gating, end-to-end CRM-to-revenue flow, SuperAdmin control plane + maintenance mode, and security guardrails, wired into CI.

## Tasks

1. **Playwright Setup**
   - Install `@playwright/test` (`pnpm add -D @playwright/test`) and Chromium binary.
   - Create `playwright.config.ts` targeting `http://localhost:3000` with `webServer` booting `pnpm dev` locally (`reuseExistingServer: !process.env.CI`).
   - Add `"test:e2e": "playwright test"` and `"test:e2e:ui": "playwright test --ui"` to `package.json`, and exclude `e2e/**` in `vitest.config.ts`.

2. **Deterministic Test Seeding & Auth Helper (`e2e/helpers/`)**
   - Create `e2e/helpers/seed.ts` (PostgreSQL + `bcryptjs` using `.env` `DATABASE_URL`) that idempotently seeds/resets isolated E2E test records (`e2e-owner@devcrm.local`, `e2e-incomplete@devcrm.local`, `e2e-superadmin@devcrm.local`, isolated test organizations, pipeline/stages, product SKU, and draft invoice) and cleans up E2E-prefixed records without polluting real data.
   - Create `e2e/helpers/auth.ts` with `loginViaUI(page, email, password)`.

3. **Core End-to-End Specs (`e2e/`)**
   - `e2e/auth-onboarding.spec.ts`: Unauthenticated redirect to `/login`; incomplete-onboarding red banner on `/dashboard` while blocking `/deals`; completing onboarding unlocks routes and triggers welcome/tour cleanly.
   - `e2e/crm-revenue-flow.spec.ts`: Create Company + POC -> create Deal with Product SKU -> create Quote -> open `/public/quote/[id]` unauthenticated & submit signature -> verify Quote `ACCEPTED` -> convert to Invoice -> record payment -> verify Party Ledger balance updates to `$0` and Invoice shows `PAID`.
   - `e2e/superadmin-controls.spec.ts`: Super Admin toggles a feature flag in `/superadmin/features`, seeds/updates a tax rule in `/superadmin/taxes`, verifies audit log entry in `/superadmin/audit`, toggles Maintenance Mode on (verifies regular user redirects to `/maintenance` while `/superadmin` stays accessible), and toggles it back off.
   - `e2e/security-guards.spec.ts`: Verifies `/api/cron/process-outbox` and `/api/cron/process-automations` return `401` without valid `CRON_SECRET` and `200` with valid token; verifies `/public/invoice/[draft-id]` blocks draft viewing.

4. **CI Integration & Planning Docs**
   - Create `.github/workflows/ci.yml` with lint/typecheck/unit-test/build and an E2E job (`workflow_dispatch` / `pull_request`).
   - Update `.planning/ROADMAP.md`, `.planning/REQUIREMENTS.md`, and `.planning/STATE.md` for Milestone 24.

5. **Verification**
   - Run `pnpm test:e2e`, `pnpm tsc --noEmit`, `pnpm biome check --write --diagnostic-level=error` on touched files, `pnpm vitest run`, and `pnpm build`.
   - Write `.planning/70-SUMMARY.md`.
