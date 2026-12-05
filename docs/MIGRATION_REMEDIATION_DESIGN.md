# Migration Remediation Design

**Status:** Corrected historical migration SQL and a read-only preflight were tested on disposable PostgreSQL only. Original migration checksums and state-specific compatibility handling are documented. No Neon endpoint was accessed. No Neon deployment or promotion occurred.

## Decision

**BLOCK database deployment.** The exact pending set is unknown. Before the current source correction, the local sequence contained these reproduced hazards:

1. The historical Assessment Engine migration fails on a populated `ResumeAnalysis` table. It discards legacy fields if it succeeds on an empty table.
2. The Career Intelligence migration creates `_LearningResourceSkills`, while current Prisma Client expects `_LearningResourceToSkill`. A linked relation query fails at runtime.
3. The removed-module migration can silently skip an archive payload conflict and then drop its source table. A local PostgreSQL test reproduced that data loss.

The five-index migration has also been corrected to validate exact definitions and safely create missing indexes. Failed Prisma ledger rows still require owner-reviewed recovery. Three historical SQL files have been corrected under [the migration history compatibility strategy](MIGRATION_HISTORY_COMPATIBILITY_STRATEGY.md). For a database that already applied the old file bytes, the custom preflight detects the changed checksum and stops; it does not treat the new SQL as retroactive repair. The intended Settings migration remains in the pending sequence and must not be deployed without reviewing every preceding migration.

## 1. ResumeAnalysis recovery paths

### If Phase 4 is pending on a populated table

The corrected in-tree Phase 4 migration keeps every legacy score/feedback column, adds list columns with empty-list defaults, leaves `sectionScore` nullable, and backfills `updatedAt` from `createdAt` before enforcing it. Disposable PostgreSQL testing confirmed the populated row and values survived. The local preflight intentionally still blocks a populated table before migration; a database owner must review the corrected file, checksum, exact target state and restore point before a separate approval can consider deployment.

The original SQL's populated-row failure and rollback remain historical evidence. A target whose ledger records the original checksum is not repaired by the updated source file; the preflight reports the checksum mismatch. If Phase 4 is already applied and old columns are gone, restore values only from a verified backup/archive. Do not infer state from local fixtures or rewrite the migration ledger.

### If Phase 4 is already applied

If the dropped columns are gone, a new migration cannot reconstruct their values. Restore them only from a verified pre-migration backup/archive and reconcile by `resumeId` and `id`. If the table is already in the new format, a forward consistency migration may repair the nullable array columns, but only after inspecting the target's NULL counts and reviewing their semantics.

### Array nullability reconciliation proposal

The original migration created `matchedSkills`, `missingSkills`, `detectedSkills`, `keywords`, and `recommendations` as nullable `TEXT[]`, while Prisma declares required list fields. Prisma 5.22 returned SQL NULL arrays as `[]` in a local test, and `migrate diff` did not report the physical difference; raw PostgreSQL writers can still store NULL. Corrected pending Phase 4 creates the list columns with non-null empty-list defaults; the later compatibility migration also normalizes an already-applied Phase 4 schema.

If the application contract is that a missing list means an empty list, a future migration can use this guarded sequence after reviewing the target NULL counts:

```sql
BEGIN;
ALTER TABLE "ResumeAnalysis"
  ALTER COLUMN "matchedSkills" SET DEFAULT ARRAY[]::TEXT[],
  ALTER COLUMN "missingSkills" SET DEFAULT ARRAY[]::TEXT[],
  ALTER COLUMN "detectedSkills" SET DEFAULT ARRAY[]::TEXT[],
  ALTER COLUMN "keywords" SET DEFAULT ARRAY[]::TEXT[],
  ALTER COLUMN "recommendations" SET DEFAULT ARRAY[]::TEXT[];

UPDATE "ResumeAnalysis" SET
  "matchedSkills" = COALESCE("matchedSkills", ARRAY[]::TEXT[]),
  "missingSkills" = COALESCE("missingSkills", ARRAY[]::TEXT[]),
  "detectedSkills" = COALESCE("detectedSkills", ARRAY[]::TEXT[]),
  "keywords" = COALESCE("keywords", ARRAY[]::TEXT[]),
  "recommendations" = COALESCE("recommendations", ARRAY[]::TEXT[])
WHERE "matchedSkills" IS NULL OR "missingSkills" IS NULL
   OR "detectedSkills" IS NULL OR "keywords" IS NULL OR "recommendations" IS NULL;

ALTER TABLE "ResumeAnalysis"
  ALTER COLUMN "matchedSkills" SET NOT NULL,
  ALTER COLUMN "missingSkills" SET NOT NULL,
  ALTER COLUMN "detectedSkills" SET NOT NULL,
  ALTER COLUMN "keywords" SET NOT NULL,
  ALTER COLUMN "recommendations" SET NOT NULL;
COMMIT;
```

This was **proposal SQL, not a checked-in migration** when the initial review was written; it is superseded by the later checked-in `20261205151000_resume_analysis_legacy_compatibility` migration and its disposable-database test. It still does not solve the historical `sectionScore NOT NULL` failure when Phase 4 is pending.

## 2. Career Intelligence relation-table correction

The local empty-history deployment created `_LearningResourceSkills`. The generated Prisma model queried `_LearningResourceToSkill`; after a linked fixture was written to the former, `learningResource.findMany({ include: { skills: true } })` failed because the expected table was absent.

Design a later forward migration that:

1. Verifies the actual columns, indexes and foreign keys on both relation-table names before changing either.
2. Creates the Prisma-expected `_LearningResourceToSkill` with the expected `(A, B)` unique key, `B` index and cascading foreign keys.
3. Copies all `(A, B)` pairs from `_LearningResourceSkills` using conflict handling only for identical pairs.
4. Checks that every source pair exists in the destination and that the source/destination counts reconcile.
5. Drops `_LearningResourceSkills` only after successful reconciliation, in the same transaction.
6. If the expected table already exists, validates its definition before reuse. Do not rely on `CREATE TABLE IF NOT EXISTS` alone to prove shape compatibility.

The schema-diff output also lists the four removed-module archive tables as extra tables because they are intentionally unmodeled by Prisma. Do not apply that diff blindly; it proposes dropping archived data. These archives need explicit retention/ownership documentation or Prisma models if future schema diffs must manage them safely.

## 3. Removed-module archive conflict protection

The historical cleanup migration cannot be made safe by a later timestamped migration if it is the next pending migration. Its `ON CONFLICT (id) DO NOTHING` is safe only when any existing same-ID archive row is identical to the source row.

Before applying that exact migration set, run a read-only preflight for each source/archive pair (`JobOpportunity`, `JobRecommendation`, `JobApplication`, `Notification`) that reports:

- source count;
- source rows missing from archive;
- same-ID rows with different complete row payloads;
- archive rows with IDs absent from source (classify these as prior archival data, not source matches).

Use the source schema and archive schema to compare all columns, not just IDs. Any same-ID payload mismatch is a **hard stop**. A backup is not a substitute for resolving the conflict, but it is required to recover if a faulty archive/drop already occurred. Freeze schema changes for the review/deploy window and confirm the preflight is against the exact verified branch. The migration's PostgreSQL transaction ensures its own SQL rolls back on SQL errors; the reproduced conflict does not raise an error, so transactionality does not prevent this silent omission.

## 4. Index migration failure and retry procedure

The migration creates five indexes with plain `CREATE INDEX`. Local testing showed:

- A pre-existing same-name index makes deployment fail with `42P07`.
- Prisma CLI 5.22.0/PostgreSQL 18.6 rolls back index statements created earlier in the same failed migration file.
- The failed row remains in `_prisma_migrations`; another `migrate deploy` fails with `P3009` until resolved.
- Creating all five exact indexes manually, verifying their definitions, and then marking the migration applied with `migrate resolve --applied` produced an up-to-date status in the isolated fixture.

The original migration failed with `42P07` when an index name already existed and did not safely recognize partial state. Corrected pending SQL now uses `CREATE INDEX IF NOT EXISTS` only as a creation step, then validates table, ordered key columns, access method, uniqueness, validity/readiness, ordering options, collation, opclass, predicate, and expressions inside a transaction. A wrong definition aborts without deleting or replacing that index. The preflight reports `pg_get_indexdef`, permits exact or missing indexes, and blocks incompatible definitions. For a real failed migration row, inspect the ledger and catalog, repair only with owner approval, and resolve the failed row only after confirming the transaction's actual result. Do not blindly mark applied.

## 5. Disposable PostgreSQL tests performed

All tests ran against a new temporary PostgreSQL 18.6 cluster on `127.0.0.1:55439`, created for this review, and used Prisma 5.22.0. No Neon endpoint or existing local PostgreSQL service was used.

| Scenario | Result |
|---|---|
| Fresh empty database, all 24 local migrations | **PASS** — all 24 applied. |
| Populated legacy ResumeAnalysis, then Phase 4 | **BLOCK reproduced** — `23502`; old row/values retained; complete migration file rolled back; migration ledger recorded failure. |
| Same-ID archive payload conflict, then cleanup migration | **FAIL reproduced** — migration applied, source table dropped, stale archive payload remained, source payload lost. |
| Existing index name, then index migration | **BLOCK reproduced** — `42P07`; earlier statement index rolled back; failed ledger entry blocks retry with `P3009`. |
| Verified index recovery in disposable DB | **PASS** — all five exact indexes existed, `migrate resolve --applied` recorded the verified migration, and status reported up to date. |
| Prisma LearningResource-to-Skill relation query after KB migration | **FAIL reproduced** — expected table `_LearningResourceToSkill` did not exist. |
| Prisma array read from nullable SQL list fields | **PASS with schema caveat** — Prisma returned `[]`; PostgreSQL columns remain nullable. |

These tests establish behavior only for the local PostgreSQL/Prisma versions recorded above. They do not establish Neon migration state, Neon transactional behavior, production row counts, target schema, branch identity, or a backup/restore point.

## 6. Next validation gates

1. Keep Neon untouched. Independently verify project, branch, complete endpoint ID, database and restore point.
2. Capture a read-only migration status from the verified target and list exact pending/failed names.
3. Compare the target migration ledger and schema with the specific state branches above. Check actual ResumeAnalysis counts/columns, cleanup archives/source states and all five index definitions.
4. Have the database owner approve the recovery path for any failed historical migration before using `migrate resolve` or custom SQL.
5. Correct and test the KB relation table before importing Career Intelligence data or using ORM skill-resource relations.
6. Run the exact approved sequence against a disposable clone matching the target state, including populated/empty ResumeAnalysis, archive conflict and retry cases.
7. Obtain separate approval naming the exact migrations and verified development target before any Neon deployment. Main/production remains a distinct review and approval.

## 7. Local remediation implementation (2026-12-05)

Two forward migrations were added, and two historical migration files were corrected under the checksum compatibility strategy:

- `20260926150140_phase4_assessment_engine`: wraps the full migration in a transaction, keeps all legacy score and feedback columns, adds new list fields with safe empty defaults, leaves `sectionScore` nullable, and backfills `updatedAt` from `createdAt` before enforcing it.
- `20261205120000_remove_unlisted_job_and_notification_modules`: locks source and archive tables, validates matching column shape and same-ID payload equality before inserts, verifies all source rows after inserts, and drops source tables only after reconciliation.

- `20261205150000_reconcile_learning_resource_skill_relation`: validates both relation-table shapes, creates/validates Prisma's expected `_LearningResourceToSkill` indexes and cascading foreign keys, copies legacy pairs, verifies reconciliation, then drops the old relation table in the same transaction.
- `20261205151000_resume_analysis_legacy_compatibility`: leaves legacy `sectionScore` values unmeasured (`NULL`), and normalizes nullable legacy arrays to empty arrays before setting the list fields `NOT NULL`.

`ResumeAnalysis.sectionScore` is nullable in Prisma and the dashboard preserves that state as “not measured”; it does not infer a score from a differently defined legacy field. A local `db:migrate:preflight` script reports identity, pending/failed/checksum state and known blockers. It refuses non-local targets by default; remote read-only use requires the explicit `CAREERFORGE_ALLOW_REMOTE_READONLY_PREFLIGHT=1` opt-in. It never deploys or resolves migrations.

The fresh disposable database accepted all 26 migrations, including both new migrations. Additional disposable PostgreSQL fixtures established:

- A populated old relation table copied its resource/skill pair; Prisma's `LearningResource.skills` include query returned that skill.
- Running the relation SQL again succeeded. When both relation tables held the same pair, it deduplicated the pair, verified reconciliation, and removed the old table.
- An orphaned source pair failed on the new foreign key; the transaction rolled back and retained the source table while removing the partially created target table.
- The ResumeAnalysis compatibility SQL preserved existing scores, list values, and a `NULL` section score, while converting SQL-NULL list values to empty arrays.
- The local preflight reported all 26 migrations applied with no blockers on the disposable target, and refused a non-local hostname before attempting a connection.
- Simulated pending index migrations accepted five exact indexes and a four-of-five partial state; the corrected migration validated exact indexes and recreated the missing index. A same-name wrong-definition index produced `INDEX_DEFINITION_MISMATCH_BEFORE_MIGRATION`; migration SQL failed transactionally and succeeded after the index was reviewed and corrected.
- Simulated pending cleanup with one same-ID/different-payload archive row produced `ARCHIVE_PAYLOAD_CONFLICT` and reported its source/archive row counts; no deployment was performed.
- A populated legacy `ResumeAnalysis` with Phase 4 pending was blocked by `POPULATED_RESUME_ANALYSIS_BEFORE_PHASE4`; its score and feedback remained unchanged.
- A simulated applied ledger row with the documented original Phase 4 checksum was blocked by `APPLIED_MIGRATION_CHECKSUM_MISMATCH`.
- Corrected cleanup SQL rejected a stale same-ID archive payload before inserts/drops. A separate failure caused after archival inserts (a dependent view blocking a source drop) rolled back all inserted archive rows and retained sources; after removing the dependency, retry completed and preserved archive rows.
- Corrected Phase 4 SQL applied to a populated legacy row, retained legacy scores/feedback and the Resume relationship, left `sectionScore` NULL, initialized new arrays, and backfilled `updatedAt` from `createdAt`.

These tests cover the corrected SQL and preflight behavior on PostgreSQL 18.6 / Prisma 5.22.0. The corrected Phase 4 SQL is safe for a populated database only if the migration is genuinely pending and its exact preconditions match. An already-applied original checksum or a failed/drifted ledger remains blocked for owner-reviewed recovery. The fresh sequence alone is not upgrade-safety approval.

Still outstanding: invalid concurrent-index remnants and wrong collations/opclasses need dedicated catalog fixtures, and the exact migration history/data shape on any future development target remains unknown. Failed-ledger blocking, populated Phase 4 blocking, and old-checksum blocking have now been exercised on disposable PostgreSQL. The corrected SQL is not approval to deploy. Keep the overall decision **BLOCK**.

**Current decision: BLOCK.** No deployable pending set is known, no Neon database has been inspected, and databases that applied either original historical checksum require separate reconciliation.
