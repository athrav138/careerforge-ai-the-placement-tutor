# Database Compatibility Audit

**Date:** 2026-12-04  
**Method:** Static review of Prisma schema, all 21 checked-in migration directories, database-facing source, seed/import code, and local schema validation. No database endpoint was contacted and no SQL/migration/import/seed was executed.

## Summary

| Area | Status | Evidence / limitation |
| --- | --- | --- |
| Prisma schema syntax | PASS | `npx.cmd prisma validate` passed. This does not connect to PostgreSQL. |
| Generated Prisma Client | PASS | `npm.cmd run build` generated Prisma Client 5.22.0 from the current schema. |
| Current code/schema types | PASS | Production build's TypeScript phase and standalone `npx.cmd tsc --noEmit` passed. |
| `StudentSkill.level` nullable contract | PASS locally | Schema and pending migration both allow NULL; migration does not update/delete rows. Live catalog remains unverified. |
| Migration history consistency with a database | NOT VERIFIED | No `_prisma_migrations`, schema, row-count, endpoint, or checksum query was run. |
| Historical migration safety | HIGH / NOT VERIFIED | One historical ResumeAnalysis migration drops seven columns and adds two required columns without defaults/backfill. |
| Neon pooled/direct connection setup | NOT VERIFIED | `.env.example` describes runtime pool URL and optional tool direct URL; Prisma schema only maps `DATABASE_URL`. The guarded integration deploy script temporarily uses its validated `DIRECT_URL` for deploy/status. No endpoint was contacted. |
| Backup and restore | NOT VERIFIED | No backup metadata or restore rehearsal was inspected. |

## Schema structure

The Prisma schema defines user/profile identity, declared and assessed skills, career roles and role requirements, role-specific analyses/gaps, roadmaps, resumes, aptitude/interview evidence, projects/recommendations, GitHub/LinkedIn evidence, jobs/applications, mentor messages, notifications, readiness snapshots, action center, and Career Intelligence catalogue/import entities.

Observed constraints include unique user email and Neon identity, one StudentProfile per User, unique `(studentProfileId, skillId)` StudentSkill and SkillPerformance rows, role-skill uniqueness, analysis-skill gap uniqueness, unique integration profile links, and student-owned row foreign keys. Many student evidence children cascade on parent deletion; deletion/retention semantics therefore need explicit product and recovery policy. Index review was static and cannot establish actual database indexes.

The KB models use string fields for categories/statuses rather than database enums in several cases. `SkillRelation.type`, `RoleSkill.importance`, `requiredProficiency`, resource type, and verification statuses rely on application/import validation, so invalid values remain possible if other writers bypass those paths.

## StudentSkill migration

`prisma/migrations/20261203143000_module3_declared_skill_levels/migration.sql` only runs `ALTER TABLE "StudentSkill" ALTER COLUMN "level" DROP NOT NULL`, wrapped in `BEGIN`/`COMMIT`. It does not update/delete rows or alter IDs, student/skill foreign keys, indexes, or constraints. Expected transformed rows are zero; actual existing `BEGINNER` count is unknown. Static tests assert the no-data-write contract. PostgreSQL failure rollback has not been exercised.

## Migration-history risks

1. `20260926150140_phase4_assessment_engine` warns that it drops `ResumeAnalysis.contentScore`, `feedback`, `keywordScore`, `overallScore`, `readabilityScore`, `skillsScore`, and `structureScore`; it adds required `sectionScore` and `updatedAt` without defaults/backfill. On a nonempty table it can fail, and if applicable it removes historical data. Do not edit historical SQL in place. Establish target migration state and retention needs before an approved isolated test.
2. `20261203140000_module3_skill_gap_integrity` backfills RoleSkill, links legacy SkillGap rows to the latest matching CareerAnalysis where possible, drops the old unique index, creates a new nullable analysis/skill unique index, and adds a nullable FK with `ON DELETE SET NULL`. Its success depends on the KB migration having created RoleSkill, which chronological order satisfies. Database data shape, duplicate conditions, and actual migrated state were not inspected.
3. The KB migration adds catalogue fields/tables, relations, indexes, and foreign keys. It is followed by the Module 3 data/integrity migrations in timestamp order. The new importer performs multi-table upserts but is not wrapped in one encompassing transaction; an interrupted run can leave a partial catalogue import. Upserts are intended to make reruns converge, but no import was executed.
4. Migration count in this repository is 21 directories. `tests/integration/verify-target.mjs` now guards the expected reviewed count at 21. This is a repository inventory check, not proof of target history equivalence.

## Runtime compatibility observations

- Profile saves now create StudentSkill declarations with `level: null`; the historical route assigned `BEGINNER`. The current skill-gap service treats declared level as metadata and calculates proficiency from `SkillPerformance` accuracy. Assessment evidence remains separate.
- Some runtime paths have explicit legacy-schema fallbacks using `isMissingSchemaError()` (for example alias lookup, newer role-skill/project relations, and Career Analysis optional gap refresh). Do not widen these catches: general outages must remain errors.
- `getCurrentUser()` performs best-effort identity sync and then queries Prisma. Authenticated requests therefore need both Neon Auth and application database availability; offline tests intentionally replace them with unreachable loopback endpoints.
- Career/role and readiness lookups generally scope by the authenticated `studentProfileId` and target role. Static review cannot confirm row-level isolation in a live deployment.
- The root Prisma singleton enables query/warn/error logs in development and only errors in production. Avoid logging credentials or sensitive resume/provider payloads.

## Safe compatibility commands

Executed locally:

- `npx.cmd prisma validate` — passed; no database connection.
- `npx.cmd tsc --noEmit` — passed after Prisma Client generation.
- `npm.cmd run build` — Prisma generation and Next.js build passed; details in `PRODUCTION_READINESS_REPORT.md`.

Not executed because they contact/mutate a database or import data:

- Any `prisma migrate` command, `prisma db push`, seed command, importer write mode, database inspection, backup, restore, or SQL query.

## Required development database gates

1. User verifies branch name, endpoint ID, database name, and non-production status in Neon Console; agent does not connect to identify them.
2. User confirms backup/restore point and recovery owner.
3. Separately approved read-only inspection records total StudentSkill rows and counts for `BEGINNER`, NULL, and other levels. Expected migration transformation count remains zero.
4. An approved isolated PostgreSQL test applies the migration and forces a failure before commit, confirming rollback.
5. Migration SQL, baseline counts, backup evidence, and test plan are reviewed; obtain separate explicit approval before applying the migration.

**Conclusion:** Current schema and generated client are locally compatible. Compatibility with any Neon branch, the applied migration history, existing data, and restore procedures is **NOT VERIFIED**. Migration execution remains unauthorized.
