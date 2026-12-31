# Security Policy

## Multi-Tenant Isolation & Data Protection

DevCRM (`crm.devfinity.net`) enforces strict organization-level isolation across all tenant-scoped operations:

- **Tenant Scoping:** Every tenant-scoped tRPC procedure resolves the active `organizationId` server-side via `resolveTenantContext` / `tenantProcedure` and filters PostgreSQL queries by `organizationId`. Client-supplied tenant identifiers are never trusted without membership verification.
- **Encryption at Rest:** Tenant payment gateway secrets (Razorpay / Stripe) and sensitive PII fields are encrypted with AES-256-GCM (`src/server/security/encryption.ts`) using `ENCRYPTION_KEY`.
- **Webhook Security & Idempotency:** Incoming webhooks (`/api/webhooks/dodo`, `/api/webhooks/razorpay`, `/api/webhooks/tenant-payments/[provider]/[orgId]`) verify raw-body HMAC signatures and claim event IDs atomically in `paymentWebhookEvents` before processing.
- **Cron & Internal Endpoints:** Automated cron routes verify `CRON_SECRET` via `crypto.timingSafeEqual`.
- **Rate Limiting & Maintenance Mode:** Edge-compatible sliding-window rate limiting and maintenance mode enforcement run in `src/middleware.ts` backed by Upstash Redis.

## Reporting a Vulnerability

If you discover a security vulnerability, please report it responsibly to **support@devfinity.net** with reproduction details. Do not open public GitHub issues for unpatched security vulnerabilities.
