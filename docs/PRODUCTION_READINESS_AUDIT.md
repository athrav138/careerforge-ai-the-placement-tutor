# CareerForge AI Production Readiness Audit

**Audit date:** 2026-12-04  
**Scope:** Current local repository snapshot and working tree. Static source, schema, migration, dependency-lock, test, and deployment review.  
**Release assessment:** **NOT READY**  
**Database boundary:** No Neon endpoint was contacted. No migration, seed, import, or production operation was run.

## Executive summary

CareerForge AI has a broad implementation across public pages, student preparation modules, integrations, and the dashboard. The original local audit recorded 121 passing tests and a production build producing 84 routes. **Phase 4 addendum (2026-12-04):** the latest no-database local/offline suite passes **133/133** checks (107 local/source-contract and 26 offline API/browser), with TypeScript, Prisma validation, full ESLint, and diff validation passing. The production build result remains the earlier recorded run; it was not repeated during Phase 4.

The main release blockers are not compilation failures. They are unresolved production dependency advisories in the Neon Auth dependency tree, destructive or potentially non-runnable migration steps, an apparent mismatch between the pooled runtime database URL and Prisma CLI migration URL, and the absence of authenticated end-to-end evidence. This audit did not connect to a database or inspect private provider settings, so those controls remain unverified.

## Existing architecture and feature inventory

- **Web application:** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS, route handlers under `src/app/api`, and client-side dashboard pages under `src/app/dashboard`.
- **Persistence:** Prisma 5.22 and PostgreSQL. The schema covers users/profiles, declared and assessed skills, career roles and analyses, learning roadmaps, resumes, aptitude attempts, interviews, project recommendations, GitHub/LinkedIn evidence, jobs/applications, actions, mentor conversations, notifications, readiness snapshots, and Career Intelligence catalogue entities.
- **Authentication:** Neon Managed Auth through `@neondatabase/auth`; `src/proxy.ts` guards `/dashboard/:path*` and `/onboarding`; route handlers generally resolve the current user with `getCurrentUser()` and then scope data by the app user or student profile.
- **External services:** Gemini for interview evaluation and mentor responses; GitHub API for repository sync; LinkedIn profile import; S3 client packages are installed for file storage capabilities.
- **Product modules present:** public site, account/onboarding, dashboard, career analysis, skill gaps, preparation center, roadmap, resume, aptitude, mock interviews, project recommendations, GitHub and LinkedIn, jobs and applications, mentor, notifications, analytics, portfolio, settings, placement tracking, and PWA.
- **Database workflow:** checked-in Prisma migrations and guarded integration scripts exist. Career Intelligence data/import artifacts and Module 3 migrations are present in the current uncommitted working tree. They are not applied by this audit.
- **Deployment automation:** GitHub Actions has a build/test workflow and a pull-request Neon branch workflow. No Vercel project configuration, deployment workflow, or application health endpoint was found in the inspected repository files.

## Verification evidence and limits

### Current local evidence

- `npm.cmd run build`: passed in 39.54 seconds; generated Prisma Client 5.22.0 and compiled Next.js 16.4.6/Turbopack, including its TypeScript phase and 84 routes.
- `npx.cmd tsc --noEmit`: passed after generation.
- `npx.cmd eslint .`: passed for the full project.
- `npx.cmd prisma validate`: passed.
- Original audit baseline: 95 local + 26 offline API/browser = 121/121.
- Phase 4 latest `npm.cmd test`: **133/133 passed** (107 local + 26 offline API/browser). New local checks cover historical migration-state branches and current auth-session source contracts. The offline runner used its local fixture server and confirmed cleanup of its owned Next.js process.
- `npm ls @neondatabase/auth @neondatabase/auth-ui better-auth @better-auth/core zod --all`: reports `ELSPROBLEMS` in the installed auth UI tree, including Better Auth and `better-call` peer/version mismatches.
- Phase 4 local checks do not verify live PostgreSQL behavior, successful Neon Auth session continuity, or `@neon/auth` compatibility.

### Not verified

- Live Neon connectivity, migration state, backup/restore, or authenticated persistence.
- Authenticated student flows and cross-student isolation in a real browser/database session.
- Provider-side Neon Auth feature/configuration, OAuth state strategy, or hosted Better Auth version.
- Gemini, GitHub, and LinkedIn behavior against live external services.
- Production Vercel environment, function limits, monitoring, and rollback.
- Native PWA installation.

## Prioritized findings

### P0 — Production release blockers

#### PR-SEC-01 — Vulnerable Better Auth and Zod versions remain in the production dependency graph

**Affected:** `package-lock.json` entries for `@neondatabase/auth@0.6.0-beta`, `@neondatabase/auth-ui@0.4.0-beta`, `better-auth@1.7.6`, and `zod@4.5.4`; application auth setup in `src/lib/auth-server.ts`.

The current lock resolves Better Auth 1.7.6 and Zod 4.5.4. The upstream Better Auth advisories identify a critical OAuth-state/Magic-Link account takeover fixed in 1.7.7 and a high OAuth Proxy account takeover also fixed in 1.7.7. Zod's collection-validation memory exhaustion issue is fixed in 4.6.6. The app uses Google sign-in, but this repository cannot establish whether the managed Neon Auth service enables the vulnerable Magic Link/OAuth combinations or how it stores OAuth state. The installed Neon packages pin the affected versions, and `npm ls` also reports mismatched nested `@better-auth/api-key` and `better-call` versions.

**Required resolution:** obtain Neon-supported patched Auth/Auth UI packages or a vendor-supported mitigation; verify managed Auth configuration with the project owner; re-run full and production-only dependency audits and authentication regression tests. Do not force overrides or infer that the server-side prerequisites are absent.

**Severity:** Critical/High release gate; exploitability in the hosted Auth service is conditional and currently unknown.

References: [Better Auth critical advisory GHSA-965c-763c-88jm](https://github.com/better-auth/better-auth/security/advisories/GHSA-965c-763c-88jm), [Better Auth high advisory GHSA-r4xp-prcw-77qf](https://github.com/better-auth/better-auth/security/advisories/GHSA-r4xp-prcw-77qf), [Zod advisory GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5).

### P1 — High-priority database and data-integrity risks

#### PR-DB-01 — Legacy student skill provenance cannot be determined per row

**Affected:** `prisma/migrations/20261203143000_module3_declared_skill_levels/migration.sql`.

Repository history shows the old profile API assigned `BEGINNER` to skills entered through the profile form, which had no proficiency input. The database does not record value provenance, and repository review cannot rule out manual or external edits. The current database count is unknown because this audit did not query it. The pending migration only drops the NOT NULL constraint; it does not clear existing values or add a snapshot field.

**Status:** Destructive transformation removed locally. Expected transformed row count is zero. Record the current `BEGINNER` count in the approved isolated branch before any future database test; no database operation was performed.

**Severity:** Reduced for this migration because existing values are preserved. Database count and PostgreSQL rollback behavior remain unverified; migration was not run.

#### PR-DB-02 — Historical migration drops resume-analysis data and adds required columns without defaults

**Affected:** `prisma/migrations/20260926150140_phase4_assessment_engine/migration.sql`.

This migration drops seven `ResumeAnalysis` columns (`contentScore`, `feedback`, `keywordScore`, `overallScore`, `readabilityScore`, `skillsScore`, and `structureScore`) and adds `sectionScore` and `updatedAt` as required columns without defaults or a data backfill. The migration's own warning says adding these required columns is not possible when the table is nonempty. If this migration has not already been applied to a target containing resume analyses, it can fail; applying it removes historical score/feedback data.

**Required resolution:** first establish both the migration ledger state and actual schema on a verified isolated target. A later timestamped migration cannot run before this pending historical migration, so it cannot by itself repair the pending case. If Phase 4 is pending with populated rows or failed, a database owner must approve a recovery for the entire migration file and Prisma ledger. If Phase 4 succeeded, recover dropped values only from a verified pre-migration backup/archive. Require a tested restore and empty/populated PostgreSQL rehearsal with injected failure/rollback before considering execution. See [Phase 4 migration-state plan](RESUME_ANALYSIS_FORWARD_MIGRATION_PLAN.md). Do not edit an applied historical migration or mark it resolved without an approved equivalent-schema/data-preservation procedure.

**Severity:** High until target migration state and preservation requirements are verified.

#### PR-DB-03 — Prisma CLI migrations are not configured to use the direct Neon URL

**Affected:** `prisma/schema.prisma` datasource block; `.env.example`; `tests/run-neon-integration.ps1`.

The environment template describes `DATABASE_URL` as the runtime pooled URL and provides `DIRECT_URL` for tooling, and the Prisma datasource defines only `url = env("DATABASE_URL")`; it does not define the Prisma 5 `directUrl`. The guarded integration deploy task previously validated `DIRECT_URL` but still passed the pooled `DATABASE_URL` to `prisma migrate deploy` and `migrate status`. The runner now temporarily sets `DATABASE_URL` to the already-validated direct URL for those two CLI operations, then restores the pooled value before post-migration verification. Other manually invoked Prisma CLI migration commands still need to use a direct URL explicitly.

**Required resolution:** use a direct URL for every Prisma migration/admin CLI operation and keep pooled `DATABASE_URL` for runtime Prisma Client. The guarded integration runner is locally corrected; verify it only after the isolated branch is positively identified and approved. No migration was run.

**Severity:** High database migration reliability risk.

#### PR-DB-04 — Integration preflight expected a stale migration count

**Affected:** `tests/integration/verify-target.mjs`.

The preflight hard-coded 16 repository migrations, while the current repository contains 21 migration directories. This caused the migration verification path to reject the current checked-in migration inventory before it could verify a target. The guard now expects 21 reviewed migrations. A future migration addition should update this reviewed count deliberately.

**Status:** Corrected locally; no database preflight was run.

**Severity:** High blocker to the guarded integration workflow before correction.

References: [Prisma ORM v6 Neon connection guidance](https://www.prisma.io/docs/orm/v6/overview/databases/neon), [Prisma guidance on migration connections](https://www.prisma.io/postgres/migration-cannot-reach-database).

### P2 — Medium-priority engineering and release-readiness improvements

#### PR-CI-01 — CI did not execute the local logic/data regression suite

**Affected:** `package.json` scripts and `.github/workflows/build.yml`.

The CI workflow runs `npm test`. Before this audit, that command resolved only to `test:offline`; `tests/run-offline.ps1` invokes the auth API, auth E2E, and browser smoke specs, not `tests/local/*.spec.ts`. The local suite therefore was not protected as a CI regression baseline.

**Status:** Corrected locally. `npm test` now runs the deterministic `test:local` suite before the offline API/browser suite. `playwright.local-unit.config.ts` excludes only the disposable PostgreSQL transaction spec, which remains in its dedicated guarded configuration. `npm test` passed 121/121 locally after the change.

#### PR-SEC-02 — API input validation and body-size limits are inconsistent

**Affected examples:** `src/app/api/career/analyze/route.ts`, `src/app/api/roadmap/tasks/[id]/route.ts`, `src/app/api/aptitude/assessments/route.ts`, `src/app/api/linkedin/import/route.ts`, and `src/app/api/resume/upload/route.ts`.

Several handlers cast parsed JSON to TypeScript types without runtime schema validation. The resume route checks `file.size` after `request.formData()` has parsed the request body, trusts MIME/filename indicators instead of checking file signatures, and parses PDF/DOCX content. A post-parse 5 MB check does not by itself bound request-body parsing or document decompression work.

**Recommended resolution:** define per-route limits and runtime validators, reject malformed/oversized bodies before expensive processing where the runtime allows it, inspect file signatures, and test malformed/hostile documents. Do not add a validation dependency without checking compatibility and advisories.

#### PR-REL-01 — Application-level rate limits and cost controls are not evident

**Affected:** Gemini routes, GitHub sync, career analysis, recommendation refresh/generation routes, and account-facing application endpoints.

The inspected application source has external-request timeouts for Gemini but no shared request throttling/quotas were found. Auth-provider throttling may exist outside this repository, but it is not established here. Repeated authenticated requests can consume provider quota or database work.

**Recommended resolution:** define per-user and per-operation budgets, then implement provider-compatible rate limits and idempotency where appropriate. Verify deployed-provider limits rather than assuming them.

#### PR-EXT-01 — GitHub repository enrichment has no explicit timeout or concurrency cap

**Affected:** `src/lib/github-client.ts`, `src/app/api/github/sync/route.ts`.

Sync requests up to 100 public repositories and enriches them with language and README requests via `Promise.all`. The GitHub client does not set a timeout or cap concurrency; per-repository fetch errors are converted to empty data, which can make a partial provider failure appear like a successful low-evidence sync.

**Recommended resolution:** add bounded concurrency, explicit deadlines, distinguish partial results from empty results, and preserve rate-limit/reset metadata for retries.

#### PR-OPS-01 — Production operational controls are not evidenced in repository configuration

**Affected:** `.github/workflows/build.yml`, `next.config.mjs`, deployment docs/configuration.

The repository has build/test and Neon PR-branch workflows, but this audit did not find a health endpoint, documented production monitoring/alerting, tested backup restore, or a rollback runbook. `next.config.mjs` does not set application security headers; deployment-level headers may exist but were not provided for review. These are verification gaps, not proof that the hosting account lacks controls.

**Recommended resolution:** document and verify production environment variables, health checks, logs/alerts, backups and restore, deployment rollback, and security headers at the actual Vercel deployment boundary.

#### PR-AUTH-01 — Authentication and ownership are statically present but live isolation is unverified

**Affected:** all 75 route handler files under `src/app/api` and `src/proxy.ts`.

Static inspection found an apparent auth call in the API route handlers, and sampled handlers scope lookups or compare the record's `studentProfileId` to the authenticated profile. That does not prove every object-ID path rejects cross-student access under real sessions. The final application report records authenticated Neon/browser testing as blocked.

**Recommended resolution:** use an approved isolated branch and dedicated test identities to exercise read/write/IDOR cases for each sensitive route family. Do not treat static grep or unauthenticated 401/503 responses as authorization proof.

#### PR-ENV-01 — Runtime environment configuration is validated piecemeal

**Affected:** `.env.example`, `src/lib/auth-server.ts`, `src/lib/gemini.ts`, `src/lib/github-token-crypto.ts`, `src/app/login/actions.ts`.

Neon Auth and GitHub encryption variables are checked when those code paths run, and password reset depends on `NEXT_PUBLIC_SITE_URL`. There is no central startup/deployment validation that checks required variables, URL shape, or key format before student traffic reaches a partially configured app.

**Recommended resolution:** create a server-only environment validation module and a deployment checklist that distinguishes required and optional integrations, without printing secret values.

## Data integrity, schema, and migration observations

- The schema has unique constraints on user identity, student/profile skills, career-role skills, application records, and integration connections, plus indexes on common profile/foreign-key access paths.
- Student-owned records generally use `studentProfileId` relationships and cascade behavior. Account/profile deletion therefore needs a documented retention and recovery policy; the audit did not find a user-facing account deletion flow.
- Module 3 migrations include additive catalogue/analysis schema work. The revised `StudentSkill.level` migration changes no row values; live ordering/history and PostgreSQL rollback remain unverified and require isolated branch checks.
- Existing historic migration `20260926150140_phase4_assessment_engine` contains explicit destructive column drops and a nonempty-table precondition; it requires an environment-specific migration-state review.
- No migration or import was executed. No row counts, database identity, backups, or migration checksums were queried.
- The canonical readiness calculation is preserved in the current source; this audit recommends no formula change.

## Test coverage and module matrix

Implementation status is based on source/docs. Verification status distinguishes local logic checks from authenticated persistence checks.

- **Public site:** implemented; documented browser/responsive checks passed.
- **Account pages and auth:** implemented; render and unauthenticated behavior documented. Live Neon Auth sign-in/session behavior and hosted advisory prerequisites remain unverified.
- **Dashboard overview:** implemented; local fixture/aggregation checks passed. Live authenticated data loading unverified.
- **Career Analysis:** implemented; recent page/API changes pass ESLint and TypeScript. Database transaction and legacy-schema paths unverified live.
- **Skill Gap Analysis:** implemented; local tests documented/passed. Pending migrations not applied.
- **Preparation Center:** implemented; local logic tests passed. Authenticated DB flow unverified.
- **Roadmap:** implemented; local planning tests passed. Persistence and migrated catalogue behavior unverified live.
- **Resume Analyzer/Generation:** implemented; local/source evidence exists. Authenticated upload, storage, extraction, and persistence behavior unverified live.
- **Aptitude:** implemented; local assessment logic checks exist. Authenticated writes, ownership, and concurrency unverified live.
- **Mock Interviews:** implemented; live Gemini and authenticated persistence unverified.
- **Project Recommendations:** implemented; local ranking checks passed. Live database integration unverified.
- **GitHub/LinkedIn:** implemented; provider behavior, rate limits, and authenticated storage unverified live.
- **Jobs/Applications and Career Action Center:** implemented; local response/transaction coverage exists. Authenticated cross-module persistence unverified live.
- **AI Mentor:** implemented; live Gemini, prompt handling, and authenticated persistence unverified.
- **Notifications/Analytics/Portfolio/Settings/Placement tracking/Profile optimization:** implemented; full authenticated data flows unverified.
- **PWA:** web-layer checks documented; native installation unverified.

## Recommended work order

1. **Local build stability:** full `npm run build` and Prisma generation now pass locally. Verify clean `npm ci` under the CI Node version as a separate environment check.
2. **Migration/data safety:** baseline and review PR-DB-01 on the verified isolated branch; plan a safe resolution for PR-DB-02 without editing an applied migration; use `DIRECT_URL` for Prisma CLI; do not execute until target branch and approvals are confirmed.
3. **Regression baseline:** put all local tests in CI and add tests for career-analysis transaction fallback, migration preconditions, and preservation of existing student/resume data.
4. **Security gate:** obtain Neon-supported dependency remediation and managed Auth configuration answers; then run the complete dependency audit and authenticated security tests.
5. **Authenticated integration:** after branch verification and separate approval, test module persistence, refresh, error/empty states, ownership, and cross-module consistency with disposable test identities/data.
6. **Operational readiness:** verify environment configuration, backups/restoration, monitoring/alerts, health checks, deployment rollback, and production security headers.

## Final assessment

**Release classification: NOT READY.** Local compilation and logic checks are strong evidence for the tested code paths, but they do not establish production database safety, Auth advisory applicability/remediation, authenticated ownership isolation, backup recovery, or deployment operations. Resolve the P0/P1 findings and complete approved isolated database/auth verification before staging or production release.

## Audit integrity

- The current branch is `main` at `5533526` with a pre-existing modified/untracked working tree. Those user changes were preserved. This stabilization pass added/update audit documentation and a regression assertion for the nine established readiness weights; it made no dependency, runtime business-logic, or database configuration change.
- This report records source and config review; it is not a penetration test, database migration rehearsal, backup restore, or live Auth audit.
- No `.env` values or connection strings were read into the report.
- No dependency change, database operation, migration, seed, import, commit, push, or deployment was performed as part of this audit.
