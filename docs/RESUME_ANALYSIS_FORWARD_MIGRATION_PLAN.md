# ResumeAnalysis Forward Migration Plan

**Status:** The recovery sketch below remains design-only. The historical Phase 4 SQL is corrected in the working tree and tested against populated disposable PostgreSQL; separate forward compatibility migration is also tested only on disposable PostgreSQL. Neither has been run on a user/Neon database. See `MIGRATION_HISTORY_COMPATIBILITY_STRATEGY.md` for old-checksum handling.  
**Review date:** 2026-12-05 (updated after remediation implementation and disposable PostgreSQL verification)  
**Decision:** **BLOCKED pending target migration-state verification and an approved Prisma recovery procedure.**

## Scope and key limitation

The migration `20260926150140_phase4_assessment_engine` runs before any later migration. Its corrected source preserves legacy columns, adds safe list defaults, leaves section score nullable, and backfills `updatedAt`. A new timestamped migration still cannot run before it. Databases that already applied the original bytes have a different checksum and require owner-reviewed reconciliation; a database owner must not mark the old migration applied without a recovery that accounts for the entire file, including enum, Resume, and Assessment changes.

If the original historical SQL already succeeded, its dropped values cannot be recovered by a new migration. Recovery then requires a verified backup or other authoritative archive. The corrected SQL keeps the old columns, but cannot recreate values lost by the original bytes.

If Phase 4 succeeded with the original bytes, the legacy values requiring backup/archive recovery are exactly `overallScore`, `contentScore`, `structureScore`, `skillsScore`, `keywordScore`, `readabilityScore`, and `feedback`. `atsScore`, `id`, `resumeId`, and `createdAt` were not dropped by that statement. The corrected bytes retain the legacy fields. This distinction follows the migration SQL and checksums; it does not establish which values existed in a target.

The SQL below is a **review-only compatibility/recovery sketch** for a target proven to still contain the original columns and relations. It is not checked into `prisma/migrations` and must not be run directly. It is not a drop-in fix for an environment that already applied the original migration checksum. A separate migration, `20261205151000_resume_analysis_legacy_compatibility`, makes the current `sectionScore` nullable and aligns legacy list fields with Prisma after Phase 4 has applied; it does not repair an already-applied historical checksum. A database owner must determine how to reconcile Prisma migration history and safely apply all required unrelated schema changes.

## Decision by historical migration state

| Target state (must be established from ledger and live schema) | Expected consequence | Can this proposed later migration safely follow it? | Required decision |
| --- | --- | --- | --- |
| Fresh database; migrations not applied | The initial migration creates an empty legacy table; corrected Phase 4 retains the legacy fields and adds the new representation safely. The full checked-in 24-migration history passed on a disposable PostgreSQL 18.6 database with Prisma CLI 5.22.0. The later 26-migration sequence also passed on a disposable instance. | No reason to insert the recovery sketch into history; the corrected migration keeps legacy values. | Keep database deployment blocked until exact target status and all other findings are reviewed. |
| Initial migration applied; Phase 4 pending; `ResumeAnalysis` empty | Corrected Phase 4 keeps the legacy values and creates the new representation. The fresh full-history local deploy exercised this state. | The later compatibility migration is not a substitute for Phase 4; the corrected Phase 4 file must be pending with its repository checksum. | Verify exact target checksum, full history, schema and restore point before separate deployment approval. |
| Initial migration applied; Phase 4 pending; `ResumeAnalysis` populated | The original SQL failed on required fields with no defaults and Prisma 5.22/PostgreSQL 18.6 rolled the file back. The corrected working-tree SQL was separately applied to a populated disposable schema: legacy columns/values and relation remained, lists were initialized, `sectionScore` stayed NULL, and `updatedAt` used `createdAt`. | The later compatibility migration cannot run first; the corrected Phase 4 file must be the pending migration whose checksum is in the repository. The local preflight deliberately blocks populated data pending target-specific review. | Verify the exact target checksum, full prior history, schema and restore point; approve the complete corrected migration, not only its ResumeAnalysis statement. Old applied bytes remain a separate recovery case. |
| Phase 4 failed/in progress | The original SQL's populated-row failure rolled back all statements in the tested Prisma CLI 5.22.0 + PostgreSQL 18.6 run. The corrected source was separately tested on populated data. Manual SQL execution, different runner versions, or inconsistent ledger state can still produce other shapes. | **Unknown until inspected.** Never infer target state from a local test or failed command alone. | Compare `_prisma_migrations` status/checksum to actual tables, columns, indexes, constraints, enum types and created tables; obtain DBA recovery review before retry or resolve. |
| Phase 4 marked applied and schema matches current Prisma model | Inspect the applied checksum. The corrected SQL retains the legacy fields as extra columns; the original SQL dropped them. | The corrected checksum means legacy fields should still be present. The original checksum cannot be repaired by later SQL. | Compare actual columns/data to the checksum and expected schema. For original bytes, restore legacy values only from a verified backup/archive reconciled by `resumeId`/`id`; do not fabricate values. |
| Ledger says applied but schema differs, or schema is manually ahead of ledger | Migration ledger is not sufficient evidence of actual schema. A partially/manual-upgraded target may have missing legacy fields, duplicate columns, or changed constraints. | **No generic plan applies.** | Treat as drift. Inventory actual schema and recover from verified backup/owner-approved reconciliation. Do not replay the whole historical file blindly. |

The table is a static decision aid, not a database status report. This workspace has not inspected any target's ledger, row counts, schema, or backup.

## Legacy-to-current mapping

| Legacy field | Original nullability/type | Current equivalent | Preservation decision |
| --- | --- | --- | --- |
| `overallScore` | `INTEGER NOT NULL` | None. Current `atsScore` is calculated as skill match + section score and is not the same overall rubric. | Preserve original; do not copy into `atsScore`. |
| `atsScore` | `INTEGER NOT NULL` | `atsScore INTEGER NOT NULL` | Same named value remains in current schema. Confirm it is not overwritten during any recovery. |
| `contentScore` | `INTEGER NOT NULL` | None | Preserve original; no justified mapping. |
| `structureScore` | `INTEGER NOT NULL` | `sectionScore` is conceptually nearby, but it measures detected section presence and is not established as equivalent. | Preserve original; leave new `sectionScore` NULL until recalculated or its meaning is reviewed. |
| `skillsScore` | `INTEGER NOT NULL` | `matchedSkills` / `missingSkills` arrays | Not equivalent: arrays cannot reproduce a prior score/rubric. Preserve original. |
| `keywordScore` | `INTEGER NOT NULL` | `keywords` array | Not equivalent: terms do not reconstruct the score. Preserve original. |
| `readabilityScore` | `INTEGER NOT NULL` | None | Preserve original; no justified mapping. |
| `feedback` | nullable `TEXT`, original Prisma comment describes a JSON string of detailed feedback | `recommendations`, section summaries | No lossless mapping is established. Preserve original byte/string content; do not parse or transform without validating historical formats. |

The initial migration creates new fields absent from the old model: `detectedSkills`, `matchedSkills`, `missingSkills`, `keywords`, `recommendations` (`TEXT[]`); nullable `educationSummary`, `experienceSummary`, `projectSummary`; required `sectionScore`; and required `updatedAt`. The current Prisma model has the first five arrays as required, summaries nullable, `sectionScore Int`, `createdAt` with a default, and `updatedAt @updatedAt`.

`id` (primary key), `resumeId` (unique), `atsScore`, and `createdAt` persist across the schema shape. `ResumeAnalysis.resumeId -> Resume.id` is `ON DELETE CASCADE ON UPDATE CASCADE`; the `Resume` itself references `StudentProfile` with `ON DELETE CASCADE`. The `resumeId` unique index and normal index exist in the initial migration. Do not recreate the source table or replace its key/FK as part of this plan.

## Historical application usage evidence

The initial Prisma schema documents `feedback` as a JSON string of detailed feedback. In the locally available Git snapshot at the initial data-model commit and immediately before the Phase 4 assessment migration, I found no resume application/API reads or writes of `overallScore`, `contentScore`, `structureScore`, `skillsScore`, `keywordScore`, `readabilityScore`, or persisted `feedback`; those versions read/write `atsScore` and, in the newer implementation, the new career analysis fields. This does not prove production records are empty, valueless, or safe to delete. The table schema allowed these persisted values, and the target data and migration state are unknown.

## Expand and preserve strategy

If the original schema is confirmed and a migration recovery plan is approved:

1. Take and verify a restorable backup; inspect migration history and source schema first.
2. Preserve legacy values in their existing columns. Optionally create a separate archive table keyed by `resumeId` before any eventual cleanup. Validate each archived row against its source row; `ON CONFLICT DO NOTHING` alone is not sufficient.
3. Add new fields with safe transition semantics. Do not invent score values. Make `sectionScore` nullable and treat NULL as “not measured under the new section rubric.” Populate `updatedAt` from `createdAt`, which is the factual creation time, before setting it required.
4. Use empty arrays only as “no new-format analysis has been recorded,” and ensure application/UI logic does not display them as proof that the resume has no skills. The nullable `sectionScore` (or a dedicated analysis-version marker) must distinguish legacy rows.
5. Coordinate Prisma model and application compatibility before application rollout. Current code assumes `sectionScore` is an integer and arrays are present. The transition must support legacy rows and display “not reanalyzed” where appropriate.
6. Keep all legacy score/feedback columns through the compatibility and retention period. A future cleanup would require a separately reviewed archive comparison, retention approval, and explicit destructive change.

## Review-only SQL sketch

This is intentionally not a complete Prisma migration. Preconditions: exact source schema verified; backup restore verified; isolated disposable target; database owner approves a recovery method for the earlier migration; source and archive counts are checked; app transition supports legacy rows. The SQL never drops legacy columns or recreates `Resume`/`ResumeAnalysis`.

```sql
-- REVIEW ONLY. Do not execute directly or place in prisma/migrations yet.
BEGIN;

CREATE TABLE "ResumeAnalysisLegacyArchive" (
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
  "createdAt" TIMESTAMP(3) NOT NULL,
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
FROM "ResumeAnalysis";

-- Abort the transaction if there is any source/archive count or payload mismatch.
DO $$
BEGIN
  IF (SELECT COUNT(*) FROM "ResumeAnalysis") <>
     (SELECT COUNT(*) FROM "ResumeAnalysisLegacyArchive") THEN
    RAISE EXCEPTION 'ResumeAnalysis archive count mismatch';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "ResumeAnalysis" AS source
    LEFT JOIN "ResumeAnalysisLegacyArchive" AS archive USING ("resumeId")
    WHERE archive."resumeId" IS NULL
       OR ROW(source."id", source."overallScore", source."atsScore",
              source."contentScore", source."structureScore", source."skillsScore",
              source."keywordScore", source."readabilityScore", source."feedback",
              source."createdAt")
          IS DISTINCT FROM
          ROW(archive."id", archive."overallScore", archive."atsScore",
              archive."contentScore", archive."structureScore", archive."skillsScore",
              archive."keywordScore", archive."readabilityScore", archive."feedback",
              archive."createdAt")
  ) THEN
    RAISE EXCEPTION 'ResumeAnalysis archive payload mismatch';
  END IF;
END $$;

ALTER TABLE "ResumeAnalysis"
  ADD COLUMN "detectedSkills" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "educationSummary" TEXT,
  ADD COLUMN "experienceSummary" TEXT,
  ADD COLUMN "keywords" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "matchedSkills" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "missingSkills" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "projectSummary" TEXT,
  ADD COLUMN "recommendations" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "sectionScore" INTEGER,
  ADD COLUMN "updatedAt" TIMESTAMP(3);

UPDATE "ResumeAnalysis"
SET "updatedAt" = "createdAt"
WHERE "updatedAt" IS NULL;

ALTER TABLE "ResumeAnalysis"
  ALTER COLUMN "updatedAt" SET NOT NULL;

COMMIT;
```

**Idempotency:** This SQL is intentionally one-shot, not safe for manual replay (`CREATE TABLE` and `ADD COLUMN` will fail on replay). That is preferable to silent acceptance of a stale/wrong archive shape. The approved runner/recovery procedure must use migration history to prevent duplicate application; interrupted execution must be diagnosed before retry. Do not add broad `IF NOT EXISTS` clauses without validating existing object definitions and source/archive equality.

The defaults on new arrays are only structural placeholders for old rows; application logic must use the NULL `sectionScore` to show that no new-format analysis exists. Do not show “none found” based solely on these placeholder arrays. `updatedAt = createdAt` is defensible as a legacy timestamp. `sectionScore` intentionally remains NULL. Before applying this sketch, align the Prisma model and app so that old rows are safe to fetch; the currently checked-in model/UI are not yet compatible with NULL `sectionScore`.

## Rollback and recovery

- PostgreSQL transaction rollback can undo the statements in this proposed transaction if the SQL is run in the supported target and no external operation is involved. This has not been tested against PostgreSQL.
- If a transaction is interrupted, inspect actual schema and the migration ledger before retrying; do not infer rollback from a client error.
- If the historical Phase 4 migration is marked applied and old columns are gone, restore legacy fields from a verified backup into an archive keyed by `resumeId`; do not fabricate replacements.
- If it is pending or failed before the destructive `ALTER TABLE`, the historical migration ordering still blocks this later plan. A database owner must approve a recovery that covers all statements in the historical file and Prisma migration ledger. Do not use `migrate resolve` or mark applied without a verified equivalent schema and preserved values.
- Keep archive retention and restore procedure documented. Preserve `ResumeAnalysis` identity and `resumeId` links throughout.

### Backup and restore acceptance criteria

Before a future rehearsal, the owner must identify the exact pre-migration recovery point and retention period; restore it into a separate disposable database; verify table and row counts; compare the full legacy row payloads (`id`, `resumeId`, all seven score values, `feedback`, `createdAt`); prove that resume/student relationships resolve; and record an operator-approved restore runbook. A backup object existing in the console is insufficient without a successful isolated restore. Where legacy columns were already dropped, an archive extract must be compared by `resumeId` and `id` to prevent restoring values onto the wrong resume.

### Rehearsal acceptance criteria

The local review tested a fresh empty full-history deployment and one populated-row failure/rollback case on PostgreSQL 18.6 with Prisma 5.22.0. It did not test restore, the proposed custom recovery SQL, a representative populated application dataset, or any Neon endpoint. Further authorized rehearsal should include NULL `feedback`, varied score values, multiple resumes linked to different students, a row with NULL/new-analysis state where supported, exact payload comparisons, FK checks, and successful restore/retry procedures.

## Static tests and remaining unknowns

The offline tests in `tests/local/resume-analysis-migration-safety.spec.ts` inspect the historical SQL, schema and this proposed SQL text. They do not execute SQL or prove transaction semantics, row counts, idempotency against a database, constraints, or lock duration.

Unknown: live migration status; whether Phase 4 was applied, failed, or partially applied; row counts; existing schema/index/FK definitions; backup availability; exact deployed application versions; target PostgreSQL version; whether any external process consumed legacy score/feedback fields; operational migration recovery policy.

**Decision:** Proposed approach preserves values on a verified original-schema target, but is **NOT READY** as a deployable forward migration. Development DB testing remains blocked pending target identity, restore point, migration-state verification, compatible app/schema transition and owner-approved recovery plan.
