# Historical Migration Compatibility Strategy

**Status:** Proposed source-history correction; no remote database state has been inspected. Neon and production remain blocked.

## Why these two historical files are being corrected

The Phase 4 migration fails on populated `ResumeAnalysis` rows and drops seven legacy values on empty tables. The removed-module cleanup can silently preserve a conflicting archive row and then drop the source. No later timestamped migration can prevent either defect when one of these migrations is the next pending migration.

The corrected SQL is intended only for databases where the migration is independently confirmed **pending** and no part of it has been manually applied. If a migration is already applied, the updated source checksum differs from the original and preflight must stop. If it is failed/in progress or the database schema is ahead of the ledger, preflight must also stop for owner-reviewed recovery. Never resolve a checksum mismatch by rewriting `_prisma_migrations` or marking a migration applied without matching the complete resulting schema.

## Original source checksums

These SHA-256 digests identify the SQL that existed before this correction:

| Migration | Original SHA-256 |
| --- | --- |
| `20260926150140_phase4_assessment_engine` | `BA38EF984EE46BB5C86279FBDD8F61439B5D73A48E6AAAD35015E52F9A35845C` |
| `20261205120000_remove_unlisted_job_and_notification_modules` | `B6B497684AE2CDC9CF466B34359A1B05A7F001515DBC362947BA545B350C3689` |
| `20261205130000_add_student_query_indexes` | `9DE30AFA49A3B1BEE2A501A392894DFD459DF4DEF165FB973F247D587413132A` |

Any target ledger carrying one of these prior checksums for an already-applied migration is evidence of the old SQL having run, not proof that the source data is intact. Preserve the ledger as evidence. Require a backup/restore review and schema/data reconciliation before further migrations.

## State handling

| Database state | Action |
| --- | --- |
| Migration pending, no failed row, prior migrations match checksums, exact expected pre-migration schema | Corrected SQL can be tested against a target-matched disposable clone. A real deployment still requires explicit approval for the exact migration set. |
| Migration applied with the documented old checksum | Stop. Do not rerun. Phase 4 legacy fields may already be lost; cleanup source tables may already be dropped. Inspect archives and recover from a verified backup where needed. |
| Migration failed/in progress, checksum unknown, or schema differs from expected | Stop. Capture the ledger and actual schema, then produce a target-specific recovery plan. Do not use `migrate resolve` as a shortcut. |
| Migration applied with the corrected checksum | Treat as corrected history only after matching schema and data postconditions are independently verified. |

The repository preflight intentionally treats a mismatch between an applied ledger checksum and the corrected file as a blocker. That means the correction cannot silently make an already-applied database appear current. A separate, owner-approved compatibility process is required before any future deployment from a database that applied the old bytes.

## Preservation guarantees in corrected pending SQL

- Phase 4 retains all original `ResumeAnalysis` columns and values. New arrays are initialized as empty lists; `sectionScore` remains `NULL` until a current analysis computes it; `updatedAt` is initialized from `createdAt`. The current Prisma model ignores retained legacy columns.
- Never map `structureScore` or `overallScore` into `sectionScore`; the score semantics are different.
- The student index migration creates missing indexes, accepts exact existing indexes, and aborts transactionally on invalid, partial, or different definitions.
- Cleanup locks all source/archive tables, compares complete JSON row payloads for same-ID records, aborts on any mismatch, copies rows, verifies every source row has an identical archive row, and only then drops source tables. These checks run inside the migration transaction.
- A conflict or invalid relation must roll back archive inserts and preserve source tables. A retry is allowed only after the conflict is resolved and the failed migration row is handled through the documented owner-approved recovery procedure.

## Tests required before considering this closed

1. Fresh empty migration history with all migrations.
2. Populated legacy `ResumeAnalysis`, Phase 4 pending: legacy fields preserved, `sectionScore` NULL, list defaults correct.
3. Same-ID/different-payload archive conflict: cleanup aborts transaction and retains source and archive payloads unchanged.
4. Same-ID/identical-payload archive row: cleanup deduplicates safely, confirms payload equality, and then drops sources.
5. Existing exact, partial, invalid, and wrong-definition index states: safe exact indexes are accepted; incompatible state aborts transactionally and preflight reports the definition.
6. Failure after archive inserts but before source drop: entire transaction rolls back; corrected migration can be retried after fixing the cause.
7. Applied old checksum, failed migration, and manually drifted schema: preflight blocks and reports the reason without mutation.
8. Prisma schema and relation queries against the final disposable database.

No Neon connection, migration, import, or production promotion is authorized by this design or by local disposable tests.
