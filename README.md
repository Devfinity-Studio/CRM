# DevCRM — Flagship Multi-Tenant B2B CRM & Revenue Platform

DevCRM (`crm.devfinity.net`) is a multi-tenant B2B CRM, sales pipeline, quoting, multi-currency invoicing, and compliance platform engineered by **Devfinity Studio**.

## Core Capabilities

- **Multi-Tenant Workspace Isolation:** Strict `organizationId` scoping via server-side `resolveTenantContext` / `tenantProcedure`, role-based member access (`OWNER`, `ADMIN`, `MEMBER`), and SuperAdmin governance (`/superadmin`).
- **CRM & Pipeline Management:** Companies, Contacts/POCs with lead scoring, interactive Kanban Deal Pipeline with soft SKU inventory holds, unified Activity Timeline (`NOTE`, `CALL`, `EMAIL`, `MEETING`), and Tasks & Follow-up Reminders (`/tasks`).
- **Quotes & E-Signatures:** Branded proposal builder with public 1-click digital signature acceptance (`/public/quote/[id]`) and automatic deal conversion.
- **Multi-Currency Invoicing & Online Payments:** Locked historical FX rates via Frankfurter v2 API (`INR`, `USD`, `EUR`, `GBP`, etc.), AES-256-GCM encrypted tenant Razorpay/Stripe gateway credentials, public Pay Now checkouts (`/public/invoice/[id]`), and idempotent webhook reconciliation.
- **Accounting & Compliance:** Automated tax engine (`CGST`/`SGST`/`IGST`/VAT), GSTR-1 compliance exports (Tables 4, 5, 6A, 7, 9B, 12 in JSON/CSV), Tally Sales Register CSV (`/billing/reports`), and 1-click tenant data portability exports.
- **Automations & Outbox:** Event-driven automation rules with cycle/depth guards, durable `outbox_jobs` queue with exponential backoff, Svix webhook dispatch, and Resend transactional emails.
- **Feature Flags & Programmatic SEO:** 5-layer feature resolution (kill switch, tenant override, plan entitlement, percentage rollout, ConfigCat/default), live DB-backed `/pricing`, `/features`, and programmatic `/solutions/[feature]/[vertical]` pages.

## Tech Stack

- **Framework:** Next.js 15 (App Router), React 19, TypeScript
- **Styling:** Tailwind CSS v4 (`Outfit` + `JetBrains Mono`)
- **API & Auth:** tRPC v11, NextAuth v5 (Edge-safe JWT middleware), Better Auth / Session isolation
- **Database:** PostgreSQL (Neon) + Drizzle ORM
- **Infrastructure:** Upstash Redis (rate limiting, locks, maintenance mode, caching), Resend, Svix, ConfigCat, Razorpay, Dodo Payments, Stripe
- **Testing & Linting:** Vitest, Playwright E2E, Biome

## Getting Started

```bash
# 1. Install dependencies (pnpm only)
pnpm install

# 2. Copy environment template and configure local dev values
cp .env.example .env

# 3. Apply database migrations
pnpm db:migrate

# 4. Run development server
pnpm dev
```

## Verification Commands

```bash
pnpm biome check
pnpm tsc --noEmit
pnpm vitest run
pnpm test:e2e
pnpm build
```

## Documentation & Governance

- [License (MIT)](./LICENSE)
- [Contributing Guide](./CONTRIBUTING.md)
- [Security Policy](./SECURITY.md)
