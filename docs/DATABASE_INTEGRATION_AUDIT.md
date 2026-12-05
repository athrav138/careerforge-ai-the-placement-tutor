# Database Integration Audit

**Date:** 2026-12-04  
**Phase:** A — source schema/migration inspection  
**Database boundary:** No database endpoint was contacted; no Prisma command, migration, import, seed, query, or write was executed.

## Source facts

- The runtime uses Prisma with PostgreSQL; the schema is `prisma/schema.prisma` and the current tree contains 21 migration directories.
- The five `20261203...` Career Intelligence/Module 3 migrations are untracked local work. Their existence says nothing about any remote migration history.
- `20260926150140_phase4_assessment_engine/migration.sql` explicitly drops seven `ResumeAnalysis` columns and adds two required columns without defaults. Whether it has run, how many rows it affected, and whether any old values can be recovered are unknown.
- `20261203143000_module3_declared_skill_levels/migration.sql` only drops the `NOT NULL` constraint on `StudentSkill.level`; it does not alter existing row values. This is verified from local SQL only.
- Schema compatibility helpers detect missing-table/column errors and some services implement legacy fallbacks. Coverage is partial and requires disposable PostgreSQL validation.
- Career Intelligence catalog data files and import scripts exist. Import execution is prohibited without operation-specific authorization.

## Unknown external state

The target database identity, branch ownership, endpoint, migration history, baseline row counts, data correctness, backup/restore point, and PostgreSQL rollback behavior are all unknown in this audit. Existing documents contain historical and conflicting target/test claims; they are not authoritative proof of the current database.

## Gate

Do not run `prisma migrate`, seed, import, cleanup, or integration scripts. Before any future database operation, verify the exact isolated target in Neon Console, confirm it is not production, establish a restorable backup, review expected affected rows, and obtain separate approval for the exact operation. Prefer disposable local PostgreSQL for migration/rollback tests after command behavior is reviewed.

**Phase A status:** Schema/migration source reviewed; database compatibility and data recovery remain unverified. See [database compatibility audit](DATABASE_COMPATIBILITY_AUDIT.md), [ResumeAnalysis safety review](RESUME_ANALYSIS_MIGRATION_SAFETY_REVIEW.md), and [forward migration plan](RESUME_ANALYSIS_FORWARD_MIGRATION_PLAN.md).
