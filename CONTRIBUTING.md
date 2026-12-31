# Contributing to DevCRM

Thank you for contributing to DevCRM by Devfinity Studio.

## Branch & Release Workflow

- **`dev`**: Active development branch. All feature work, bug fixes, and schema migrations start here.
- **`prod`**: Production branch deployed to `crm.devfinity.net`. Merge `dev` into `prod` only after all local checks pass.

## Local Development

1. Install dependencies using `pnpm`:
   ```bash
   pnpm install
   ```
2. Configure `.env` from `.env.example` (keep local `.env` pointing to your development Neon branch).
3. Apply Drizzle migrations:
   ```bash
   pnpm db:migrate
   ```
4. Start the local dev server:
   ```bash
   pnpm dev
   ```

## Database Schema Changes

- Edit `src/server/db/schema.ts` and generate migrations with:
  ```bash
  pnpm drizzle-kit generate
  ```
- Do not write ad-hoc SQL migration scripts outside `drizzle/`.

## Quality Gates

Before committing or merging to `prod`, all four checks must pass with zero errors:

```bash
pnpm biome check
pnpm tsc --noEmit
pnpm vitest run
pnpm build
```
