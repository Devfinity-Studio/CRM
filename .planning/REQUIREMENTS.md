# Milestone 19: Super Admin Platform Engine: Feature Management, Integrations Hub & System Governance - Requirements

## 1. Goal
Deliver an enterprise-grade Super Admin command center for DevCRM. Enable platform administrators to dynamically manage feature flags and modules globally and per-tenant, monitor and diagnose critical third-party integrations (Dodo Payments, Svix, Neon Storage, Email), deeply inspect tenant organizations with immutable security audit logs, and govern global staff and user access.

## 2. Requirements

### Phase 56: Dynamic Feature Flags & Cascading Module Toggles
- [x] **REQ-56-01**: Define comprehensive feature flag schema (`inventory`, `invoicing`, `quotes`, `automations`, `aiInsights`, `customDomains`, `webhooks`, `apiKeys`) with default values in `globalSettings`.
- [x] **REQ-56-02**: Implement hierarchical feature flag resolution engine (`getEffectiveFeatureFlags(orgId)`): Global defaults $\rightarrow$ Subscription Plan entitlements $\rightarrow$ Per-tenant custom overrides in `tenantOverrides`.
- [x] **REQ-56-03**: Build the Super Admin Feature Flags management UI in `/superadmin/features` with interactive switch controls for global defaults and granular per-tenant toggles.
- [x] **REQ-56-04**: Enforce feature flag guards across application layout navigation and backend tRPC routers, hiding disabled modules and preventing unauthorized API execution.
- [x] **REQ-56-05**: Develop automated Vitest test suite validating cascading feature resolution and route guards.

### Phase 57: Global Integration Center & Third-Party Service Health Monitoring
- [x] **REQ-57-01**: Build `/superadmin/integrations` dashboard displaying real-time connectivity status, response latency, and operational health for Dodo Payments, Svix Webhooks, Neon Object Storage, and Email Service.
- [x] **REQ-57-02**: Implement diagnostic verification procedures (`testDodoConnection`, `testSvixConnection`, `testStorageConnection`, `testEmailConnection`) validating API keys, endpoints, and bucket permissions.
- [x] **REQ-57-03**: Provide operational management actions for Dodo Payments (live subscription inspection, manual sync triggers) and Svix (application directory, test message dispatch, failed delivery queue review).
- [x] **REQ-57-04**: Monitor platform-wide storage consumption (total files uploaded, bucket capacity, active presigned URLs) across tenants.
- [x] **REQ-57-05**: Vitest tests covering diagnostic endpoints, failure handling, and health check procedures.

### Phase 58: Tenant Deep Inspection & Superadmin Activity Audit Trail
- [x] **REQ-58-01**: Create `devcrm_system_audit_log` database table storing immutable records: `actorId`, `actorEmail`, `action` (`IMPERSONATE_ORG`, `TOGGLE_FEATURE`, `UPDATE_PLAN`, `OVERRIDE_QUOTA`, `SUSPEND_TENANT`, `RESET_PASSWORD`), `targetType`, `targetId`, `metadata`, `ipAddress`, `createdAt`.
- [x] **REQ-58-02**: Implement centralized `logSuperAdminAction` utility and wire into all mutating superadmin procedures.
- [x] **REQ-58-03**: Create Tenant Deep Inspector page at `/superadmin/tenants/[id]` displaying member roster with roles, historical deal revenue, invoice stats, storage usage, and recent tenant logs.
- [x] **REQ-58-04**: Build the Audit Logs viewer in `/superadmin/audit` with filterable action timeline, actor badges, date range filter, and formatted JSON metadata modal.
- [x] **REQ-58-05**: Vitest tests for audit log creation, pagination, and tenant inspector aggregations.

### Phase 59: Global Staff Administration & User Access Governance
- [x] **REQ-59-01**: Expand `/superadmin/users` with full global user governance: search and filter across all organizations, role elevation (`SUPER_ADMIN` vs `USER`), and account suspension toggle (`isActive`).
- [x] **REQ-59-02**: Implement administrative password reset and secure staff onboarding flow.
- [x] **REQ-59-03**: Implement session revocation procedure (`revokeUserSessions`) immediately terminating active sessions for suspended or compromised accounts.
- [x] **REQ-59-04**: Update `/superadmin` navigation sidebar with dedicated links for Overview, Tenants, Plans, Features, Integrations, Audit Logs, and Global Users.
- [x] **REQ-59-05**: Comprehensive verification: 100% Vitest test pass rate and clean Next.js production build (`pnpm build`) covering all static and dynamic routes.

---

# Milestone 24: Monetization, Portal & Customer Experience - Requirements

### Phase 68: Tenant Online Invoice Payments
- [x] **REQ-68-01**: AES-256-GCM encrypted tenant gateway credentials (`devcrm_tenant_payment_gateway`) using `ENCRYPTION_KEY`, returning only masked last-4 chars.
- [x] **REQ-68-02**: Tenant Payment Settings UI (`/settings/payments`) gated by `online_invoice_payments` entitlement.
- [x] **REQ-68-03**: Public Invoice "Pay Now" checkout flow (`/public/invoice/[id]`) supporting Razorpay & Stripe with offline bank fallback.
- [x] **REQ-68-04**: Idempotent tenant payment webhook reconciliation (`/api/webhooks/tenant-payments/[provider]/[orgId]`) updating `payments`, `invoices.balanceDue`/`status`, emitting `invoice.paid`, and enqueueing receipt emails.

### Phase 70: Automated Playwright E2E Suite
- [x] **REQ-70-01**: Install `@playwright/test`, configure `playwright.config.ts`, and add `test:e2e` / `test:e2e:ui` scripts.
- [x] **REQ-70-02**: Deterministic E2E DB seed & auth helpers (`e2e/helpers/`).
- [x] **REQ-70-03**: Core E2E specs (`auth-onboarding.spec.ts`, `crm-revenue-flow.spec.ts`, `superadmin-controls.spec.ts`, `security-guards.spec.ts`).
- [x] **REQ-70-04**: CI workflow integration in `.github/workflows/ci.yml`.

### Phase 71: Multi-Currency & Zero-Cost FX Engine
- [x] **REQ-71-01**: Schema updates (`baseCurrency`, `defaultCurrency`, `currency`, `exchangeRate`, `baseCurrencyTotal`, `exchange_rates`).
- [x] **REQ-71-02**: Frankfurter v2 API FX engine (`src/server/finance/fx-engine.ts`) with Redis + PostgreSQL fallback & locked FX math.
- [x] **REQ-71-03**: Organization/client currency UI, Quote/Invoice FX controls, `DocumentViewer`, and base-currency reporting.

---

# Milestone 25: Accounting, Compliance & Data Portability - Requirements

### Phase 72: Accounting, GSTR-1 & Data Portability Exports
- [x] **REQ-72-01**: Optional `hsnSacCode` on `products` & `LineItem`, plus `accounting_reports` feature flag.
- [x] **REQ-72-02**: GSTR-1 classification & export engine (`B2B`, `B2CL`, `B2CS`, `EXP`, `CDNR`, `HSN`), GST Offline JSON, CSV, and Tally Sales Register CSV.
- [x] **REQ-72-03**: `/billing/reports` UI and Owner-only Tenant Data Portability export in `/settings/organization`.

### Phase 73: Commercial Launch Pages, Live Pricing & Launch SEO
- [x] **REQ-73-01**: Flagship `/` landing page and live DB-backed `/pricing` page with Monthly/Annual toggle.
- [x] **REQ-73-02**: Legal & compliance pages (`/privacy`, `/terms`, `/refund`) whitelisted as public routes.
- [x] **REQ-73-03**: `robots.ts`, `sitemap.ts`, and OpenGraph/Twitter/canonical SEO metadata in `layout.tsx`.
- [x] **REQ-73-04**: Playwright E2E coverage for launch pages and `/billing/reports`.
