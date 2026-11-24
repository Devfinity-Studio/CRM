# Environment Variables Management

The user has explicitly requested to always add environment variables to the `.env` file whenever adding or configuring anything that requires an environment variable.

## Instructions
- Whenever adding, modifying, or integrating a service, tool, API, or feature that uses an environment variable:
  - Add the variable with a functional value, local default, or development placeholder directly to `.env`.
  - Also update `.env.example` (and `.env.production.example` where applicable) so team members and CI/CD pipelines have the reference schema.
  - If the project uses schema validation (such as `src/env.js`), ensure the variable is defined and typed in both the server/client schema and `runtimeEnv` mapping.
  - Never leave new environment variables undocumented or missing from `.env`.
