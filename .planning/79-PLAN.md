# Phase 79 Plan: Quotation & Invoice Format Builder

## Objective
Provide a 5-mode Quotation & Invoice Format Builder (`/billing/formats`) supporting:
1. Multiple Templates (preset gallery)
2. Drag & Drop Block Editor (`@hello-pangea/dnd`)
3. Header & Footer Image Uploader
4. Custom HTML Editor with `{{variable}}` placeholders
5. Whole-Page Upload & Visual `(x%, y%)` Field Mapping

## Tasks
1. **Schema & Migration (`src/server/db/schema.ts`)**
   - Add `devcrm_document_format` table and apply migration to local dev DB.
2. **Format Engine & Router (`src/lib/document-formats.ts`, `src/server/api/routers/formats.ts`, `src/server/api/root.ts`)**
   - Implement presets, block definitions, HTML variable renderer, and tenant-scoped `formatsRouter`.
3. **5-Mode Studio UI & Navigation (`src/app/billing/formats/page.tsx`, `src/app/settings/layout.tsx`, `src/components/layout/dashboard-layout.tsx`)**
   - Build interactive studio with live A4 preview and add sidebar/settings links.
4. **Verification (`src/server/api/__tests__/formats.test.ts`)**
   - Run Biome, `pnpm tsc --noEmit`, `pnpm vitest run`, and push to `origin/dev`.
