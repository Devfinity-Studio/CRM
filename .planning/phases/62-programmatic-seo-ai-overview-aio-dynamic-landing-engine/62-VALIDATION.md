---
phase: "62"
slug: "programmatic-seo-ai-overview-aio-dynamic-landing-engine"
status: draft
nyquist_compliant: true
wave_0_complete: true
created: "2026-11-24"
---

# Phase 62 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 5.1 |
| **Config file** | `vitest.config.ts` |
| **Quick run command** | `pnpm vitest run src/lib/seo` |
| **Full suite command** | `pnpm test` |
| **Typecheck command** | `pnpm tsc --noEmit` |
| **Build verification** | `pnpm build` |
| **Estimated runtime** | ~10 seconds |

---

## Sampling Rate

- **After every task commit:** Run `pnpm vitest run src/lib/seo`
- **After every plan wave:** Run `pnpm test` and `pnpm tsc --noEmit`
- **Before completion:** Full suite green and `pnpm build` clean across all generated static and dynamic routes
- **Max feedback latency:** 15 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 62-01-01 | 01 | 1 | REQ-62-01 | T-62-01 | Validates features x verticals matrix generation | unit | `pnpm vitest run src/lib/seo/__tests__/solutions-data.test.ts` | ❌ W0 | ⬜ pending |
| 62-01-02 | 01 | 1 | REQ-62-01 | T-62-02 | Disabled features excluded from static params | unit | `pnpm vitest run src/lib/seo/__tests__/solutions-data.test.ts` | ❌ W0 | ⬜ pending |
| 62-02-01 | 02 | 2 | REQ-62-02 | T-62-03 | Validates schema.org JSON-LD @graph structure | unit | `pnpm vitest run src/lib/seo/__tests__/json-ld.test.ts` | ❌ W0 | ⬜ pending |
| 62-02-02 | 02 | 2 | REQ-62-03 | T-62-04 | Validates sitemap and robots crawler rules | unit | `pnpm vitest run src/lib/seo/__tests__/sitemap.test.ts` | ❌ W0 | ⬜ pending |
| 62-03-01 | 03 | 3 | REQ-62-03 | T-62-05 | Metadata generator produces canonical URLs & OG | unit | `pnpm vitest run src/lib/seo/__tests__/metadata.test.ts` | ❌ W0 | ⬜ pending |
| 62-03-02 | 03 | 3 | REQ-62-04 | T-62-06 | Attribution parser handles source, feature, vertical | unit | `pnpm vitest run src/lib/seo/__tests__/attribution.test.ts` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Existing test infrastructure (Vitest) is active. Phase 62 introduces automated tests in `src/lib/seo/__tests__/`:
- `src/lib/seo/__tests__/solutions-data.test.ts`
- `src/lib/seo/__tests__/json-ld.test.ts`
- `src/lib/seo/__tests__/sitemap.test.ts`
- `src/lib/seo/__tests__/metadata.test.ts`
- `src/lib/seo/__tests__/attribution.test.ts`

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Rich Results Test | REQ-62-02 | External Google tool | Copy rendered HTML to Google Rich Results Test to verify SoftwareApplication, FAQPage, and BreadcrumbList preview |
| Social Card preview | REQ-62-03 | Visual card render | Open `/solutions/invoicing/tech-agencies/opengraph-image` in browser and inspect rendered 1200x630 card |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 15s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-11-24
