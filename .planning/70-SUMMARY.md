# Phase 70 Summary: Automated Playwright E2E Suite

**Status**: Completed (2026-12-23)  
**Milestone**: 24 — Monetization, Portal & Customer Experience  

## Deliverables

1. **Playwright Setup**
   - Installed `@playwright/test` (`1.66.1`) and Chromium browser binary.
   - Created `playwright.config.ts` targeting `http://localhost:3000`, loading `.env` into the runner environment, and configuring `webServer` (`pnpm dev`).
   - Added `"test:e2e": "playwright test"` and `"test:e2e:ui": "playwright test --ui"` to `package.json`, and excluded `e2e/**` in `vitest.config.ts`.

2. **Deterministic Test Seeding & Auth Helper (`e2e/helpers/`)**
   - Created `e2e/helpers/seed.ts` (`seedE2EData`, `setIncompleteUserOnboarded`, `ensureMaintenanceModeOff`) using `postgres` + `bcryptjs` against `.env` `DATABASE_URL` with isolated `e2e-*` records (`e2e-owner@devcrm.local`, `e2e-incomplete@devcrm.local`, `e2e-superadmin@devcrm.local`, pipelines, product SKU, and draft invoice).
   - Created `e2e/helpers/auth.ts` (`loginViaUI`).

3. **Core End-to-End Specs (`e2e/`)**
   - `e2e/auth-onboarding.spec.ts`: Verifies unauthenticated redirect to `/login`, incomplete onboarding banner on `/dashboard`, locked `/deals` route, and route unlock after onboarding completes.
   - `e2e/crm-revenue-flow.spec.ts`: Verifies Company + POC creation -> Deal with SKU -> Quote -> unauthenticated `/public/quote/[id]` canvas e-signature -> `convertToInvoice` -> `recordPayment` -> `/public/invoice/[id]` `PAID` & Party Ledger `$0` balance.
   - `e2e/superadmin-controls.spec.ts`: Verifies SuperAdmin feature flag toggle in `/superadmin/features`, tax rule seeding in `/superadmin/taxes`, audit log entry in `/superadmin/audit`, and Maintenance Mode toggle (regular user redirected to `/maintenance` while `/superadmin` stays accessible, then restored OFF).
   - `e2e/security-guards.spec.ts`: Verifies `/api/cron/process-outbox` and `/api/cron/process-automations` return `401` without `CRON_SECRET` and `200` with `Bearer <CRON_SECRET>`, and `/public/invoice/[draft-id]` blocks draft viewing.

4. **Runtime Fixes Uncovered by E2E**
   - Wrapped root layout in `<SessionProvider>` (`src/app/layout.tsx`) and added `layoutData?.activeOrganization?.id` fallback in `src/features/deals/DealsBoardView.tsx` and `src/components/deals/kanban-board.tsx`.
   - Removed broken `with: { plan: true }` in `src/server/api/services/entitlements.ts` (`subscriptionsRelations` not defined).
   - Fixed `handleToggleGlobal` payload in `src/app/superadmin/features/page.tsx`, added `status: "DRAFT" | "SENT"` support on `billing.createQuote`, and added `globalThis` + `DashboardLayout` maintenance mode fallback for local dev without Upstash Redis.

5. **CI Integration & Docs**
   - Created `.github/workflows/ci.yml` with `quality-and-unit` and `e2e` jobs.
   - Updated `.planning/ROADMAP.md`, `.planning/REQUIREMENTS.md`, and `.planning/STATE.md`.

## Verification
- `pnpm test:e2e`: **6/6 tests passed** (1.4m).
- `pnpm tsc --noEmit`: **0 errors**.
- `pnpm vitest run`: **44/44 test files, 214/214 tests passed**.
- `pnpm build`: exited `0`.
