# Phase 61 Context: ConfigCat Feature Flags & Tenant Remote Content Layer

## Phase Goal
Integrate ConfigCat feature flags and a tenant-aware remote configuration/content layer into `src/lib/features/registry.ts` so we can enable/disable features globally or per tenant, gate routes and UI components safely, and update dynamic banners/CMS blocks without redeploying.

## Stack & Conventions
- Framework: Next.js (App Router), TypeScript, Tailwind CSS
- Database & ORM: PostgreSQL with Drizzle ORM
- Authentication & Multi-Tenancy: Better Auth / session-based tenancy isolation
- Package Manager: pnpm (do not use npm)
- Preserve working auth, tenant isolation, and working routes intact.

## Implementation Requirements

### 1. ConfigCat SDK & Server/Client Evaluation Wrapper
- Install `configcat-js-ssr` (or `configcat-node` + `configcat-react` depending on App Router server/client boundaries) via `pnpm`.
- Create a typed flag evaluation service (`src/lib/flags/configcat.ts`) that reads `CONFIGCAT_SDK_KEY` from environment variables, initializes a singleton client with caching/polling, and safely falls back to the `defaultEnabled` values in `src/lib/features/registry.ts` when offline or unconfigured.
- Pass a ConfigCat `User` object containing the authenticated `tenantId` (and optional tenant plan/metadata) so segment targeting works per tenant.
- Enforce the new environment variable rule: Add `CONFIGCAT_SDK_KEY` to `.env`, `.env.example`, and register in `src/env.js`.

### 2. Tenant-Level Feature Gate & Route Guard
- Update `src/lib/features/registry.ts` so every registered feature resolves its effective enabled state via:
  1) Global/tenant ConfigCat flag (`feature_<key>_enabled`), falling back to
  2) Tenant-level override in PostgreSQL/Drizzle (if present), falling back to
  3) Registry `defaultEnabled`.
- Create a reusable `<FeatureGate feature="..."/>` component and a server-side `requireFeature(featureKey, tenantId)` guard for feature routes/landing pages so disabled features return a clean unavailable state or redirect without exposing code chunks.

### 3. Dynamic Remote Content / Banner Layer
- Extend the CMS/content configuration layer with a typed `RemoteBannerConfig` / dynamic content fetcher (backed by ConfigCat JSON/string settings or your CMS table) so announcement banners, feature promos, and landing copy can be toggled or updated live per tenant or globally without code changes.

### 4. Developer Admin / Debug Visibility & Verification
- Add a lightweight internal debug helper or super-admin status view showing resolved feature flag states for the current tenant.
- Document required `.env.example` variables (`CONFIGCAT_SDK_KEY`) and verify types and build (`pnpm tsc --noEmit` and `pnpm build`).
