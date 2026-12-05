# Student Skill Level Migration Safety Review

**Review date:** 2026-12-04  
**Conclusion:** **PASS WITH CONDITIONS**  
**Recommendation:** The revised migration is reasonable to consider for a future isolated development database test after its endpoint, backup, and affected-row count are verified and separate execution approval is given.

## Scope and boundary

Reviewed repository history, the current profile write path, Prisma model relationships, Skill Gap Analysis, migration ordering, tests, and Module 3 documentation. No Neon endpoint was contacted. No database connection, count query, migration, or import was performed. No production database configuration or readiness formula was changed.

## Provenance finding

Repository history establishes that the prior application profile API created each `StudentSkill` row with `level: "BEGINNER"`. The profile input has a skills list but no proficiency-level input. The current API creates rows with `level: null`. This supports that values produced by the historical in-app profile flow were automatic placeholders.

The database has no per-row source field. Repository evidence cannot rule out rows changed through manual SQL or another external tool, and it cannot provide the current number of `BEGINNER` rows. That count remains unknown because database access is not authorized. The application profile update also replaces a student's declared skill rows when saving a profile, so the migration review does not claim those rows are durable against later profile edits.

## Revised migration and exact data impact

- Migration: `prisma/migrations/20261203143000_module3_declared_skill_levels/migration.sql`.
- Schema: `StudentSkill.level` is nullable in `prisma/schema.prisma`.
- Application write path: `src/app/api/profile/route.ts` calls `buildDeclaredSkillCreateData()` in `src/lib/profile-skills.ts`; new declarations are created with `level: null`.
- Migration operation: `ALTER TABLE "StudentSkill" ALTER COLUMN "level" DROP NOT NULL`.
- **StudentSkill rows transformed:** 0.
- **Snapshot rows created:** 0. The earlier snapshot column and `UPDATE` were removed from this pending migration; no legacy `BEGINNER` value is cleared.
- **Current database BEGINNER row count:** unknown; no query was run.

Because the migration performs no row update or delete, snapshot and transformation counts both equal zero. Existing NULL, BEGINNER, and other values remain as stored. The operation changes no row IDs, `studentProfileId`, `skillId`, or foreign keys. Existing `(studentProfileId, skillId)` uniqueness and relationships are unchanged.

## Repeat execution, failure, and recovery

The migration now contains one repeatable schema operation (`DROP NOT NULL`) and no inserts, updates, deletes, snapshot records, or new columns; a repeated execution will not create duplicate data. Prisma migration history also records successful application. The SQL wraps the operation in `BEGIN` / `COMMIT`, so PostgreSQL should roll back the schema change if a failure occurs before commit. This behavior has not been tested against a live or local PostgreSQL server in this review.

There is no down migration. Reapplying `NOT NULL` is not a safe automatic rollback after the application has stored NULL levels. Recovery should leave the column nullable; any future constraint reversal would first need a reviewed backfill for every NULL row. Existing student skill values need no restoration because this migration does not modify them.

## Module 3 separation and ordering

`StudentSkill` remains declared profile evidence. `SkillPerformance` remains assessment-derived and is rebuilt from completed attempts. Skill Gap Analysis uses measured score for proficiency/gap calculations; the declared level is exposed as declaration metadata and does not become assessment performance. The migration does not touch `SkillPerformance`, assessment history, career analyses, or gaps.

The Career Intelligence KB migration is timestamped `20261203120000`; Module 3 gap integrity follows at `20261203140000`; this migration is `20261203143000`, followed by score and role-threshold migrations. The ordering is consistent: the KB schema migration does not depend on or alter `StudentSkill`.

## Regression tests added

`tests/local/migration-safety.spec.ts` checks that:

- existing levels are not updated or deleted while the field is made nullable;
- no StudentSkill identifiers or relationships are rewritten;
- NULL and all non-NULL levels remain unchanged by the migration;
- the operation is transaction-wrapped and repeat execution creates no duplicate rows;
- declared `StudentSkill` remains separate from assessed `SkillPerformance`;
- the KB migration precedes this Module 3 migration.

These are static migration-contract checks. They do not inject a PostgreSQL failure or inspect actual database rows.

## Verification

- Local regression suite: **95 passed** in the latest run; the combined `npm test` run also passed 121 checks (95 local plus 26 offline API/browser).
- TypeScript: **passed**.
- Prisma schema validation: **passed**.
- ESLint on the updated migration tests: **passed**.
- `git diff --check`: **passed**, with existing line-ending conversion warnings in unrelated modified files.
- PostgreSQL rollback/failure injection: **not performed**.
- Current database `BEGINNER` count and development migration: **not performed**.

## Conditions before a development database test

1. In Neon Console, identify and verify the isolated development branch/endpoint and confirm it is not production.
2. Through the approved workflow, query the number of `StudentSkill` rows with `level = 'BEGINNER'` and record it as baseline information. This migration is expected to transform zero such rows.
3. Confirm a backup or restore point and a recovery owner.
4. Obtain separate approval before applying even this non-data-transforming migration.
5. In the approved isolated environment, test the successful migration and an intentional failure before commit; verify the schema rolls back on failure and all before/after StudentSkill row values and relationships match.

**Decision:** The prior destructive clearing is removed, so provenance ambiguity no longer causes data loss in this migration. The migration is **conditionally acceptable for future isolated development testing**, not approved for execution. Production remains out of scope.
