---
phase: "61"
slug: "configcat-feature-flags-tenant-remote-content-layer"
status: draft
nyquist_compliant: true
wave_0_complete: true
created: "2026-11-24"
---

# Phase 61 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 5.1 |
| **Config file** | `vitest.config.ts` |
| **Quick run command** | `pnpm vitest run src/lib/flags src/lib/features src/components/features` |
| **Full suite command** | `pnpm test` |
| **Estimated runtime** | ~10 seconds |

---

## Sampling Rate

- **After every task commit:** Run `pnpm vitest run src/lib/flags src/lib/features`
- **After every plan wave:** Run `pnpm test` and `pnpm tsc --noEmit`
- **Before completion:** Full suite green and `pnpm build` clean across all 58 routes
- **Max feedback latency:** 15 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 61-01-01 | 01 | 1 | REQ-61-01 | T-61-01 | SDK key kept server-side, fallback on offline | unit | `pnpm vitest run src/lib/flags/__tests__/configcat.test.ts` | ❌ W0 | ⬜ pending |
| 61-01-02 | 01 | 1 | REQ-61-01 | T-61-02 | User object passes tenantId and metadata | unit | `pnpm vitest run src/lib/flags/__tests__/configcat.test.ts` | ❌ W0 | ⬜ pending |
| 61-02-01 | 02 | 2 | REQ-61-02 | T-61-03 | 3-tier cascade (ConfigCat -> DB -> Registry Default) | integration | `pnpm vitest run src/lib/features/__tests__/cascade.test.ts` | ❌ W0 | ⬜ pending |
| 61-02-02 | 02 | 2 | REQ-61-02 | T-61-04 | FeatureGate & requireFeature route guard | component/unit | `pnpm vitest run src/components/features/__tests__/feature-gate.test.tsx` | ❌ W0 | ⬜ pending |
| 61-03-01 | 03 | 3 | REQ-61-03 | T-61-05 | Remote banner and CMS dynamic config | integration | `pnpm vitest run src/config/__tests__/remote-content.test.ts` | ❌ W0 | ⬜ pending |
| 61-03-02 | 03 | 3 | REQ-61-04 | T-61-06 | SuperAdmin feature visibility debug helper | integration | `pnpm vitest run src/server/api/__tests__/superadmin-features.test.ts` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Existing test infrastructure (Vitest) is configured and active. Phase 61 adds test files for new modules:
- `src/lib/flags/__tests__/configcat.test.ts`
- `src/lib/features/__tests__/cascade.test.ts`
- `src/components/features/__tests__/feature-gate.test.tsx`
- `src/config/__tests__/remote-content.test.ts`

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Visual display of live announcement banner in browser | REQ-61-03 | Visual layout & styling | Open localhost:3000, verify announcement banner renders above header |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 15s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-11-24
