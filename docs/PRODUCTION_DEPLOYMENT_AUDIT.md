# Production Deployment Audit

**Date:** 2026-12-04  
**Phase:** A — repository deployment configuration inspection  
**Deployment boundary:** No Vercel project was inspected or deployed; no production environment was changed.

## Repository evidence

- `package.json` build script is `prisma generate && next build`; install lifecycle also runs Prisma generation.
- `next.config.mjs` has a deployment ID passthrough and a Next.js experimental setting; no `vercel.json` was found.
- GitHub Actions includes an Ubuntu build job (install, lint, type check, Prisma validate, build) and a Windows offline test job. The workflows were not run in Phase A.
- A separate workflow creates/deletes Neon branches for qualifying pull requests using configured repository variables/secrets. It was not executed and must be reviewed against the explicit branch-creation approval rule.
- `.env.example` lists required/optional environment variable names. Secret values were not read. No evidence here establishes actual Vercel production/preview variable separation.
- `src/app/dashboard-fixture` is environment-gated in source; deployment configuration must ensure the enable flag is absent or disabled in production.

## Required deployment evidence

Before staging: confirm Vercel build/install/runtime settings; preview/production environment separation; server-only secret placement; Node/runtime support for Prisma and parsers; database URL identity without exposing values; migration ownership; function duration/body limits; monitoring and rollback plan; and route health behavior. Verify the CI Neon workflow is intentionally authorized and scoped. Production deploy remains separately gated.

**Status:** Not ready for staging evidence. No deployment, preview, or production settings were changed.
