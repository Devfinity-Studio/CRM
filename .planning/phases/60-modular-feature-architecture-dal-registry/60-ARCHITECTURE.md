# Phase 60: Modular Feature Architecture, Data Access Layer & Dynamic Registry

## Executive Overview
Phase 60 establishes a clean, decoupled baseline for DevCRM. It transforms scattered database calls, coupled route components, and hardcoded views into an enterprise-ready architecture that enforces tenant isolation, enables dynamic code-splitting, provides a central feature registry, and isolates static branding from mutable CMS content.

---

## 1. Architectural Layers & Boundaries

```
┌─────────────────────────────────────────────────────────────┐
│                      Client Layer                           │
│  - Landing Page (`src/app/page.tsx`) driven by CMS config   │
│  - Dynamic Views (`/deals`, `/clients`) via `next/dynamic`  │
│  - Responsive Navigation driven by Central Feature Registry │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                 Feature & Module Boundaries                 │
│  - `src/features/<module>/`: Self-contained business views  │
│  - `src/lib/features/registry.ts`: Central Feature Metadata │
│  - `src/config/`: Brand Constants & CMS Content Blocks       │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│              Server Data Access Layer (DAL)                 │
│  - `src/server/dal/tenancy.ts`: Session resolution & RBAC   │
│  - `src/server/dal/crm.ts`: Scoped contacts/companies & PII │
│  - `src/server/dal/deals.ts`: Scoped pipelines & stages     │
│  - `src/server/dal/billing.ts`: Scoped invoices & quotes    │
│  - `src/server/dal/automations.ts`: Scoped rules & logs     │
│  - `src/server/dal/members.ts`: Staff & role assertions     │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│             Database & Multi-Tenant Isolation               │
│  - Lakebase Postgres (Neon) with encrypted sensitive PII    │
│  - `organizationId` enforced on every tenant query          │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. Server Data Access Layer (DAL)

Located in `src/server/dal/`:
- **`tenancy.ts`**:
  - `resolveTenantSession(ctx)`: Resolves authenticated session and guarantees non-empty `organizationId`. Supports SuperAdmin overrides while blocking unauthorized cross-tenant leakage.
  - `assertTenantRole(ctx, allowedRoles)`: Enforces role permissions (`ADMIN`, `STAFF`, `MANAGER`, etc.).
  - `assertTenantAdmin(ctx)`: Strict check ensuring the caller holds administrative privileges in the tenant.
- **`crm.ts`**:
  - `getCompaniesForTenant(db, organizationId, options)`: Returns tenant-scoped companies with search and pagination.
  - `getCompanyById(db, organizationId, companyId)`: Guarantees company exists and belongs to the caller's tenant.
  - `getContactsForTenant(db, organizationId, options)`: Transparently decrypts PII and applies Aadhaar/PAN/Passport masking based on permission level.
  - `getContactById(db, organizationId, contactId, includeSensitive)`: Fetches single contact with masked or unmasked sensitive PII.
- **`deals.ts`**:
  - `getPipelinesForTenant(db, organizationId)`: Scoped pipelines with nested stages.
  - `getDealsForTenant(db, organizationId, options)`: Scoped deal opportunities with filtering by stage, pipeline, company, or search.
  - `getDealById(db, organizationId, dealId)`: Scoped single deal retrieval with full stage and company metadata.
- **`billing.ts`**:
  - `getInvoicesForTenant`, `getInvoiceById`: Scoped invoice ledger queries with itemized line items and payments.
  - `getQuotesForTenant`, `getQuoteById`: Scoped quote queries.
  - `getProductsForTenant`, `getClientSubscriptionsForTenant`: Scoped catalog and recurring subscription queries.
- **`automations.ts`**:
  - `getAutomationRulesForTenant`, `getAutomationRuleById`, `getAutomationLogsForTenant`: Scoped workflow rules and audit logs.
- **`members.ts`**:
  - `getTenantMembers(db, organizationId)`: Retrieves tenant users and assignments.
  - `assertUserInTenant(db, organizationId, userId)`: Prevents operating on employees from other tenants.

---

## 3. Central Feature Registry

Located in `src/lib/features/registry.ts`:
- **Feature Schema**:
  ```typescript
  export interface FeatureDefinition {
    key: FeatureKey;
    name: string;
    description: string;
    category: "sales" | "billing" | "operations" | "marketing" | "admin";
    route: string;
    defaultEnabled: boolean;
    allowedRoles?: readonly TenantRole[];
  }
  ```
- **Registered Features**:
  1. `deals_pipeline` (`/deals`)
  2. `deals_forecasting` (`/deals/forecast`)
  3. `clients_crm` (`/clients`)
  4. `invoicing_retainers` (`/billing/invoices`)
  5. `quotes_proposals` (`/billing/quotes`)
  6. `client_statements` (`/billing/statements`)
  7. `client_subscriptions` (`/billing/subscriptions`)
  8. `inventory_products` (`/inventory/products`)
  9. `automations_engine` (`/automations`)
  10. `marketing_ads` (`/marketing/ads`)
  11. `api_webhooks` (`/settings/webhooks`)
  12. `tenant_members` (`/dashboard/admin/members`)

- **Resolution APIs**:
  - `getAllFeatures()`: Returns array of all platform features.
  - `getFeature(key)`: Returns specific definition.
  - `getFeaturesByCategory(category)`: Grouped lookups.
  - `isFeatureAvailable(key, context)`: Evaluates plan entitlements, tenant overrides, and user roles.
  - `getAccessibleNavItems(context)`: Generates dynamic navigation tailored to user's permissions and active features.

---

## 4. Decoupled Feature Modules

Existing monolithic and scattered views have been isolated into self-contained feature packages under `src/features/`:
- `src/features/deals/`: `DealsBoardView.tsx`, Kanban pipeline controls, and barrel exports.
- `src/features/clients/`: `ClientsListView.tsx`, client tables, filter controls, and barrel exports.
- `src/features/billing/`: Ledger views, statement generation dialogs, and state machine hooks.
- `src/features/automations/`: Event bus dispatch and rule trigger engines.
- `src/features/inventory/`: Catalog and stock reservation logic.
- `src/features/marketing/`: Ad network attribution and lead capture hooks.

### Dynamic Code-Splitting
Client-side routes dynamically import feature modules using `next/dynamic` with skeleton loading states:
- `/deals` dynamically imports `~/features/deals/DealsBoardView` with `ssr: false` and `DealsSkeleton`.
- `/clients` dynamically imports `~/features/clients/ClientsListView` with `ssr: false` and `ClientsSkeleton`.

---

## 5. CMS & Content Configuration Layer

Static brand identity has been cleanly decoupled from mutable CMS and marketing content:
- `src/config/brand.ts`: Static immutable identity markers (`BRAND_NAME`, `COMPANY_NAME`, `TAGLINE`, `LOGO_ASSETS`, `SUPPORT_EMAIL`, `COPYRIGHT_TEXT`).
- `src/config/content.ts`: Mutable CMS content (`CMS_CONTENT`) controlling:
  - Hero section copy, headlines, highlights, trust badges, and CTA routes.
  - Platform capabilities showcase cards, icons, descriptions, and color variants.
  - Announcement banner state (`isEnabled`, `badge`, `message`, `link`).
- `src/app/page.tsx`: Landing page consumes pure data contracts from `src/config/`, allowing zero-code copy updates and future headless CMS connectivity.

---

## 6. Guide: Connecting Remote Feature Flags (ConfigCat / Unleash)

When ready to wire remote feature flags into DevCRM, follow this pattern:

### Step 1: Install SDK
```bash
pnpm add configcat-node # or @unleash/nextjs / unleash-client
```

### Step 2: Create Remote Evaluator Adapter
In `src/lib/features/remote-evaluator.ts`:
```typescript
import * as configcat from "configcat-node";
import { type FeatureKey, FEATURE_REGISTRY } from "./registry";

const client = configcat.getClient(
  process.env.CONFIGCAT_SDK_KEY!,
  configcat.PollingMode.AutoPoll,
  { pollIntervalSeconds: 60 }
);

export async function evaluateRemoteFeatureFlag(
  key: FeatureKey,
  tenantContext: { organizationId: string; userRole?: string; planCode?: string }
): Promise<boolean> {
  const fallback = FEATURE_REGISTRY[key]?.defaultEnabled ?? false;
  try {
    const user = new configcat.User(
      tenantContext.organizationId,
      undefined,
      undefined,
      {
        Role: tenantContext.userRole,
        Plan: tenantContext.planCode,
      }
    );
    return await client.getValueAsync(key, fallback, user);
  } catch (error) {
    console.warn(`[FeatureFlag] Fallback to local default for ${key}:`, error);
    return fallback;
  }
}
```

### Step 3: Connect to `isFeatureAvailable`
Update `src/lib/features/registry.ts`:
```typescript
// Replace local evaluation with remote evaluator or hook it into tRPC middleware
export async function isFeatureAvailableAsync(
  key: FeatureKey,
  context: { organizationId: string; userRole?: TenantRole; planCode?: string }
): Promise<boolean> {
  const isEnabledRemotely = await evaluateRemoteFeatureFlag(key, context);
  if (!isEnabledRemotely) return false;
  return isFeatureAvailable(key, context);
}
```

This ensures feature flags can be toggled per tenant, plan, or user in real-time from the ConfigCat or Unleash dashboard without restarting the server or breaking TypeScript type safety.
