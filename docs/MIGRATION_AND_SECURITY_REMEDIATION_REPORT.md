# Migration and Security Remediation Report

**Date:** 2026-12-04  
**Phase:** Historical migration and dependency security review  
**Overall decision:** **FAIL / BLOCKED for database and production progression.** Local validation was extended with static checks; this phase did not access a database or alter dependencies.

## 1. Executive summary

The historical `ResumeAnalysis` migration drops seven historical columns and adds required fields without defaults or backfills. It is unsafe for a populated table as written and loses legacy values if applied successfully to an empty table. Its actual applied/pending/failed status and table counts remain unknown. The migration has no explicit transaction; Prisma documents PostgreSQL migrations are not automatically wrapped, so preceding statements can persist if the failing statement is reached.

The production dependency tree contains Better Auth `1.7.6` and Zod `4.5.4` under Neon SDK releases, below advisory patched versions. The installed auth UI graph also has invalid Better Auth/better-call peer versions, with npm install tolerance enabled in `.npmrc`. Neon now documents the successor package `@neon/auth`, but its compatibility and patched dependency tree have not yet been validated in this app. No remediation was installed.

No Neon/PostgreSQL connection, database query, migration, seed/import, environment update, deployment, commit, or push was performed.

## 2. Severity and verification overview

| Issue | Severity | Result |
| --- | --- | --- |
| Populated-table `ResumeAnalysis` migration failure/data loss | HIGH | **FAIL** static review; live status **NOT VERIFIED** |
| Better Auth `1.7.6` conditional account takeover advisories | CRITICAL / HIGH | **BLOCKED** pending patched supported SDK and managed Auth configuration review |
| Zod `4.5.4` constrained-array memory exhaustion | HIGH | **BLOCKED** pending patched supported SDK dependency tree/reachability review |
| Auth UI peer dependency mismatch | MEDIUM | **FAIL**; `npm ls` returned `ELSPROBLEMS` |
| Development PostgreSQL validation | HIGH | **NOT VERIFIED**; no DB access authorized/performed |

## 3. ResumeAnalysis findings

The exact source migration is `prisma/migrations/20260926150140_phase4_assessment_engine/migration.sql`, lines 32–48. It drops `contentScore`, `feedback`, `keywordScore`, `overallScore`, `readabilityScore`, `skillsScore`, and `structureScore`. It then adds `sectionScore INTEGER NOT NULL` and `updatedAt TIMESTAMP(3) NOT NULL` without defaults. Populated rows cannot satisfy the new NOT NULL constraints without a backfill. If it succeeds on an empty table, the old values are destroyed.

The original migration creates `ResumeAnalysis.resumeId` unique and references `Resume(id)` with cascading delete/update. Phase 4 does not recreate the table or alter that relation. Current Prisma/API shape expects new arrays/summaries and `sectionScore`; no legacy old-column fallback was found. `sectionScore` has no validated mapping from the old score dimensions.

**Preservation strategy:** a proposed, review-only SQL sketch in [the migration review](RESUME_ANALYSIS_MIGRATION_SAFETY_REVIEW.md) archives old values keyed to the existing resume reference, adds new fields nullable, and initializes `updatedAt` from factual `createdAt`. It deliberately does not invent a `sectionScore` mapping. This is not a later migration that can bypass a failing historical migration; it requires an approved recovery/migration plan after target status verification. Already dropped data requires a verified backup.

**Risk:** HIGH. Migration state, actual rows, source schema, applied state, and rollback behavior are unknown. Do not infer zero rows or assume transaction rollback from static files.

## 4. Dependency tree and advisories

The app directly depends on `@neondatabase/auth@0.6.0-beta`, which installs `@neondatabase/auth-ui@0.4.0-beta`, `better-auth@1.7.6`, and `zod@4.5.4`. App imports in `src/lib/auth.ts` and `src/lib/auth-server.ts` use the Neon SDK. The UI graph includes `@better-auth/api-key@1.7.10` expecting Better Auth `^1.7.10` and `better-call@1.4.2`, while the installed tree has Better Auth `1.7.6` and better-call `2.0.2` at that nested location. `npm ls ... --all` reports `ELSPROBLEMS`; `.npmrc` has `legacy-peer-deps=true`.

- **CRITICAL:** GHSA-965c-763c-88jm affects Better Auth `<1.7.7` when Magic Link and social/Generic OAuth plus vulnerable database state/token storage conditions coincide. Google OAuth is in app usage; Magic Link/config conditions are managed outside this repository and remain unverified.
- **HIGH:** GHSA-r4xp-prcw-77qf affects Better Auth `<1.7.7` with OAuth Proxy and vulnerable secret/cookie state settings. No local OAuth Proxy config was found; Neon-managed conditions remain unverified.
- **LOW:** GHSA-44jh-23m7-hpcf concerns Drizzle-backed PostgreSQL rate limiting in affected Better Auth versions. Local Drizzle configuration was not found; managed settings are unknown.
- **HIGH:** GHSA-mrhx-c7xc-m3w5 affects Zod `<4.6.6`; installed Zod is `4.5.4`. Unbounded invalid array input can cause excessive memory allocation. This is runtime-transitive, although app source has no direct Zod import.

No advisory was marked fixed by this work. Managed service settings and affected code reachability are **NOT VERIFIED**.

## 5. Supported remediation options

Neon’s official repository now deprecates `@neondatabase/auth` and directs consumers to `@neon/auth`. This supplies a vendor-supported migration direction, replacing the older report’s assertion that no successor existed. It is not a proven one-step security fix for this repository. Assess successor package versions, migration notes, peer tree and Next/UI integration on an isolated code branch; verify Better Auth/Zod patched versions, then run all authentication flows and app tests. Confirm managed Auth configuration/version with Neon for conditional findings.

Do not force overrides: the Better Auth coordinated package set and peer mismatches make a hand-picked upgrade unsupported on the evidence available. No dependency mutation is made in this phase.

## 6. Tests and checks performed

- Added five offline static migration-contract tests in `tests/local/resume-analysis-migration-safety.spec.ts`.
- Focused migration contract tests after correction: **5/5 passed**. The first attempt was 4/5 because an overstrict assertion expected no later migrations of any kind; it was corrected to check only later `ResumeAnalysis` edits, then passed.
- Full `npm.cmd test`: **126/126 passed** (100 local + 26 offline API/browser). The offline suite used the repository's local loopback fixture server, not Neon or PostgreSQL.
- `npx.cmd tsc --noEmit`: **PASS**.
- `npx.cmd prisma validate`: **PASS**.
- `npm.cmd run lint`: **PASS**.
- `git diff --check`: **PASS**, with existing CRLF normalization warnings only.
- Read-only `npm ls @neondatabase/auth @neondatabase/auth-ui better-auth @better-auth/core @better-auth/api-key zod better-call --all`: **FAIL**, `ELSPROBLEMS` from peer mismatch.
- No live database, Neon integration, authenticated student-flow test, or production build was run in this phase. The 26 browser checks are deliberately offline and unauthenticated.

The earlier 121/121 baseline and 39.54-second production build were not rerun in this phase. Five static tests were added, bringing the verified local/offline suite to 126/126.

## 7. Remaining risks and prerequisites

Before development database work: verify the exact isolated branch and endpoint in Neon Console, confirm backup/restore, obtain separate approval for baseline read-only inspection, record migration history and schema/counts, resolve whether Phase 4 ran or failed, review an environment-specific recovery plan, and test populated/empty/intentional failure/rerun/FK cases on a disposable PostgreSQL copy. None of these prerequisites was completed here.

Before production consideration: resolve the supported Neon Auth successor path and peer tree; verify managed Auth server configuration for each advisory prerequisite; run authenticated signup, sign-in, Google OAuth, password reset, session, logout, middleware/API and UI regressions; complete live database compatibility and end-to-end testing; and rerun full production checks after approved changes.

## 8. Final status

**LOCAL VALIDATION BASELINE RETAINED; HISTORICAL MIGRATION SAFETY FAILS STATIC REVIEW FOR POPULATED DATA; AUTH DEPENDENCY REMEDIATION UNRESOLVED; DEVELOPMENT DATABASE VALIDATION PENDING; PRODUCTION READINESS PENDING.**

Database execution was not authorized by the instructions and was not performed. This report does not authorize it.
