# CareerForge AI Stabilization Audit

**Audit date:** 2026-12-04  
**Scope:** Static local source/configuration/documentation review plus offline validation.  
**Status:** Local code verification in progress/completed as recorded in `PRODUCTION_READINESS_REPORT.md`; development database and production remain unverified.  
**Safety:** No Neon endpoint, external provider, or production service was contacted. No migration, import, seed, deployment, commit, or push was performed.

## Repository state

- Branch: `main`; starting commit: `5533526`.
- The worktree already contained extensive modified and untracked application, test, data, and documentation files. They were preserved; this audit makes no claim that all current files originated in this task.
- Existing user changes include the dashboard, Career Analysis, readiness, skill-gap, preparation, integration, data catalogue, migration, test, and audit work documented in the worktree.
- No destructive Git operation was performed.

## Architecture

- **Web:** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS. Public pages live under `src/app`; the dashboard has 26 route/page files under `src/app/dashboard`.
- **API:** 75 route handlers under `src/app/api`, including authentication, profile, career, skill analysis, dashboard overview, readiness, preparation, roadmap, resume, aptitude, interviews, projects, GitHub, LinkedIn, jobs, mentor, notifications, and action center.
- **Identity:** Neon Managed Auth SDK in `src/lib/auth-server.ts`, route forwarding under `src/app/api/auth`, and `src/proxy.ts` dashboard/onboarding middleware. Static scan found `getCurrentUser()` in all 75 API handler files; this does not prove runtime ownership or session behavior.
- **Data:** Prisma Client 5.22 with PostgreSQL, schema in `prisma/schema.prisma`, and 21 migration directories. Student-owned rows generally reference `StudentProfile`; actual deployed schema/history was not queried.
- **Domain services:** shared readiness calculation, skill-gap analysis, assessment aggregation, career intelligence resolution, roadmap planning, project ranking, action center, and preparation services under `src/lib`.
- **External providers:** Gemini for mentor/interview evaluation, GitHub repository enrichment, LinkedIn import, Neon database/auth. No provider requests were sent during this audit.
- **Tests/automation:** Playwright local logic, offline API/browser and opt-in guarded integration suites; GitHub Actions build/test and Neon PR branch workflows.

## Findings and priorities

### Critical / high release blockers

1. **Production Auth dependency advisories remain unresolved.** The installed tree contains `better-auth@1.7.6` and `zod@4.5.4`, pinned through Neon Auth packages. The previous dependency audit documents affected Better Auth and Zod advisories and explains why forced overrides would cross Neon SDK constraints. `npm ls` currently exits with `ELSPROBLEMS` for `@better-auth/api-key` / Better Auth and `better-call` peer mismatches. This task did not contact the registry or managed Auth service; current advisory applicability and vendor remediation remain unverified. See `DEPENDENCY_SECURITY_AUDIT.md` and `PRODUCTION_SECURITY_AUDIT.md`.
2. **A historical migration is destructive and may fail on nonempty data.** `20260926150140_phase4_assessment_engine` drops seven `ResumeAnalysis` columns and adds required `sectionScore`/`updatedAt` without defaults or backfill. Its target application state is unknown. Do not edit an already-applied migration in place; establish state and preservation requirements in the separately approved database phase.
3. **Database compatibility is not established.** The repository has 21 migration directories, but no live migration inventory, checksums, row counts, backup, or restore were queried. The full compatibility findings are in `DATABASE_COMPATIBILITY_AUDIT.md`.
4. **Authenticated isolation is unverified.** All API route files statically call `getCurrentUser()`, and inspected queries commonly scope by its profile ID. Cross-student object access, session lifecycle, and provider-managed auth behavior still need authenticated testing on an approved isolated environment.

### Medium operational/security risks

- API JSON schemas and request-size limits are inconsistent. Resume upload calls `formData()` before its 5 MiB check and trusts MIME/extension rather than file signatures.
- GitHub sync can enrich up to 100 repositories using unbounded `Promise.all`; the GitHub fetch helper has no explicit timeout. Per-repository enrichment errors become empty metadata, so a partial failure can look like a successful low-evidence sync.
- Gemini calls have a 30-second timeout and response validation, but no shared retry/budget control was found. Live quota and provider behavior are unverified.
- `next.config.mjs` does not declare security headers; deployment-level headers were not reviewed. No production deployment configuration, alerting, health endpoint, or tested restore/rollback runbook was found in the inspected repo.
- `npm ls` reports peer inconsistencies. Do not force-upgrade Neon Auth dependencies without a supported package line.

## Data and migration decision

The Module 3 `StudentSkill.level` migration only drops the NOT NULL constraint. It does not update or delete rows, change student/skill references, or create a snapshot column. Expected transformed rows: **0**. Existing `BEGINNER` rows are not cleared. Their actual count is unknown because database inspection is prohibited in this phase. See `SKILL_LEVEL_MIGRATION_SAFETY_REVIEW.md`.

The five development-database gates remain: verify the isolated Neon branch in Console; confirm backup/restore; separately authorize and record baseline row counts; run a controlled PostgreSQL rollback test; and obtain separate explicit migration execution approval. No such action was taken.

## Documentation consistency

The active system guide `CAREERFORGE_SYSTEM_DOCUMENTATION.md` had stale facts (16 rather than 21 migration directories; deleted `src/lib/career-roles.ts`; readiness missing-evidence semantics; and obsolete security audit filenames); those references were corrected during this audit. Other dated Career Intelligence and final verification reports still contain historical counts/statuses and should be read as snapshots, not current results. No Supabase reference was found in the scanned active documentation/source.

## Verification scope

`npm.cmd run build` passed in 39.54 seconds, generating Prisma Client 5.22.0 and 84 Next.js routes. `npm.cmd test` passed 121 checks (95 local and 26 offline API/browser); standalone TypeScript, full ESLint, Prisma schema validation, and `git diff --check` also passed. Static checks do not establish Neon schema compatibility, live authorization, backup recovery, provider behavior, or production deployment controls.

## Decision

**Local validation can support controlled development validation after the five gates are met. Production readiness is pending.** This audit does not approve any database operation or production action.
