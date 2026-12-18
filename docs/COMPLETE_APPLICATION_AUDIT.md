# Complete Application Audit

**Date:** 2026-12-04  
**Phase:** A — source and repository inventory  
**Verification boundary:** Static local review only; no external systems were contacted.

> **Historical snapshot (2026-12-04):** This inventory predates the GitHub and LinkedIn module retirement. Its route counts, dependency list, and module inventory are not current. See [the current integration retirement and compatibility audit](EXTERNAL_INTEGRATION_RETIREMENT.md).

## Application shape

The app is organized as a Next.js App Router application under `src/app`, with shared UI in `src/components`, server-side business and integration services in `src/lib`, a Prisma schema and migrations in `prisma`, browser/API/local/integration specs in `tests`, and GitHub Actions under `.github/workflows`.

The current tree contains 37 page routes and 75 API route handlers. Existing audit documents report a broad feature set: public landing and account pages; onboarding; dashboard and analytics; career, skill, roadmap, project and resume modules; aptitude and interview practice; mentor; GitHub/LinkedIn; jobs/applications; portfolio; placement tracking; notifications; and settings.

## Architecture observations

- `package.json` identifies Next.js 16.4.6, React 19.3.1, TypeScript, Tailwind, Prisma 5.22, Neon Auth, Playwright, Gemini-related services, GitHub API code, and S3 SDK dependencies.
- `src/proxy.ts` delegates dashboard/onboarding session checks to Neon Auth middleware. API handlers generally resolve the user independently; source inventory found 74 of 75 route handlers reference `getCurrentUser`, with the auth catch-all expected to delegate to provider handlers.
- `src/lib/auth-server.ts` links Neon Auth identities to application users and student profiles; it creates a profile on first identity sync and requires verified email when linking an existing email account.
- `src/lib/prisma.ts` holds a process-global Prisma client and enables query/warn/error logging in development.
- The Prisma schema and local migration tree have changed in the current worktree. Five new Career Intelligence/Module 3 migrations are untracked. Their presence does not indicate application to any database.
- The local dashboard fixture route uses an environment gate and returns 404 unless explicitly enabled. Release configuration must prevent that flag from being enabled.

## Confirmed high-impact concerns

1. `20260926150140_phase4_assessment_engine/migration.sql` drops seven `ResumeAnalysis` columns and adds `sectionScore` and `updatedAt` as required without defaults. Its historical application status, affected data, and recovery source are not established here. See the existing migration safety review before any database test.
2. Existing dependency/security reports describe unresolved Better Auth/Zod advisories and peer conflicts. This phase did not refresh advisories or mutate the lockfile.
3. `.github/workflows/neon-pr-branches.yml` creates/deletes Neon branches on qualifying pull request events using CI variables/secrets. Workflow execution and project identity were not checked.
4. Resume upload parses multipart form data before enforcing its 5 MiB file-size check; the total request-body bound and parser resource limits need review.
5. Prior user reports describe failures loading preparation, skill analysis, and project recommendations. Local code was adjusted in this worktree, but no authenticated page/API request was run, so those fixes are not verified against an actual data source.

## Evidence classification

- **Verified in source:** route counts, module files, auth helper and proxy wiring, fixture gate, package scripts/configuration, migration SQL, workflow triggers, and environment variable names.
- **Observed in existing reports only:** 133/133 test result; past build, type, lint, schema, browser, and isolated-integration claims; current security advisory versions.
- **Unverified:** actual Neon target and schema, migration deployment state, backups, Auth provider settings, successful authenticated module flows, external provider behavior, Vercel settings, production secrets, and deployed runtime.

## Phase A result

The repository inventory is complete enough to proceed with focused frontend and backend audits. Production-readiness acceptance is not complete. See [master report](PRODUCTION_READINESS_MASTER_REPORT.md) for prioritized blockers and the [release checklist](PRODUCTION_RELEASE_CHECKLIST.md) for gates.
