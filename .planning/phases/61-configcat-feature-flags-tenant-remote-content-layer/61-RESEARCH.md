# Phase 61: ConfigCat Feature Flags & Tenant Remote Content Layer — Research

## 1. Technical Domain & Package Architecture

### Package Selection: Modern Unified SDK (`@configcat/sdk`)
ConfigCat has deprecated legacy packages like `configcat-js-ssr`. In modern Next.js 15 (App Router), the official unified package `@configcat/sdk` provides modular subpath imports:
- **Server-Side (`node`)**: `import * as configcat from "@configcat/sdk/node";`
  - Used in Server Components (`app/**/page.tsx`), Route Handlers (`app/api/**/route.ts`), tRPC routers, and server actions.
  - Keeps the SDK key (`CONFIGCAT_SDK_KEY`) strictly server-side, preventing leakage to browser clients.
- **Client-Side (`browser`)**: For Client Components (`"use client"`), flags can be evaluated on the server and passed via props or hydration context, avoiding layout shift and client bundle bloat.

### Polling Mode & Serverless Resilience
Next.js running on Vercel or Node.js server environments can freeze or experience background timer throttling.
- **AutoPoll vs LazyLoad**:
  - `PollingMode.AutoPoll` with a polling interval (e.g. 60s) works well in long-running Node processes, but can trigger background timer warnings in serverless environments.
  - `PollingMode.LazyLoad` with `cacheTimeToLiveSeconds: 60` or `AutoPoll` with `maxInitWaitTimeSeconds: 5` ensures that if ConfigCat servers are unreachable or `CONFIGCAT_SDK_KEY` is omitted, requests do not stall or hang.
- **Offline / Missing Key Fallback**:
  - If `CONFIGCAT_SDK_KEY` is not configured in `.env`, the client enters a fallback mode returning the local registry's `defaultEnabled` values without throwing runtime exceptions.

---

## 2. Multi-Tenant User Targeting Model

ConfigCat supports targeted rollouts and percentage splits via its `User` object:
```typescript
interface TenantTargetingContext {
  organizationId: string;
  userId?: string;
  userEmail?: string;
  userRole?: string;
  planCode?: string;
}

// ConfigCat User representation:
const configCatUser = {
  identifier: context.organizationId, // Primary targeting identifier is tenantId
  email: context.userEmail,
  custom: {
    tenantId: context.organizationId,
    role: context.userRole ?? "MEMBER",
    plan: context.planCode ?? "FREE",
    environment: process.env.NODE_ENV ?? "development",
  },
};
```

This enables ConfigCat targeting rules such as:
- Turn ON feature for specific `tenantId` (pilot/beta tenants).
- Turn ON feature for all tenants on the `ENTERPRISE` plan.
- Percentage rollouts keyed by `tenantId` (consistent experience across all users in the same organization).

---

## 3. Hierarchical Feature Flag Evaluation Cascade

Every registered feature key (e.g., `deals_pipeline`, `invoicing_retainers`, `marketing_ads`) resolves its active state through a 3-tier cascade:

```
┌────────────────────────────────────────────────────────┐
│ 1. ConfigCat Remote Flag (`feature_<key>_enabled`)     │
│    - Evaluated with tenant User targeting              │
│    - If SDK unavailable/flag not found -> Tier 2      │
└───────────────────────────┬────────────────────────────┘
                            │ (fallback)
                            ▼
┌────────────────────────────────────────────────────────┐
│ 2. PostgreSQL Tenant Override (`devcrm_tenant_override`)│
│    - Checked via DB query if present                   │
│    - If no override row exists -> Tier 3               │
└───────────────────────────┬────────────────────────────┘
                            │ (fallback)
                            ▼
┌────────────────────────────────────────────────────────┐
│ 3. Feature Registry Default (`defaultEnabled`)         │
│    - Static fallback defined in registry.ts            │
└────────────────────────────────────────────────────────┘
```

---

## 4. Route Guard & `<FeatureGate />` Patterns

### Server-Side Route Guard (`requireFeature`)
For Next.js Server Components and layout wrappers:
```typescript
export async function requireFeature(
  featureKey: FeatureKey,
  organizationId: string,
  redirectTo = "/dashboard"
) {
  const isEnabled = await isFeatureActive(featureKey, { organizationId });
  if (!isEnabled) {
    redirect(redirectTo);
  }
}
```

### Client-Side Component Guard (`<FeatureGate />`)
For conditionally rendering buttons, tabs, or panels:
```tsx
interface FeatureGateProps {
  feature: FeatureKey;
  children: React.ReactNode;
  fallback?: React.ReactNode;
  activeFeatures?: readonly FeatureKey[]; // When passed from server/context
}
```

---

## 5. Dynamic Remote Content & Banner Layer

ConfigCat settings can store JSON or string payloads in addition to boolean flags.
- **Setting Key**: `remote_banner_config`
- **Schema (`RemoteBannerConfig`)**:
  ```typescript
  export interface RemoteBannerConfig {
    isEnabled: boolean;
    badge: string;
    message: string;
    variant: "info" | "warning" | "success" | "primary";
    targetAudience?: "all" | "authenticated" | "public";
    link?: {
      label: string;
      href: string;
    };
  }
  ```
- If ConfigCat provides `remote_banner_config`, the app merges it over `CMS_CONTENT.announcement` from `src/config/content.ts`, allowing instant marketing or incident banners across all tenants without redeployment.

---

## 6. Developer Admin / Debug Visibility

In `/superadmin/features` or a dedicated debug card:
- SuperAdmins can view the live resolved flag state for any selected tenant.
- Shows whether the value came from `CONFIGCAT`, `TENANT_OVERRIDE`, or `REGISTRY_DEFAULT`.

---

## 7. Environment Variables & Rules Compliance

Per `.agents/rules/env-variables.md`:
1. `CONFIGCAT_SDK_KEY`: Added to `.env` with development placeholder or active key.
2. `CONFIGCAT_SDK_KEY`: Added to `.env.example` and `.env.production.example`.
3. Added to `src/env.js` as optional string on server schema so build passes even when unconfigured.

---

## 8. Validation Architecture

- **Automated Unit Tests**:
  - `src/lib/flags/__tests__/configcat.test.ts`: Flag client initialization, fallback behavior when key is missing, user targeting payload generation.
  - `src/lib/features/__tests__/cascade.test.ts`: 3-tier cascade resolution (ConfigCat -> DB Override -> Registry Default).
  - `src/components/features/__tests__/feature-gate.test.tsx`: `<FeatureGate />` rendering when enabled vs disabled.
- **Typecheck & Build**:
  - `pnpm tsc --noEmit`
  - `pnpm test` (all 26+ test suites)
  - `pnpm build` (all 58 routes compile cleanly)
