# Phase 63 Technical Research: Self-Serve Tenant Onboarding, Attribution & Dynamic Quota Gating

## Executive Summary
Phase 63 connects the programmatic SEO and acquisition funnel (Phase 62) and ConfigCat dynamic feature registry (Phase 61) into an automated self-serve conversion pipeline. Prospects landing on solution pages (`/solutions/[feature]/[vertical]`) with attribution parameters can register, instantly provision an isolated tenant workspace, receive sample starter data tailored to their industry vertical, be automatically assigned a default Free/Trial subscription tier, and land directly inside their requested feature module (`/dashboard/[feature]`). As tenant usage scales, a centralized Plan & Quota Entitlement Engine enforces resource thresholds with frictionless upgrade prompts powered by dual payment gateways (Dodo Payments for global transactions and Razorpay for domestic INR payments).

---

## 1. Architectural Baseline & Existing Patterns

### 1.1 Better Auth & Multi-Tenant Session Context
- Existing tenant isolation derives strictly from `ctx.session.user.id` and active `ctx.session.user.organizationId` (or active membership in `organizationMembers`).
- Onboarding currently flows through `onboarding.completeOnboarding` in `src/server/api/routers/onboarding.ts`, which creates an `organizations` row, assigns the user role `OWNER` in `organizationMembers`, and sets `users.onboardingComplete = true`.
- **Gap**: Attribution query parameters (`source=seo`, `feature=invoicing`, `vertical=tech-agencies`) captured on the landing page are passed to `/register` but not persisted upon workspace creation. Furthermore, no starter records (client, quotes/invoices) are seeded, and no default entry is inserted into `subscriptions`.

### 1.2 Feature Cascade & Quota Hierarchy
- Phase 61 established the 3-tier feature flag resolution cascade in `src/lib/features/registry.ts`:
  1. ConfigCat Flag (`feature_<key>_enabled`) with tenant targeting user (`identifier: tenantId`, `custom: { plan, email }`).
  2. Tenant DB Override in `tenantOverrides.featureOverrides`.
  3. Registry default (`defaultEnabled`).
- **Phase 63 Extension**: Extend this cascade to numeric resource quotas:
  1. SuperAdmin Tenant Override in `tenantOverrides.quotaOverrides` (e.g. `{ maxEmployees: 20, monthlyInvoices: 500 }`).
  2. Plan Tier Quota from `subscriptionPlans` (e.g. `Free`: 3 employees, 10 invoices/mo; `Pro`: 15 employees, 200 invoices/mo; `Enterprise`: unlimited).
  3. System default fallbacks in `src/config/plans.ts`.

### 1.3 Dual Payment Gateway Architecture
- **Global / International**: Dodo Payments (Merchant of Record) via `dodopayments` SDK, `DODO_PAYMENTS_API_KEY`, and webhook verification with `DODO_PAYMENTS_WEBHOOK_KEY`.
- **Domestic India (INR)**: Razorpay integration using `razorpay` Node SDK, order/subscription generation with `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`, and HMAC-SHA256 signature verification with `RAZORPAY_WEBHOOK_SECRET`.
- **Standing Environment Rule**: Any new environment variables (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) must be added to `.env`, `.env.example`, `.env.production.example`, and validated in `src/env.js`.

---

## 2. Database Schema Extensions (PostgreSQL via Drizzle)

### 2.1 Tenant Acquisition Attribution Table (`tenant_attributions`)
Stores campaign attribution and acquisition origin per tenant organization:
```typescript
export const tenantAttributions = createTable("tenant_attribution", (d) => ({
  id: d.varchar({ length: 255 }).notNull().primaryKey().$defaultFn(() => crypto.randomUUID()),
  organizationId: d.varchar({ length: 255 }).notNull().unique().references(() => organizations.id, { onDelete: "cascade" }),
  source: d.varchar({ length: 100 }).notNull().default("direct"),
  feature: d.varchar({ length: 100 }),
  vertical: d.varchar({ length: 100 }),
  campaign: d.varchar({ length: 100 }),
  medium: d.varchar({ length: 100 }),
  referrer: d.text(),
  landingPath: d.text(),
  createdAt: d.timestamp({ withTimezone: true }).$defaultFn(() => new Date()).notNull(),
}));
```

### 2.2 Payment Gateway Transactions & Subscriptions Audit Table (`payment_webhook_events`)
Enforces idempotency for dual gateway webhook event deliveries:
```typescript
export const paymentWebhookEvents = createTable("payment_webhook_event", (d) => ({
  id: d.varchar({ length: 255 }).notNull().primaryKey().$defaultFn(() => crypto.randomUUID()),
  gateway: d.varchar({ length: 50 }).notNull(), // "DODO" | "RAZORPAY"
  eventId: d.varchar({ length: 255 }).notNull().unique(), // provider event ID for idempotency
  eventType: d.varchar({ length: 100 }).notNull(),
  organizationId: d.varchar({ length: 255 }),
  payload: d.text().notNull(), // JSON payload stringified
  processedAt: d.timestamp({ withTimezone: true }).$defaultFn(() => new Date()).notNull(),
  status: d.varchar({ length: 50 }).notNull().default("PROCESSED"),
}));
```

---

## 3. Plan & Quota Entitlements Matrix

| Resource Key | Free Tier | Pro Tier ($29/mo or ₹2,499/mo) | Enterprise Tier ($99/mo or ₹7,999/mo) |
| :--- | :--- | :--- | :--- |
| `maxEmployees` | 3 members | 15 members | Unlimited (-1) |
| `monthlyInvoices` | 10 invoices/mo | 250 invoices/mo | Unlimited (-1) |
| `monthlyQuotes` | 10 quotes/mo | 250 quotes/mo | Unlimited (-1) |
| `maxContacts` | 100 contacts | 2,500 contacts | 25,000 contacts |
| `customDomain` | ❌ Disabled | ✅ Enabled | ✅ Enabled |
| `apiAccess` | ❌ Disabled | ✅ Enabled | ✅ Enabled |
| `advancedAutomations` | ❌ Disabled | ✅ Enabled | ✅ Enabled |

---

## 4. Key Workflows & Component Contracts

### 4.1 Onboarding & Starter Seeding Flow
1. User registers via `/register` (persisting attribution via query params or `sessionStorage`).
2. User completes onboarding wizard or one-click workspace setup.
3. Server executes in an atomic transaction:
   - Insert `organizations`
   - Insert `organizationMembers` with role `OWNER`
   - Insert `tenantAttributions`
   - Insert `subscriptions` with default Free plan (`status: ACTIVE`, period: 30 days)
   - Seed starter records: 1 sample company/contact ("Acme Studios"), 1 starter invoice/quote tagged to the vertical (e.g. "Brand Identity Retainer")
   - Return `{ organizationId, redirectUrl: featureKey ? `/dashboard/${featureKey}` : "/dashboard" }`.

### 4.2 Quota Enforcement API & Guard
```typescript
export async function assertTenantQuota(
  db: Database,
  organizationId: string,
  resource: QuotaResourceKey
): Promise<{ allowed: boolean; current: number; limit: number; remaining: number }>
```
Client Guard:
```tsx
<QuotaGuard resource="monthlyInvoices" currentCount={invoicesThisMonth}>
  <CreateInvoiceButton />
</QuotaGuard>
```
When `currentCount >= limit`, `<QuotaGuard>` renders a styled banner or opens an `<UpgradePlanModal />`.

### 4.3 SuperAdmin Growth & Attribution Dashboard Widget
Procedure: `superadmin.getAttributionMetrics`:
- Aggregates tenant registrations by `feature` and `vertical`.
- Computes Free-to-Paid conversion percentages.
- Visualized in `/superadmin` with bar matrices and conversion funnels.
