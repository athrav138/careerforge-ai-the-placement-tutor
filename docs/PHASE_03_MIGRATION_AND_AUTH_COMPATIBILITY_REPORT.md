# Phase 3: Migration and Auth Compatibility Report

**Review date:** 2026-12-04  
**Scope:** Local source, schema, migration history, installed SDK files, offline static tests. No external calls or database operations.

## Executive summary

The Phase 4 historical migration remains a high-risk blocker. It drops seven fields without preserving historical values, and adds required `sectionScore` and `updatedAt` without backfill. A later forward-only migration cannot precede a pending historical migration. If Phase 4 already applied, dropped values cannot be restored without a verified backup. The proposed expansion/archive SQL is in a separate design document and is not a ready-to-run Prisma migration.

The local auth implementation is mapped, but `@neon/auth` is not installed and no successor documentation/package metadata is present in this checkout. API, cookie, middleware, peer-version, and session continuity compatibility remain unknown. No SDK switch or dependency change was made.

## ResumeAnalysis migration findings

The original model stores `overallScore`, `atsScore`, `contentScore`, `structureScore`, `skillsScore`, `keywordScore`, `readabilityScore`, and nullable detailed JSON-string `feedback`. The Phase 4 migration drops all but `atsScore`. It adds skill/keyword/recommendation arrays, three nullable summaries, required `sectionScore`, and required `updatedAt` without defaults. `createdAt` and identity fields remain. `resumeId` is unique and references Resume with cascading update/delete; Resume references StudentProfile with cascade.

No reliable mappings exist from the old overall/content/skills/keyword/readability scores or feedback to the new representation. `structureScore` is related in concept to `sectionScore`, but the latter measures section-presence detection and is not established as equivalent. Do not copy between them. `atsScore` persists, but the current analyzer calculates it from skill/section evidence and should not be treated as equivalent to the old overall score.

The initial schema comments describe `feedback` as detailed JSON. A local Git snapshot around the initial schema and pre-Phase-4 app code showed no resume UI/API reads or writes of the seven old score/feedback fields beyond `atsScore`; that does not establish that database rows are empty or disposable.

**Classification:** Static migration review **FAIL for populated data**; migration status and actual counts **NOT VERIFIED**. The migration may partially advance earlier statements because it has no explicit transaction. Do not assume live state from the repository.

## Proposed forward plan and data preservation

[The separate plan](RESUME_ANALYSIS_FORWARD_MIGRATION_PLAN.md) contains an exact review-only SQL sketch. It archives source fields by resume key, verifies row count and payload equality, leaves source records/legacy columns intact, adds the new arrays with explicit empty-array placeholders, keeps `sectionScore` nullable, and initializes `updatedAt` from factual `createdAt`. It includes no source table recreation or destructive `DROP`.

The sketch is intentionally one-shot and transaction-wrapped; it does not claim safe manual replay. Its new SQL is not a later migration that can bypass Phase 4 if Phase 4 is pending. If Phase 4 succeeded, the values it dropped can only be recovered from a verified backup. If it is pending/failed, the database owner must approve a recovery for the complete earlier migration and Prisma ledger before any operation. Current app/schema also need a compatibility change for NULL `sectionScore` and legacy rows before rollout.

**Classification:** preservation design **PASS WITH CONDITIONS** for a verified old-schema source; ready-to-deploy Prisma migration **BLOCKED**; PostgreSQL behavior/rollback **NOT VERIFIED**.

## Neon Auth compatibility findings

The existing flow uses server actions for email signup/login/reset, browser SDK calls for Google OAuth and logout, an SDK catch-all GET/POST handler, SDK session lookup, and the SDK middleware from `src/proxy.ts`. The server factory uses `NEON_AUTH_BASE_URL` and `NEON_AUTH_COOKIE_SECRET`. Client session display calls `/api/auth/me`. `getCurrentUser` links a verified Neon identity to `User.neonAuthUserId` or creates `User` plus `StudentProfile`; application records are accessed with Prisma. Detailed mappings and compatibility table are in [the SDK review](NEON_AUTH_SDK_MIGRATION_COMPATIBILITY.md).

Installed packages are `@neondatabase/auth@0.6.0-beta`, `@neondatabase/auth-ui@0.4.0-beta`, Better Auth `1.7.6`, Zod `4.5.4`, `better-call@1.4.0` and nested `2.0.2`. `@better-auth/api-key@1.7.10` expects Better Auth `^1.7.10` and `better-call@1.4.2`; `npm ls` reports invalid peers. `.npmrc` has `legacy-peer-deps=true`.

The provided prior audit identifies `@neon/auth` as successor direction. However, that package and UI successor are not installed and no migration guide is available locally. The no-external-call restriction means exact proposed APIs, dependency versions, cookies, and support are not verified. Do not assume drop-in replacement. Keep the current application identity/profile mapping only if a future vendor contract confirms stable verified user IDs and cookie/session behavior.

### Dependency risk classification

| Finding | Status | Impact / conditions |
| --- | --- | --- |
| Better Auth GHSA-965c-763c-88jm | HIGH/CRITICAL, unresolved | Installed 1.7.6, patched version noted in prior review as 1.7.7. Conditional Magic Link + OAuth/state-storage configuration; Neon managed config unknown. |
| Better Auth GHSA-r4xp-prcw-77qf | HIGH, unresolved | Installed 1.7.6, patched version noted as 1.7.7. Conditional OAuth Proxy secret/cookie-state configuration; managed config unknown. |
| Drizzle rate-limit GHSA-44jh-23m7-hpcf | LOW, unresolved | Adapter in tree at 1.7.6; managed PostgreSQL Drizzle rate-limit usage unknown. |
| Zod GHSA-mrhx-c7xc-m3w5 | HIGH, unresolved | Installed 4.5.4, patched version noted as 4.6.6. Runtime transitive; request reachability inside SDK/provider unknown. |
| Invalid auth peer versions | MEDIUM, failed | Peer tree mismatch; `npm ls` exits `ELSPROBLEMS`. |

These fixed versions are carried forward from existing local audit documentation; they were not refreshed externally in Phase 3. No vulnerabilities are claimed fixed.

## Remediation options

- Evaluate the supported successor only after its official migration guide and exact package metadata are made available for review.
- Require patched Better Auth/Zod and consistent peer packages in a candidate lockfile; do not use arbitrary overrides.
- Verify cookie/session continuity, all auth endpoints and app profile identity mapping before rollout.
- Confirm managed Neon server version and advisory-specific features/configuration.
- Do not treat retaining architecture as resolving the dependency advisories.

## Changes and tests

- Added this report, the migration design and the SDK compatibility review.
- Added three static contract tests to `tests/local/resume-analysis-migration-safety.spec.ts`. They check proposed SQL retains legacy values, does not drop or recreate source tables, checks archive equality, leaves `sectionScore` nullable, and documents migration-state and replay limits.
- Focused migration test file: **8/8 passed**.
- Full `npm.cmd test`: **129/129 passed** (103 local + 26 offline API/browser).
- TypeScript `npx.cmd tsc --noEmit`: **PASS**.
- Prisma `npx.cmd prisma validate`: **PASS**.
- Full ESLint `npm.cmd run lint`: **PASS**.
- `git diff --check`: **PASS**, with existing line-ending normalization warnings.
- No source application code, Prisma schema, historical migration, package manifest/lockfile, `.npmrc`, or environment settings were changed.
- Test results for the new suite and required validation will be appended after completion of the checks below.

No PostgreSQL tests, live Neon tests, authenticated student-flow tests, or production build were run in this phase. The 26 browser checks are offline and unauthenticated. Offline/static checks cannot establish database rollback or SDK interoperability.

## Prerequisites and release blockers

Before any development database operation: verify the isolated branch/endpoint in Neon Console; verify restore point; separately authorize read-only schema and migration-ledger review; record actual rows/constraints; approve a recovery plan for the full historical migration; test the exact plan against a disposable PostgreSQL copy with success, failure, rollback, retry, and FK cases.

Before production consideration: preserve or restore historical ResumeAnalysis data; deploy schema and application compatibly; establish vendor-supported auth migration and patched coherent dependencies; verify managed Auth conditions; pass authenticated signup/login/Google/reset/logout/session/protected-route/profile-link regressions; then run complete production verification.

## Current status

**LOCAL VALIDATION COMPLETE (129/129); RESUMEANALYSIS MIGRATION DESIGN UNDER REVIEW; NEON AUTH COMPATIBILITY NOT VERIFIED; DEVELOPMENT DATABASE VALIDATION PENDING; PRODUCTION READINESS PENDING.**
