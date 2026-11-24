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
Enforces idempotency with a composite unique constraint `(gateway, eventId)`:
```typescript
export const paymentWebhookEvents = createTable(
  "payment_webhook_event",
  (d) => ({
    id: d.varchar({ length: 255 }).notNull().primaryKey().$defaultFn(() => crypto.randomUUID()),
    gateway: d.varchar({ length: 50 }).notNull(), // "DODO" | "RAZORPAY"
    eventId: d.varchar({ length: 255 }).notNull(), // provider event ID for idempotency
    eventType: d.varchar({ length: 100 }).notNull(),
    organizationId: d.varchar({ length: 255 }),
    payload: d.text().notNull(), // JSON payload stringified
    processedAt: d.timestamp({ withTimezone: true }).$defaultFn(() => new Date()).notNull(),
    status: d.varchar({ length: 50 }).notNull().default("PROCESSED"),
  }),
  (t) => [
    uniqueIndex("payment_webhook_event_gateway_event_idx").on(t.gateway, t.eventId),
  ]
);
```

---

## 3. Production-Hardening Guarantees

### 3.1 Cookie-Backed Attribution Survival (`devfinity_attr`)
- **Challenge**: Prospects clicking from `/solutions/[feature]/[vertical]` may register via Google OAuth or Email OTP. During OAuth / OTP redirection, external OAuth identity providers drop all incoming query parameters (`?source=seo&feature=...`).
- **Guarantee**: On initial `/register` load (or landing route), capture attribution query parameters and write an `httpOnly`, `SameSite=Lax`, 24-hour TTL cookie (`devfinity_attr`).
- **Lifecycle**:
  1. Set cookie: `devfinity_attr` containing JSON `{ source, feature, vertical, campaign, medium, landingPath }`.
  2. OAuth/OTP redirects proceed freely without URL parameter dependencies.
  3. During `onboarding.completeOnboarding`, server extracts attribution from input params, or falls back to reading `devfinity_attr` from request cookies.
  4. Once persisted to `tenantAttributions`, server immediately clears the cookie (`maxAge: 0`).

### 3.2 Concurrency-Safe Quota Enforcement via PostgreSQL Advisory Locks
- **Challenge**: High-concurrency automated invoice or quote creation calls could concurrently read usage counts below the limit and execute simultaneous inserts, exceeding plan quotas.
- **Guarantee**: Guard `assertTenantQuota(organizationId, resourceKey)` using transaction-scoped PostgreSQL advisory locks:
  ```sql
  SELECT pg_advisory_xact_lock(hashtext('quota:' || $1 || ':' || $2));
  ```
  - Lock scope is strictly per-tenant, per-resource, and transaction-bound.
  - Automatically released when transaction commits or rolls back, ensuring zero deadlock risk while guaranteeing sequential count-and-insert safety.

### 3.3 Raw-Body Webhook Verification & Atomic Deduplication
- **Challenge**: Next.js App Router body parsers that invoke `await request.json()` strip or reformat JSON whitespace, causing cryptographic HMAC-SHA256 signatures to fail. Gateway delivery retries can also produce duplicate billing records.
- **Guarantee**:
  - Read raw body via `const rawBody = await request.text();` before any parsing.
  - Compute signature over `rawBody` using provider secret (`RAZORPAY_WEBHOOK_SECRET` or `DODO_PAYMENTS_WEBHOOK_KEY`).
  - Execute event recording in `paymentWebhookEvents` and subscription tier upgrade in a single atomic Drizzle transaction.
  - If a duplicate event arrives, the composite unique index `(gateway, eventId)` triggers a conflict, allowing the route to return `200 OK { received: true, duplicate: true }` without redundant DB writes.

### 3.4 Immediate Cache & ConfigCat Context Invalidation
- **Challenge**: Tenant subscription tier changes could remain stale in Next.js Server Component caches, leaving ConfigCat flag evaluation users with the old plan tier until session expiration.
- **Guarantee**:
  - Invalidate Next.js cache tags (`revalidateTag(`tenant-subscription:${organizationId}`)`) and paths (`revalidatePath("/dashboard")`) immediately inside the webhook upgrade handler.
  - ConfigCat `User` builder in `src/lib/flags/configcat.ts` queries fresh tenant plan status on demand, ensuring newly upgraded feature flags take effect on the very next request.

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
