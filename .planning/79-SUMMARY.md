# Phase 79 Summary: Quotation & Invoice Format Builder

## Implemented Changes
1. **Database Schema & Migration (`src/server/db/schema.ts`, `drizzle/0021_phase79_document_formats.sql`)**
   - Added `devcrm_document_format` table (`documentFormats`) and applied migration to local Development DB.
2. **Format Engine & tRPC Router (`src/lib/document-formats.ts`, `src/server/api/routers/formats.ts`, `src/server/api/root.ts`)**
   - Added 5 template presets, default drag-and-drop blocks, `{{variable}}` catalog, and safe `renderFormatHtml` renderer.
   - Added `formatsRouter` (`list`, `getDefault`, `upsert`, `setDefault`, `delete`).
3. **5-Mode Format Builder UI (`src/app/billing/formats/page.tsx`)**
   - Built interactive studio supporting Templates, Drag & Drop blocks (`@hello-pangea/dnd`), Header/Footer image uploads, HTML Editor with variable chips, and Whole-Page Upload with click-to-pin `(x%, y%)` field mapping + live A4 preview.
   - Linked in `DashboardLayout` sidebar and `SettingsLayout`.
4. **Tests (`src/server/api/__tests__/formats.test.ts`)**
   - Added unit tests for HTML rendering/escaping and `formatsRouter.upsert` default-setting transaction.

## Verification
- `pnpm biome check --write --diagnostic-level=error ...`: Passed
- `pnpm tsc --noEmit`: Passed (0 errors)
- `pnpm vitest run`: Passed (53 test files, 242 tests)
