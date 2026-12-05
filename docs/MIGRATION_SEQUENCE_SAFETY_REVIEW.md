# Migration Sequence Safety Review

**Review date:** 2026-12-05  
**Scope:** 24 checked-in Prisma migrations, current `prisma/schema.prisma`, and the ResumeAnalysis safety review/forward plan.  
**Database access:** No Neon endpoint was contacted. Disposable local PostgreSQL 18.6 tests were run with Prisma CLI/Client 5.22.0. No endpoint, Neon migration ledger, Neon row count, or Neon backup was inspected.

## Decision

**BLOCK deployment of any unreviewed pending set.** Local review identifies a historically destructive and populated-table-incompatible migration, `20260926150140_phase4_assessment_engine`. The current endpoint's migration state and exact pending set are unknown. The remembered report of six pending migrations is historical evidence only; the current local repository has 24 migrations, including one new Settings migration, and that does not prove any of them are pending on a target.

The Settings migration itself is a low-risk additive change in isolation, but `prisma migrate deploy` applies every pending migration in order. It cannot target only the Settings migration. Therefore the Settings migration is **not independently deployable through `migrate deploy` until the exact earlier pending set and its safety are established**.

## Local inventory and static assessment

The names below are the complete local inventory, in migration order. Status refers only to the SQL found in this workspace, not whether a database has applied it.

| # | Migration | Static assessment |
|---:|---|---|
| 1 | `20260809173538_init` | **PASS for a fresh database only.** Creates the baseline schema, indexes, and cascading foreign keys. It is not safe to replay against an existing schema. |
| 2 | `20260925210000_complete_student_profile` | **PASS WITH CONDITIONS.** Adds nullable profile fields and creates CareerAnalysis plus indexes/FKs. It assumes the baseline StudentProfile and CareerRole tables exist. |
| 3 | `20260926150140_phase4_assessment_engine` | **BLOCK for populated targets.** Drops seven legacy ResumeAnalysis columns (`contentScore`, `feedback`, `keywordScore`, `overallScore`, `readabilityScore`, `skillsScore`, `structureScore`) and adds required `sectionScore` and `updatedAt` without defaults/backfill. A disposable populated-database test failed with PostgreSQL `23502`; all earlier statements in this migration were rolled back by Prisma CLI 5.22.0, and the old values remained. A fresh empty full-history deploy succeeds, but removes those legacy columns. SQL arrays are nullable while current Prisma declares lists; Prisma 5.22 read a SQL NULL list as `[]`, and schema diff did not flag that nullability difference, but direct SQL writers can still store NULL. See detailed findings below. |
| 4 | `20260926153000_phase4_2_assessment_engine` | **PASS WITH CONDITIONS.** Adds unique `(attemptId, questionId)` to AssessmentAnswer. It can fail if duplicate pairs exist; those duplicates must be checked on the verified target first. |
| 5 | `20260926200000_phase4_2_assessment_questions` | **PASS WITH CONDITIONS.** Adds AssessmentQuestion and its keys/FKs. Additive, assuming the preceding Assessment and Question tables exist and migration history is ordered. |
| 6 | `20260927060409_add_roadmap_task_source_priority` | **PASS WITH CONDITIONS.** Adds RoadmapTask columns with defaults and creates SkillPerformance. Existing tasks get `MEDIUM`/`CAREER_GAP`; review that these are acceptable historical defaults. No existing records are explicitly deleted. |
| 7 | `20260927062000_interview_evaluation_improvements` | **PASS WITH CONDITIONS.** Adds non-null `improvements` with an empty-array default. Existing evaluations receive an empty list. |
| 8 | `20260927070000_align_interview_schema` | **PASS WITH CONDITIONS.** Extends InterviewSession, adds question/answer tables, renames the previous InterviewEvaluation to `_InterviewEvaluationLegacy`, creates the replacement table, and copies legacy question/answer text into InterviewAnswer. It preserves legacy evaluations by renaming the table. The complete-history fresh deploy passed locally. Prisma's tested migration runner rolled back all statements on a migration error in the ResumeAnalysis test; target-specific runner behavior is still unverified. |
| 9 | `20260927073000_add_readiness_snapshot_metrics` | **PASS.** Adds metrics with zero defaults and a composite history index. Existing snapshots get zero values; confirm zero is the intended meaning for historical unknown metrics. |
| 10 | `20260927080000_add_project_recommendation_evidence` | **PASS WITH CONDITIONS.** Adds nullable project linkage and recommendation evidence/status fields; existing rows receive `RECOMMENDED` and an empty skills array. Additive, but historical defaults mean “not yet updated” may be indistinguishable from actual legacy values. |
| 11 | `20260927110000_add_mentor_message_actions` | **PASS.** Adds nullable JSONB actions to MentorMessage. |
| 12 | `20260927120540_add_github_linkedin_integration` | **PASS WITH CONDITIONS.** Adds GitHub/LinkedIn integration and professional-evidence tables/indexes, and removes the InterviewSession difficulty default. Additive on a fresh predecessor schema; complete-history fresh deploy passed locally. |
| 13 | `20260927121019_add_github_linkedin_to_readiness` | **PASS.** Adds readiness scores with zero defaults. Existing rows get zero. |
| 14 | `20260927210000_phase4_11_job_matching` | **PASS WITH CONDITIONS.** Creates job tables and inserts five sample job rows. It is later followed by a migration that archives and drops this module. It must be present/applied before that cleanup migration can select and archive those tables. |
| 15 | `20260928100000_phase4_12_action_center` | **PASS.** Adds CareerAction and its indexes/FK. Additive. |
| 16 | `20261018000000_neon_managed_auth` | **PASS WITH CONDITIONS.** Allows nullable passwordHash and adds neonAuthUserId/index. Existing hashes remain. Unique-index creation can fail if an incompatible index or column exists from manual drift; inspect schema if ledger and live shape disagree. |
| 17 | `20261203120000_career_intelligence_knowledge_base` | **BLOCK pending a join-table name correction.** Adds catalogue fields and new knowledge-base tables. On a fresh database it creates `_LearningResourceSkills`, while current Prisma expects `_LearningResourceToSkill`. `prisma migrate diff` proposed dropping the former and creating the latter, and a real Prisma Client relation query failed with “table … `_LearningResourceToSkill` does not exist” after a linked fixture was inserted. No student rows are explicitly transformed or deleted by this migration, but current `LearningResource.skills` ORM reads/writes cannot use the created table. Preserve and reconcile relation pairs in a new forward migration before KB use. |
| 18 | `20261203140000_module3_skill_gap_integrity` | **PASS WITH CONDITIONS.** Adds `careerAnalysisId`, backfills RoleSkill from existing requirement representations, associates gaps to the latest matching analysis, drops an old SkillGap unique index, creates a new one, and adds an FK. Verify source relation/table availability, duplicate non-null `(careerAnalysisId, skillId)` groups, row counts, and the new FK/index before deployment. The `ON CONFLICT` RoleSkill insert does not by itself prove existing rows match the intended legacy mapping. Complete-history fresh deploy passed locally. |
| 19 | `20261203143000_module3_declared_skill_levels` | **PASS.** A transaction makes StudentSkill.level nullable without rewriting existing levels or relationships. |
| 20 | `20261203144500_module3_skill_gap_scores` | **PASS.** Adds nullable score columns; no existing values are rewritten. |
| 21 | `20261203150000_module3_role_skill_thresholds` | **PASS WITH CONDITIONS.** Adds nullable requiredScore, maps known bands to lower-bound scores, then enforces a 0–100 check. Unknown bands remain NULL. Review the accepted proficiency-to-score mapping before treating those values as validated business semantics. |
| 22 | `20261205120000_remove_unlisted_job_and_notification_modules` | **BLOCK until archive preflight passes.** In one explicit transaction, copies four module tables to archives and drops active tables. The source tables must exist. A disposable PostgreSQL test with a conflicting same-ID archive row showed `ON CONFLICT (id) DO NOTHING` preserves the stale archive payload, drops the source table, and loses the source payload. The migration itself does not compare counts or row payloads. Before deployment, preflight every existing archive for same-ID payload conflicts and row reconciliation; if any conflict exists, deployment is unsafe without a verified backup/recovery plan. |
| 23 | `20261205130000_add_student_query_indexes` | **PASS WITH CONDITIONS.** Adds five plain `CREATE INDEX` statements. A disposable test pre-created the second index: Prisma CLI applied the cleanup migration, failed this migration with `42P07`, and rolled back the first index creation. Therefore Prisma CLI 5.22.0/PostgreSQL 18 did not leave partial indexes from this failure, but any pre-existing name still blocks the migration and records a failed migration. Reconcile exact index definitions before resolving/retrying; inspect table sizes and lock impact. |
| 24 | `20261205140000_add_settings_preferences` | **PASS WITH CONDITIONS in isolation.** Adds three non-null text columns with constant defaults. Existing profiles receive `SUPPORTIVE`, `WEEKLY`, and `PRIVATE`; no student relationship or prior value is modified. Requires StudentProfile to match expected shape and must be reached only after all earlier pending migrations are reviewed. It has not been applied or tested against PostgreSQL here. |

## ResumeAnalysis blocker details

The historical Phase 4 migration is materially destructive and not safe to deploy blindly:

- It drops seven historical score/feedback columns. There is no lossless mapping from `overallScore`, component scores, or `feedback` to the current representation. `structureScore` must not be guessed as the current `sectionScore`.
- It adds `sectionScore INTEGER NOT NULL` and `updatedAt TIMESTAMP(3) NOT NULL` without defaults. If ResumeAnalysis contains rows, the ALTER cannot populate these columns and fails.
- Earlier statements in the file (enum creation and Resume alteration) can persist if the later ResumeAnalysis ALTER fails because the migration file does not wrap the whole migration in a transaction.
- Its new array columns are nullable in SQL, but current `schema.prisma` declares them required. A successful historical migration can therefore still leave a schema that is not compatible with the current Prisma model.
- If already applied, lost values can only be recovered from a verified pre-migration backup/archive. A later migration cannot reconstruct values that no longer exist.
- If pending or failed, a later timestamped migration cannot run before it. The existing forward-plan SQL is a review sketch, not a deployable repair. Migration-ledger recovery requires a database-owner-approved plan covering the entire Phase 4 migration, not only ResumeAnalysis.

Detailed existing reports: [ResumeAnalysis migration safety review](RESUME_ANALYSIS_MIGRATION_SAFETY_REVIEW.md) and [ResumeAnalysis forward migration plan](RESUME_ANALYSIS_FORWARD_MIGRATION_PLAN.md).

## Ordering and pending-count reconciliation

- Local checked-in inventory: **24 migrations**.
- Previously reported pending count on the `ep-fancy-bread` endpoint: **six, historical and unverified**.
- Earlier proposed confirmation: **three applied, unverified**.
- Current exact pending names: **unknown**.
- No local file inventory can establish which migration rows exist in a live `_prisma_migrations` table.
- Even if Settings is the intended change, `prisma migrate deploy` applies the full pending sequence, including any older migration ahead of Settings.
- A status command only becomes useful for this review after the project, branch, complete endpoint ID, database, and backup/restore point have been independently verified.

## Disposable PostgreSQL evidence

Tests used a newly initialized temporary PostgreSQL 18.6 cluster bound to `127.0.0.1:55439`, separate from the existing local PostgreSQL service and all Neon endpoints. Prisma CLI/Client version was 5.22.0. The cluster had four isolated test databases created for this review.

- **Fresh/empty:** `prisma migrate deploy` applied all 24 checked-in migrations successfully.
- **Schema comparison:** `prisma migrate diff --from-url ... --to-schema-datamodel prisma/schema.prisma --script` identified the `_LearningResourceSkills` / `_LearningResourceToSkill` mismatch and proposed dropping the four intentionally unmodeled removed-module archive tables. The archive tables are expected operationally but absent from Prisma schema; do not apply that diff blindly.
- **Populated ResumeAnalysis:** With one legacy row (`overallScore=71`, `feedback='legacy feedback'`), Phase 4 failed at `sectionScore` with PostgreSQL `23502`. The row and both values remained, while the prior `CREATE TYPE` and Resume alteration were also rolled back by Prisma CLI. The migration ledger recorded the migration as failed. This validates the observed runner behavior only for Prisma 5.22.0 + PostgreSQL 18.6.
- **Archive conflict:** A source JobOpportunity row and a same-ID archive row with different title/company were prepared. The cleanup migration succeeded, removed the source table, and left only the stale archive payload. This confirms actual data loss on that conflict case.
- **Index conflict/retry:** Pre-creating a same-name second index made the index migration fail with `42P07`; the index created by its first statement was rolled back. The migration ledger blocks subsequent migrations until recovery. Existing same-name indexes still need exact-definition review and an explicit recovery choice.
- **Prisma runtime relation:** A linked LearningResource/Skill fixture in the fresh migrated database made the generated Prisma relation query fail because `_LearningResourceToSkill` was absent.
- **Array nullability:** Direct catalog inspection showed the new ResumeAnalysis list columns are nullable. Prisma 5.22 returned NULL list values as empty arrays, but the database still permits NULL writes. Prisma's schema diff did not report this physical nullability difference.

The temporary local cluster does not establish Neon behavior, migration status, production row counts, endpoint identity, or backup availability.

## Required gates before any deployment

1. Independently verify Neon project, branch, full endpoint ID, database name, and pooled/direct endpoint mapping in Neon Console.
2. Verify a restorable backup/restore point, including a successful restore rehearsal appropriate to the database's criticality.
3. On the verified target, run read-only `npx prisma migrate status` and preserve its exact output and pending migration names.
4. For every pending migration, compare the migration ledger with the actual schema and dependencies. Specifically inspect ResumeAnalysis row count, its seven old columns, current/new columns, and migration status before contemplating Phase 4.
5. Review data preconditions: duplicate AssessmentAnswer pairs; SkillGap duplicate groups; source/target archive row counts and payload equality; existing index names; row/table sizes and lock considerations.
6. Test the exact pending sequence on a disposable PostgreSQL copy matching the target state, including populated and empty ResumeAnalysis, injected failure/rollback or recovery, archive reconciliation, and schema comparison.
7. Obtain separate explicit approval naming the exact migration set and target only after the review findings and backup evidence are accepted.
8. Deploy only after all prior gates pass; then verify migration status, schema compatibility, and authenticated application flows. Promotion to `main` is a separate operation with its own backup, exact-set review, approval, and verification.

**Current status:** Local SQL/schema review completed. Endpoint identity, backup, live migration status, pending set, live data/schema compatibility, PostgreSQL rehearsal, deployment, and production promotion remain **UNVERIFIED / NOT AUTHORIZED**.
