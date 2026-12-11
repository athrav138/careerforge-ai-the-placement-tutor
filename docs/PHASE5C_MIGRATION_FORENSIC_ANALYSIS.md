# Phase 5C — Migration Forensic Analysis

**Status:** PASS WITH LIMITATIONS for repository forensics; production migration remains NOT READY.
**Evidence baseline:** Phase 5B reports and ledger, no database connection in Phase 5C.
**Scope:** Git history, local SQL, Prisma schema and prior live aggregate/schema evidence only.

## Executive result

The production checksum for `20260926150140_phase4_assessment_engine` matches the exact SQL blob committed in `4432e9b9e32f36b070783e750dabccc73f4f4bda` (SHA-256 `ba38ef984ee46bb5c86279fbdd8f61439b5d73a48e6aaad35015e52f9a35845c`). The current repository file, introduced by change in `14b542dd232e41cdac5ede1fd807a8cec1c1ba31`, hashes to `f53295f2dabe9658477dbdeefe341ff9dd395dd5345abb157dbdedcea1c9285f`. This proves which bytes match the production ledger; it does not prove which Git commit was deployed.

The production migration started at `2026-09-26T15:01:41.856Z` (20:31:41.856 Asia/Kolkata). Commit 4432 is dated `2026-09-26T22:27:03+05:30`, about 1 hour 55 minutes after the ledger start. The matching SQL content is present in repository history at commit 4432, but that commit postdates the observed production execution, so it does not prove what Git revision was deployed when the migration ran. The execution source/revision is unknown.

The changed file is not a cosmetic edit. It alters data-retention and nullability behavior. Production's live schema findings (legacy columns absent, sectionScore NOT NULL) are consistent with the original SQL, not the current edited SQL. No evidence from Phase 5B establishes whether legacy columns contained values before they were dropped; the number and recoverability of any lost values are unknown.

## Git and checksum evidence

| Version | Git evidence | SHA-256 | Result |
| --- | --- | --- | --- |
| Original SQL | Added in commit 4432e9b9e32f36b070783e750dabccc73f4f4bda, “Complete Phase 4.2 assessment engine”, 26 Sep 2026 22:27:03 +05:30 | ba38ef984ee46bb5c86279fbdd8f61439b5d73a48e6aaad35015e52f9a35845c | Exact match to production ledger |
| Modified SQL | Changed in commit 14b542dd232e41cdac5ede1fd807a8cec1c1ba31, “Stabilize CareerForge modules and migration safety”, 5 Dec 2026 20:55:36 +05:30 | f53295f2dabe9658477dbdeefe341ff9dd395dd5345abb157dbdedcea1c9285f | Current repository; mismatch |
| Production ledger | Phase 5B read-only ledger result | ba38ef984ee46bb5c86279fbdd8f61439b5d73a48e6aaad35015e52f9a35845c | Matches original bytes |

Hashes were computed over Git blob bytes returned by `git show` and the working-tree SQL bytes; no line-ending conversion was used for the historical blobs.

## Exact SQL changes in 14b542d

1. Added explicit `BEGIN` / `COMMIT` around the migration body.
2. Removed all seven `DROP COLUMN` clauses for ResumeAnalysis legacy fields: `contentScore`, `feedback`, `keywordScore`, `overallScore`, `readabilityScore`, `skillsScore`, and `structureScore`. The original SQL dropped them; the modified SQL retains them on a database that runs the modified version.
3. New array columns `detectedSkills`, `keywords`, `matchedSkills`, `missingSkills`, and `recommendations` changed from nullable/no-default to `NOT NULL DEFAULT ARRAY[]::TEXT[]`.
4. `sectionScore` changed from `INTEGER NOT NULL` with no default to nullable `INTEGER`.
5. `updatedAt` changed from direct `TIMESTAMP(3) NOT NULL` to nullable addition followed by `UPDATE ... SET updatedAt = createdAt WHERE updatedAt IS NULL`, then `SET NOT NULL`.
6. Resume fields, enum/table/index/FK statements for the assessment engine did not materially change in this diff.

The edit is corrective and safer for populated databases in those respects, but it was made after the migration was applied to production. Its safeguards did not affect the production execution whose ledger hash is the original version.

## Applied effects and dependencies

The Phase 5B schema inspection confirmed `ResumeAnalysis.sectionScore` and `updatedAt` exist; the seven legacy columns are absent. This is consistent with the original migration's ResumeAnalysis alteration. The 20260926150140 migration also creates assessment enums/tables/indexes/FKs used by later application features. Phase 5B did not compare every assessment object to this migration, so exact drift for each such object is unverified.

Later migrations do not reference the checksum value. The pending `20261205151000_resume_analysis_legacy_compatibility` expects `sectionScore`, `matchedSkills`, `missingSkills`, `detectedSkills`, `keywords` and `recommendations` to exist, then relaxes sectionScore nullability and normalizes nullable arrays. Its assumptions are consistent with the schema created by the original migration, though array null counts were not captured in Phase 5B.

## Reconciliation recommendation (future repository change, not performed)

- Keep the production migration ledger unchanged. Never use `migrate resolve` to conceal this checksum difference or edit `_prisma_migrations`.
- Do not edit the historical migration during Phase 5C.
- Before any migration release, choose and document one immutable source of truth. The conventional reconciliation is to restore the historical file bytes to the exact production-applied version (the blob with hash `ba38…`) and carry any desired behavior changes in a new forward-only migration. This would align repository history without changing production ledger records.
- That repository change needs an explicit review because restoring the old SQL makes fresh/rebuilt databases run its seven-column drop. A forward migration cannot recover values already dropped in production; determine whether the legacy data existed and whether any separate backup can recover it. If the team instead retains the modified historical file, the checksum mismatch remains permanently documented; adding a later migration cannot change an earlier file hash.
- The schema change plan must be reviewed against all deployed environments before selecting either repository strategy. Do not proceed directly to `migrate deploy` while environments may have applied different byte versions.

## Known unknowns

- The Git commit or working tree from which production migration bytes were executed is not established; the matching commit timestamp is later than production's ledger start.
- Whether the seven legacy ResumeAnalysis columns held any non-NULL/user-authored values when dropped is unknown.
- The snapshot named in Phase 5B has no verified creation timestamp or pre-migration recovery point.
- The exact SQL command/process that applied only the settings migration out of sequence is unknown; raw migration logs and operator execution history were not collected.

No database connection, migration, schema change, credential change, branch creation, Git staging, commit, push, or deployment occurred in Phase 5C.
