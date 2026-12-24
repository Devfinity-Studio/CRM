# Phase 73: Commercial Launch Pages, Live Pricing & Launch SEO (Milestone 25)

**Goal**: Deliver a high-converting flagship SaaS landing page (`/`), a live DB-backed `/pricing` page synced with `subscriptionPlans`, merchant-compliant legal pages (`/privacy`, `/terms`, `/refund`), updated `robots.ts` / `sitemap.ts` / OpenGraph metadata, and Playwright E2E coverage.

## Tasks

1. **Live Pricing & Commercial Landing Page (`/` & `/pricing`)**
   - Create `src/components/marketing/live-pricing-section.tsx` (Client billing-cycle toggle: Monthly / Annual) fed by Server Component query of active `subscriptionPlans` from PostgreSQL (`revalidate = 60`), with direct `/register?plan=<code>&cycle=<monthly|yearly>` CTAs.
   - Create `src/components/marketing/marketing-shell.tsx` (sticky glassmorphic navbar: Features, Pricing, Docs/API, Login, Start Free CTA + structured footer linking to `/pricing`, `/privacy`, `/terms`, `/refund`).
   - Upgrade `src/app/page.tsx` with Hero + interactive visual product preview + trust metrics, 6-module Feature Showcase (Sales Pipeline, Quote E-Sign, Multi-Currency GST/VAT Invoicing, Online Invoice Payments, Automations, Custom Domains), Live Pricing Section, and FAQ accordion.
   - Create `src/app/pricing/page.tsx` reusing the live DB-backed pricing section + FAQ.

2. **Legal & Compliance Pages + Public Route Whitelist**
   - Create `/privacy` (`src/app/privacy/page.tsx`), `/terms` (`src/app/terms/page.tsx`), and `/refund` (`src/app/refund/page.tsx`) using `SITE_CONFIG` metadata (`crm.devfinity.net`, `support@devfinity.net`).
   - Explicitly whitelist `/pricing`, `/privacy`, `/terms`, `/refund`, and `/maintenance` in `src/config/routes.ts` (`PUBLIC_ROUTES`) and `src/middleware.ts`.

3. **Technical SEO & Social Sharing**
   - Update `src/app/robots.ts` allowing `/`, `/pricing`, `/privacy`, `/terms`, `/refund`, `/solutions/`, `/login`, `/register` and disallowing `/dashboard`, `/superadmin`, `/settings`, `/billing`, `/api`, `/public/`.
   - Update `src/app/sitemap.ts` listing `/`, `/pricing`, `/privacy`, `/terms`, `/refund`, `/login`, `/register`, plus active solution pages.
   - Update `src/app/layout.tsx` with rich OpenGraph, Twitter Card, canonical URL, and `metadataBase` (`NEXTAUTH_URL` / `https://crm.devfinity.net` fallback).

4. **Milestone 25 Closeout & E2E Verification**
   - Extend `e2e/` (`e2e/launch-pages.spec.ts`) to verify `/`, `/pricing`, `/privacy`, `/terms`, `/refund`, and `/billing/reports` render with HTTP 200 and zero console errors.
   - Update `.planning/ROADMAP.md`, `.planning/REQUIREMENTS.md`, and `.planning/STATE.md`.
   - Run `pnpm tsc --noEmit`, `pnpm biome check --write --diagnostic-level=error`, `pnpm vitest run`, `pnpm test:e2e`, and `pnpm build`.
   - Write `.planning/73-SUMMARY.md`.
