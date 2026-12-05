# ResumeAnalysis Migration Safety Review

**Review date:** 2026-12-05 (updated after disposable PostgreSQL verification)  
**Scope:** Local schema, migration SQL, lockstep application consumers, offline static checks, and disposable PostgreSQL tests. No Neon or production database was contacted.

## Decision

**PASS WITH CONDITIONS for the corrected SQL when Phase 4 is pending; BLOCK for any target whose migration history is unknown or records the original checksum.** A populated disposable PostgreSQL test confirmed the corrected SQL preserves legacy values and uses a nullable `sectionScore`. The corrected source has a different checksum from the original; the preflight stops on already-applied old bytes. No Neon or production migration state or row count is verified.

## Current corrected source status

The Phase 4 migration was changed under `docs/MIGRATION_HISTORY_COMPATIBILITY_STRATEGY.md`: legacy score/feedback columns are retained, list columns receive empty-list defaults, `sectionScore` stays nullable, `updatedAt` is backfilled from `createdAt`, and the complete file is transactional. A populated PostgreSQL 18.6 fixture retained `overallScore=81`, `contentScore=70`, `structureScore=65`, `feedback`, the resume relation, and a `NULL` section score after the migration. The old checksum remains documented; an already-applied database using it requires separate reconciliation and must not run on assumptions about the new file.

## Migration lineage

1. `20260809173538_init/migration.sql` creates `ResumeAnalysis` with `id`, unique `resumeId`, seven integer score columns (`overallScore`, `atsScore`, `contentScore`, `structureScore`, `skillsScore`, `keywordScore`, `readabilityScore`), nullable `feedback`, and `createdAt`.
2. It creates a unique index on `resumeId`, a normal index on that column, and a foreign key to `Resume(id)` with `ON DELETE CASCADE ON UPDATE CASCADE`.
3. `20260926150140_phase4_assessment_engine/migration.sql` is the only later migration that changes `ResumeAnalysis`. No later checked-in migration mentions that table.
4. The current Prisma model replaces the old score/feedback representation with `atsScore`, arrays and summaries, required `sectionScore`, and required `updatedAt`. The current API upserts this representation; no legacy-column fallback was found.

The local migration directory establishes ordering only. It does not establish the migration status of a live database.

## Exact risks

At lines 32–48, Phase 4 issues one `ALTER TABLE "ResumeAnalysis"` that drops `contentScore`, `feedback`, `keywordScore`, `overallScore`, `readabilityScore`, `skillsScore`, and `structureScore`, then adds new fields. The two required additions are:

```sql
ADD COLUMN "sectionScore" INTEGER NOT NULL,
ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL;
```

Neither has a default or preceding backfill. If `ResumeAnalysis` contains rows, PostgreSQL cannot populate these non-null columns from the migration, so the `ALTER TABLE` fails. The statement's combined drops/additions do not partially persist on failure. Additionally, an actual disposable PostgreSQL 18.6 test using Prisma CLI 5.22.0 ran the full migration against one legacy row and showed the entire migration file rolled back: legacy values remained, and earlier enum creation and Resume alterations were absent. Prisma recorded the migration as failed. This is verified for that runner/version combination only; inspect the actual schema and `_prisma_migrations` ledger on any real target, especially if SQL was applied outside that runner or the ledger is inconsistent.

If the table is empty and the `ALTER TABLE` succeeds, all seven old columns and their historical values are irreversibly removed by this migration. This is **data loss by design** for the old analysis data. It preserves `id`, `resumeId`, `atsScore`, `createdAt`, and the existing unique index/FK, but it does not preserve the dropped values.

No table recreation or foreign-key rewrite is present in this migration. `ResumeAnalysis.resumeId` remains the relation key in the current schema, with cascade deletion. Resume/student ownership links are not modified by this statement. The disposable PostgreSQL failure test confirmed the legacy record remained linked to its Resume. Runtime state of these constraints on Neon still requires target schema verification.

## Compatibility and impact

- `sectionScore` is not semantically equivalent to any one old score without a product-approved mapping. It must not be guessed from `structureScore`.
- `updatedAt` could be initialized from `createdAt` as a factual timestamp for a legacy record, but the migration does not do this.
- Current analyze API uses `upsert` with the new representation; current consumers read `atsScore`, `sectionScore`, skills and summaries. They have no dual-schema logic for the old columns.
- The SQL adds list columns as nullable, although the current Prisma model declares required lists. In the disposable test, Prisma Client 5.22 read SQL NULL arrays as empty arrays and `prisma migrate diff` did not report the physical nullability difference. PostgreSQL still permits direct SQL writers to store NULL, so a forward consistency migration should either backfill/set defaults/set NOT NULL after confirming NULL semantics, or deliberately make the application model nullable and handle NULL throughout. Do not infer list nullability from Prisma diff alone.
- The `atsScore` column is retained, but the old `overallScore` and component scores/feedback are dropped.
- Existing `Resume` rows and `ResumeAnalysis` references are not copied or deleted by this migration. A missing `Resume` row is prevented by the existing FK when constraints are present.

## Proposed preservation strategy — review only

Do not run or add this SQL as-is. It is a sketch for a DBA/product review, intended to run **before** the destructive historical change only when a target is confirmed to have the original schema and before the Phase 4 migration is marked applied. Because migration ordering means a later corrective migration cannot execute before this failing historical migration, this design requires an explicitly approved migration-recovery plan; it is not a drop-in later Prisma migration.

First, preserve old values and add replacement fields as nullable. This preserves the original key and FK by leaving the source table in place. Keep the archive table through the validation/reconciliation window. Do not set `sectionScore` from `structureScore` unless product owners approve that semantic mapping.

```sql
-- PROPOSAL ONLY. Preconditions: original schema verified; backup verified;
-- target branch isolated; transaction/recovery procedure approved.
BEGIN;

CREATE TABLE IF NOT EXISTS "ResumeAnalysisLegacyArchive" (
  "resumeId" TEXT PRIMARY KEY,
  "id" TEXT NOT NULL,
  "overallScore" INTEGER NOT NULL,
  "atsScore" INTEGER NOT NULL,
  "contentScore" INTEGER NOT NULL,
  "structureScore" INTEGER NOT NULL,
  "skillsScore" INTEGER NOT NULL,
  "keywordScore" INTEGER NOT NULL,
  "readabilityScore" INTEGER NOT NULL,
  "feedback" TEXT,
  "createdAt" TIMESTAMP NOT NULL,
  "archivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ResumeAnalysisLegacyArchive_resumeId_fkey"
    FOREIGN KEY ("resumeId") REFERENCES "Resume"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

INSERT INTO "ResumeAnalysisLegacyArchive" (
  "resumeId", "id", "overallScore", "atsScore", "contentScore",
  "structureScore", "skillsScore", "keywordScore", "readabilityScore",
  "feedback", "createdAt"
)
SELECT "resumeId", "id", "overallScore", "atsScore", "contentScore",
       "structureScore", "skillsScore", "keywordScore", "readabilityScore",
       "feedback", "createdAt"
FROM "ResumeAnalysis"
ON CONFLICT ("resumeId") DO NOTHING;

ALTER TABLE "ResumeAnalysis"
  ADD COLUMN "detectedSkills" TEXT[],
  ADD COLUMN "educationSummary" TEXT,
  ADD COLUMN "experienceSummary" TEXT,
  ADD COLUMN "keywords" TEXT[],
  ADD COLUMN "matchedSkills" TEXT[],
  ADD COLUMN "missingSkills" TEXT[],
  ADD COLUMN "projectSummary" TEXT,
  ADD COLUMN "recommendations" TEXT[],
  ADD COLUMN "sectionScore" INTEGER,
  ADD COLUMN "updatedAt" TIMESTAMP(3);

UPDATE "ResumeAnalysis"
SET "updatedAt" = "createdAt"
WHERE "updatedAt" IS NULL;

COMMIT;
```

This sketch deliberately leaves `sectionScore` nullable because there is no validated mapping from the old score set. A coordinated application/schema change must tolerate nullable legacy section scores or recompute analysis before enforcing `NOT NULL`. Exact archive retention, archival FK behavior, rerun policy, Prisma `_prisma_migrations` recovery, lock impact, and row-count assertions must be designed and reviewed before any execution. `ON CONFLICT DO NOTHING` is only safe after checking archived/source values match; it is not a substitute for reconciliation.

If Phase 4 was already applied, this archive cannot recover values already dropped. Recovery would require a verified backup/restore source. Do not rerun or edit the historical migration based on this report.

## Local tests performed

Added `tests/local/resume-analysis-migration-safety.spec.ts`. It statically checks the initial relationship, exact dropped columns, required fields without defaults, lack of explicit transaction, absence of later `ResumeAnalysis` migration edits, and current model shape. A separate disposable local PostgreSQL 18.6 test with Prisma CLI 5.22.0 applied the first two migrations, inserted one legacy ResumeAnalysis row, and attempted Phase 4. The migration failed with `23502`, rolled back all earlier DDL in that migration file, retained the old row and score/feedback values, and recorded the migration as failed. This does not verify any live Neon state or recovery behavior on a different runner version.

## Remaining before any Neon testing

1. Verify branch identity, endpoint, and non-production status in Neon Console; do not infer them from a URL name.
2. Verify a restorable backup/restore point.
3. With separately approved read-only access, record migration status, table/column shape, row counts, null counts, FK/index definitions, and confirm whether the historical migration is pending/applied/failed. No values or counts are known from this review.
4. Review the exact recovery plan with a database owner; confirm archive/source row counts and reconcile every `resumeId` before and after preservation.
5. Extend disposable PostgreSQL testing to include archive mismatch recovery, Prisma relation-name correction, exact array nullability transition, and the owner-approved ResumeAnalysis recovery path. A full empty-history deploy and populated-row failure case were tested locally; restore and a generalized recovery path were not.
6. Test the deployed application/schema compatibility across the transition, including NULL `sectionScore`, and explicitly approve old-score mapping or recomputation.

**Status:** Historical migration safety **FAIL as written for a populated table**; local PostgreSQL behavior was verified for Prisma 5.22.0/PostgreSQL 18.6; live status, counts, schema and backup **NOT VERIFIED**; development execution **NOT AUTHORIZED** by this audit.
