# ROADMAP.md - DevCRM

## Milestones & Phases

### Milestone 25: Accounting, Compliance & Data Portability (Active)

- [x] **Phase 72: Accounting, GSTR-1 & Data Portability Exports**
  - **Goal**: Add HSN/SAC code support, GSTR-1 compliance exports (JSON/CSV across Tables 4, 5, 6A, 7, 9B, 12), `/billing/reports` with Tax Liability & Tally Sales Register CSV, and owner-only tenant data portability exports.
  - **Depends on**: Phase 71
  - **Requirements**: REQ-72-01 (HSN/SAC Schema & Feature Flag), REQ-72-02 (GSTR-1 & Sales Register Engine), REQ-72-03 (/billing/reports & Tenant Data Export UI)
  - **Plans**: 1 plan (completed)
    - [x] 72-01: Accounting, GSTR-1 & Data Portability Exports
- [x] **Phase 73: Commercial Launch Pages, Live Pricing & Launch SEO**
  - **Goal**: Upgrade `/` landing page, add live DB-backed `/pricing`, merchant-compliant `/privacy`, `/terms`, `/refund`, update `robots.ts`/`sitemap.ts`/OpenGraph metadata, and extend E2E suite.
  - **Depends on**: Phase 72
  - **Requirements**: REQ-73-01 (Landing & Live Pricing), REQ-73-02 (Legal Pages & Public Whitelist), REQ-73-03 (Launch SEO & Metadata), REQ-73-04 (E2E & Milestone 25 Closeout)
  - **Plans**: 1 plan (completed)
    - [x] 73-01: Commercial Launch Pages, Live Pricing & Launch SEO
- [x] **Phase 74: Brand Identity Refresh (`Logo.svg`), Recolored Assets & Favicons/App Icons**
  - **Goal**: Replace all `devfinity.png` references with `public/Logo.svg`-derived vector and raster assets, recolored and sized per section, and regenerate all favicons, Apple Touch icons, Android Chrome PWA icons, and OpenGraph imagery.
  - **Depends on**: Phase 73
  - **Requirements**: REQ-74-01 (SVG/PNG/OG/ICO Asset Generation), REQ-74-02 (Theme-Adaptive `<BrandLogo />` Component & UI Wiring), REQ-74-03 (Config, Metadata & Test Verification)
  - **Plans**: 1 plan (completed)
    - [x] 74-01: Generate brand assets from Logo.svg and replace all devfinity.png usages
- [x] **Phase 75: Devfinity Studio Design System Replication (`DevfinityFrontend` Parity)**
  - **Goal**: Replicate the exact typography (`Outfit` + `JetBrains Mono`), color tokens (`#0A84FF` / `#FAFAFA` / `#0d1117`), glassmorphic surfaces (`.glass-panel`, `.glass-card`, `.bg-radial-dots`, `.text-gradient-future`), adaptive monochrome `<BrandLogo />`, pill navbar, rainbow-accent footer, and hero styling from `DevfinityFrontend` (`devfinity.net`).
  - **Depends on**: Phase 74
  - **Requirements**: REQ-75-01 (Fonts & CSS Tokens), REQ-75-02 (Adaptive BrandLogo, Header & Footer), REQ-75-03 (Landing & Auth UI Parity)
  - **Plans**: 1 plan (completed)
    - [x] 75-01: Replicate DevfinityFrontend design tokens, typography, shell, and hero styling
- [x] **Phase 76: Dual Payment Gateways (Dodo & Razorpay), Full ConfigCat Flag Gating & Admin Control Plane**
  - **Goal**: Link both Dodo Payments and Razorpay end-to-end for live checkout and instant verification, wire every CRM and billing feature to ConfigCat + SuperAdmin runtime feature flags in typed config files, and expose admin-controlled gateway defaults in `/superadmin`.
  - **Depends on**: Phase 75
  - **Requirements**: REQ-76-01 (Typed Payment & Feature Configs), REQ-76-02 (Dodo + Razorpay Live Checkout & Verification), REQ-76-03 (ConfigCat + 5-Layer UI/API Gating), REQ-76-04 (SuperAdmin Gateway & Integrations Controls)
  - **Plans**: 1 plan (completed)
    - [x] 76-01: Link Dodo & Razorpay checkouts and unify ConfigCat/Admin feature gating
- [x] **Phase 77: 3-Way Gateway Sync (SuperAdmin ↔ Dodo Payments ↔ Razorpay)**
  - **Goal**: Guarantee full 3-way plan, price, feature, and subscription lifecycle synchronization across SuperAdmin, Dodo Payments, and Razorpay, with per-plan sync status visibility and automated test verification.
  - **Depends on**: Phase 76
  - **Requirements**: REQ-77-01 (Razorpay & Dodo Bidirectional Plan/Price/Name Sync), REQ-77-02 (Webhook Lifecycle & Cache Invalidation Parity), REQ-77-03 (SuperAdmin 3-Way Sync Status UI), REQ-77-04 (End-to-End 3-Way Sync Verification)
  - **Plans**: 1 plan (completed)
    - [x] 77-01: Harden 3-way sync, webhook lifecycle parity, and SuperAdmin sync status UI
- [x] **Phase 78: Commercial & Accounting Suite Expansion (Proforma, Challans, Ledgers, Receipts, Catalogues & Reminders)**
  - **Goal**: Add Proforma Invoices, Delivery Challans, Accounts & Party Ledgers, Receipts/Payments Register, Shareable Product Catalogues (+ Ads navigation), and Payment/Follow-up Reminders with tenant isolation and live email dispatch.
  - **Depends on**: Phase 77
  - **Requirements**: REQ-78-01 (Proforma & Challan Schema + Conversion), REQ-78-02 (Accounts Ledger, Party Ledger & Receipts Register), REQ-78-03 (Product Catalogues, Ads Nav & Reminders Hub), REQ-78-04 (Tests, DB Migration & Deploy)
  - **Plans**: 1 plan (completed)
    - [x] 78-01: Commercial & Accounting Suite Expansion
- [x] **Phase 79: Quotation & Invoice Format Builder (5-Mode Studio)**
  - **Goal**: Build a multi-mode Quotation and Invoice Format Builder supporting Templates, Drag & Drop Blocks, Header/Footer Image Uploads, Custom HTML Editor, and Whole-Page Upload with Visual Field Mapping.
  - **Depends on**: Phase 78
  - **Requirements**: REQ-79-01 (Schema & formatsRouter CRUD), REQ-79-02 (5-Mode Format Builder Studio UI), REQ-79-03 (Preset Engine & HTML Renderer), REQ-79-04 (Tests & Verification)
  - **Plans**: 1 plan (completed)
    - [x] 79-01: Quotation & Invoice Format Builder

### Milestone 24: Monetization, Portal & Customer Experience (Completed)

- [x] **Phase 68: Tenant Online Invoice Payments**
  - **Goal**: Enable tenants to store AES-256-GCM encrypted Razorpay/Stripe credentials, configure gateways in `/settings/payments`, accept online invoice payments on `/public/invoice/[id]`, and reconcile payments idempotently via tenant-scoped webhooks.
  - **Depends on**: Phase 66
  - **Requirements**: REQ-68-01 (Encrypted Tenant Gateway Credentials), REQ-68-02 (Tenant Payment Settings UI), REQ-68-03 (Public Invoice Pay Now Checkout), REQ-68-04 (Idempotent Tenant Payment Webhook Reconciliation)
  - **Plans**: 1 plan (completed)
    - [x] 68-01: Tenant Online Invoice Payments
- [x] **Phase 69: Client Self-Serve Portal & Recurring Billing Experience**
  - **Goal**: Enhance client portal self-service for subscriptions, saved payment methods, and downloadable receipts.
  - **Depends on**: Phase 68
  - **Requirements**: REQ-69-01 (Client Portal APIs), REQ-69-02 (Self-Serve Portal & Receipt Views)
  - **Plans**: 1 plan (completed)
    - [x] 69-01: Client Self-Serve Portal & Recurring Billing Experience
- [x] **Phase 70: Automated Playwright E2E Suite**
  - **Goal**: Establish a deterministic Playwright E2E test suite covering auth/onboarding gating, CRM-to-revenue flow, SuperAdmin control plane + maintenance mode, and security guardrails, wired into CI.
  - **Depends on**: Phase 68
  - **Requirements**: REQ-70-01 (Playwright Setup), REQ-70-02 (Deterministic Seeding & Auth Helper), REQ-70-03 (Core E2E Specs), REQ-70-04 (CI Integration)
  - **Plans**: 1 plan (completed)
    - [x] 70-01: Automated Playwright E2E Suite
- [x] **Phase 71: Multi-Currency & Zero-Cost FX Engine**
  - **Goal**: Multi-currency quoting, invoicing, and payments with locked historical exchange rates via Frankfurter v2 API, Redis/DB caching, and base-currency reporting.
  - **Depends on**: Phase 70
  - **Requirements**: REQ-71-01 (FX Schema), REQ-71-02 (Frankfurter FX Engine & Locking), REQ-71-03 (Multi-Currency UI & Base-Currency Reporting)
  - **Plans**: 1 plan (completed)
    - [x] 71-01: Multi-Currency & Zero-Cost FX Engine

### Milestone 23: Hardening, Scale & Admin-Handled Control Plane (Completed)

- [x] **Phase 64: Security Hardening, Runtime Guardrails & Baseline Typecheck**
  - **Goal**: Resolve all pre-existing `tsc --noEmit` errors, enforce strict environment validation and timing-safe secret comparisons, replace Dodo webhook in-memory idempotency with atomic DB claim (`paymentWebhookEvents`), enforce tenant suspension (`organizations.isActive`) and API key expiration/scoping, and add Edge-compatible Redis maintenance mode + sliding-window rate limiting.
  - **Depends on**: Phase 63
  - **Requirements**: REQ-64-01 (Baseline Typecheck), REQ-64-02 (Env & Timing-Safe Secrets), REQ-64-03 (Atomic Dodo Webhook Idempotency), REQ-64-04 (Tenant Suspension & API Key Scopes/Expiry), REQ-64-05 (Edge Maintenance Mode & Rate Limiting)
  - **Plans**: 1 plan (completed)
    - [x] 64-01: Security Hardening, Runtime Guardrails & Baseline Typecheck
- [x] **Phase 65: Loops, Scale, Reliability & Durable Transactional Outbox**
  - **Goal**: Add event-bus recursion/cycle guards and notification FK resolution, batch/lock cron and subscription renewal workers with 45s time budget, migrate reporting/dashboard to SQL aggregations with composite indexes and cursor pagination, and implement a durable transactional outbox for Svix webhooks and Resend emails.
  - **Depends on**: Phase 64
  - **Requirements**: REQ-65-01 (Event Bus Guards & FK Fix), REQ-65-02 (Batched Locked Cron & Renewals), REQ-65-03 (SQL Aggregations, Indexes & Cursor Pagination), REQ-65-04 (Durable Outbox & Resend Mailer)
  - **Plans**: 1 plan (completed)
    - [x] 65-01: Loops, Scale, Reliability & Durable Transactional Outbox
- [x] **Phase 66: Admin-Handled Dynamic Control Plane & Config Registry**
  - **Goal**: Centralize typed config modules in `src/config/`, add DB-backed `system_config`, `tax_rules`, `email_templates`, and rollout configs, build a 5-layer Redis-cached runtime resolver, and extend `/superadmin/*` with live controls for features, settings, taxes, templates, and outbox jobs.
  - **Depends on**: Phase 65
  - **Requirements**: REQ-66-01 (Typed Config Registry), REQ-66-02 (DB Config/Tax/Template Tables), REQ-66-03 (5-Layer Cached Runtime Resolver), REQ-66-04 (SuperAdmin Control Plane UI)
  - **Plans**: 1 plan (completed)
    - [x] 66-01: Admin-Handled Dynamic Control Plane & Config Registry

### Milestone 22: Self-Serve Tenant Onboarding, Acquisition Attribution & Dynamic Plan Quotas (Completed)

- [x] **Phase 63: Self-Serve Tenant Onboarding, Acquisition Attribution & Dynamic Quota Gating**
  - **Goal**: Enable self-serve tenant workspace provisioning with acquisition attribution capture (`source`, `feature`, `vertical`, `utm_*`), automated Free-plan assignment and starter data seeding, deep-link routing into requested features, a unified Plan & Quota Entitlement Engine (`assertTenantQuota`, `<QuotaGuard />`), and dual payment gateway webhook reconciliation (Dodo Payments & Razorpay).
  - **Depends on**: Phase 62
  - **Requirements**: REQ-63-01 (Frictionless Workspace Provisioning & Attribution Persistence), REQ-63-02 (Unified Plan, Quota & Feature Entitlement Engine), REQ-63-03 (Billing & Dual Webhook Reconciliation - Dodo & Razorpay)
  - **Plans**: 3 plans (all completed)
    - [x] 63-01: Frictionless Workspace Provisioning, Attribution Persistence & Starter Seeding
    - [x] 63-02: Unified Plan, Quota & Feature Entitlement Engine with QuotaGuard
    - [x] 63-03: Dual Gateway Webhook Reconciliation (Dodo & Razorpay) and SuperAdmin Attribution Widget

### Milestone 21: Programmatic SEO, AI Overview (AIO) & Organic Growth Engine (Completed)

- [x] **Phase 62: Programmatic SEO, AI Overview (AIO) & Dynamic Landing Engine**
  - **Goal**: Build a feature-driven programmatic SEO, AI Overview (AIO), and dynamic landing page engine driven directly by `src/lib/features/registry.ts` and remote content configuration, generating static/ISR solution routes, type-safe JSON-LD structured data, dynamic sitemap/robots, edge Open Graph cards, and signup attribution.
  - **Depends on**: Phase 61
  - **Requirements**: REQ-62-01 (Feature-Driven Programmatic Landing Pages), REQ-62-02 (JSON-LD Structured Data & AIO Optimization), REQ-62-03 (Dynamic Sitemap, Robots & Edge OG Images), REQ-62-04 (Self-Serve Conversion Funnel Hook)
  - **Plans**: 3 plans (all completed)
    - [x] 62-01: Programmatic Route Generator & Feature-Driven Landing Engine
    - [x] 62-02: Structured JSON-LD Data, AIO Content Matrices & Dynamic Sitemap/Robots
    - [x] 62-03: Dynamic Edge Open Graph Image Generation & Signup Attribution Hook

### Milestone 20: Modular Architecture, Dynamic Feature Registry & Data Access Layer (DAL) (Completed)

- [x] **Phase 60: Modular Feature Architecture, Data Access Layer (DAL) & Dynamic Registry Baseline**
  - **Goal**: Refactor application into a decoupled architectural baseline: strict tenant-isolated Data Access Layer (DAL), modular feature boundaries (`src/features/<feature-name>/`), centralized feature registry (`src/lib/features/registry.ts`) with dynamic imports, and decoupled CMS/content configuration layer.
  - **Depends on**: Phase 59
  - **Requirements**: REQ-60-01, REQ-60-02, REQ-60-03, REQ-60-04
  - **Plans**: 3 plans (all completed)
- [x] **Phase 61: ConfigCat Feature Flags & Tenant Remote Content Layer**
  - **Goal**: Integrate ConfigCat feature flags and a tenant-aware remote configuration/content layer into `src/lib/features/registry.ts` to enable/disable features globally or per tenant, gate routes and UI components safely with `<FeatureGate/>`, and update dynamic banners/CMS blocks live without redeploying.
  - **Depends on**: Phase 60
  - **Requirements**: REQ-61-01 (ConfigCat SDK & Server/Client Evaluation Wrapper), REQ-61-02 (Tenant-Level Feature Gate & Route Guard), REQ-61-03 (Dynamic Remote Content / Banner Layer), REQ-61-04 (Admin/Debug Visibility & Verification)
  - **Plans**: 3 plans (all completed)
    - [x] 61-01: ConfigCat SDK Installation & Evaluation Wrapper
    - [x] 61-02: Tenant-Level Feature Cascade, <FeatureGate /> & Route Guards
    - [x] 61-03: Dynamic Remote Content Layer, Admin Visibility & Verification

### Milestone 19: Super Admin Platform Engine: Feature Management, Integrations Hub & System Governance (Completed)

- [x] **Phase 56: Dynamic Feature Flags & Cascading Module Toggles**
  - **Goal**: Implement hierarchical feature flag resolution (Global -> Plan -> Tenant) and UI controls in `/superadmin/features`.
  - **Depends on**: Phase 55
  - **Requirements**: REQ-56-01, REQ-56-02, REQ-56-03, REQ-56-04, REQ-56-05
  - **Plans**: 2 plans (completed)
- [x] **Phase 56.1: Security Hardening & PII Encryption (INSERTED)**
  - **Goal**: Implement application-level PII encryption (PAN, Aadhaar, Passport), eliminate cross-tenant IDORs in remaining domain routers (billing, automations, apiKeys, clientSubscriptions), secure public ingestion endpoints, and enforce role-based access control (RBAC).
  - **Depends on**: Phase 56
  - **Requirements**: SEC-01, SEC-02, SEC-05, SEC-07, SEC-08, SEC-12
  - **Plans**: 2 plans (completed)
- [x] **Phase 57: Global Integration Center & Third-Party Service Health Monitoring**
  - **Goal**: Build integration monitoring and operational tools for Dodo Payments, Svix, Neon Storage, and Email.
  - **Depends on**: Phase 56.1
  - **Requirements**: REQ-57-01, REQ-57-02, REQ-57-03, REQ-57-04, REQ-57-05
  - **Plans**: 2 plans (completed)
- [x] **Phase 58: Tenant Deep Inspection & Superadmin Activity Audit Trail**
  - **Goal**: Create immutable system audit logging and tenant drill-down inspection dashboard.
  - **Depends on**: Phase 57
  - **Requirements**: REQ-58-01, REQ-58-02, REQ-58-03, REQ-58-04, REQ-58-05
  - **Plans**: 2 plans (completed)
- [x] **Phase 59: Global Staff Administration & User Access Governance**
  - **Goal**: Full user governance, staff role management, session revocation, navigation polish, and full production build verification.
  - **Depends on**: Phase 58
  - **Requirements**: REQ-59-01, REQ-59-02, REQ-59-03, REQ-59-04, REQ-59-05
  - **Plans**: 2 plans (completed)

### Milestone 18: Platform SaaS Payment & Subscription Gateway Integration (Completed)

- [x] [Archived in v18-ROADMAP.md](./milestones/v18-ROADMAP.md)

### Milestone 17: Enterprise Multi-Tenant SaaS Platform & Deep Module Interconnection (Completed)

- [x] [Archived in v17-ROADMAP.md](./milestones/v17-ROADMAP.md)

### Milestone 16: Test Expansion, Dev/Prod DB Segregation & Staged Deployment (Completed)

- [x] [Archived in v16-ROADMAP.md](./milestones/v16-ROADMAP.md)

### Milestone 15: Production Sync & Neon Object Storage Migration (Completed)

- [x] [Archived in v15-ROADMAP.md](./milestones/v15-ROADMAP.md)

### Milestone 14: Stitch UI Implementation & Production Integration (Completed)

- [x] [Archived in v14-ROADMAP.md](./milestones/v14-ROADMAP.md)

### Milestone 13: UI Overhaul via Stitch MCP (Completed)

- [x] [Archived in v13-ROADMAP.md](./milestones/v13-ROADMAP.md)

### Milestone 12: Expanded CRM Workflows & Sales Pipelines (Completed)

- [x] [Archived in v12-ROADMAP.md](./milestones/v12-ROADMAP.md)

### Milestone 11: User Onboarding & Experience Polish (Completed)

- [x] [Archived in v11-ROADMAP.md](./milestones/v11-ROADMAP.md)

### Milestone 10: Finalization & Deployment (Completed)

- [x] [Archived in v10-ROADMAP.md](./milestones/v10-ROADMAP.md)

### Milestone 9: Platform Administration & Tenant Management (Completed)

- [x] [Archived in v9-ROADMAP.md](./milestones/v9-ROADMAP.md)

### Milestone 8: Marketing, Automations & Analytics (Completed)

- [x] [Archived in v8-ROADMAP.md](./milestones/v8-ROADMAP.md)

### Milestone 7: Catalog, Inventory & Subscriptions (Completed)

- [x] **Phase 20: Products & Services Catalog**
- [x] **Phase 21: Inventory Management (Merged with Phase 20)**
- [x] **Phase 22: Recurring Subscriptions (Completed as Phase 21)**

### Milestone 6: Core Billing & Financial Operations (Completed)

- [x] [Archived in v6-ROADMAP.md](./milestones/v6-ROADMAP.md)

### Milestone 5: Public API & Webhooks (Completed)

- [x] [Archived in v5-ROADMAP.md](./milestones/v5-ROADMAP.md)

### Milestone 4: Lead Scoring & Pipeline Customization (Completed)

- [x] [Archived in v4-ROADMAP.md](./milestones/v4-ROADMAP.md)

### Milestone 3: Multi-Tenancy & Data Isolation (Completed)

- [x] [Archived in v3-ROADMAP.md](./milestones/v3-ROADMAP.md)

### Milestone 2: Core CRM Entities & Pipelines (Completed)

- [x] [Archived in v2-ROADMAP.md](./milestones/v2-ROADMAP.md)

### Milestone 1: Foundation & Authentication (Completed)

- [x] [Archived in v1-ROADMAP.md](./milestones/v1-ROADMAP.md)
