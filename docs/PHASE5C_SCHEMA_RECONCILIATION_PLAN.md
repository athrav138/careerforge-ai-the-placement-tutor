# Phase 5C — Production Schema Reconciliation Plan

**Status:** Proposed only. No migration SQL was written or executed. Use Phase 5B production schema findings and treat all row mapping and backup details as gates, not assumptions.

## Design principles

- Keep the current production app working while adding catalog structures.
- Preserve all existing IDs and relations; do not rebuild production tables to match Prisma wholesale.
- Do not make unverified career requirements look authoritative. Mark legacy mapping backfills as unverified.
- Keep project learning guides in the version-controlled JSON source for now. Current catalog UI/detail loading is repository-backed; the importer validates the guide file but does not persist the large structured guide. A guide table is unnecessary unless database-owned editing/querying becomes a product requirement.
- Keep unrelated auth, GitHub, job-module removal and query-performance work out of the catalog schema rollout where possible.

## Proposed staged sequence

| Stage | Purpose and changes | Data/backfill and dependencies | Character / rollback |
| --- | --- | --- | --- |
| 0. History and recovery gate | Reconcile the Phase 4 historical checksum in the repository strategy; verify deployed migration artifact/history and establish independently verified restore evidence. | No database row change. Resolve which artifact/settings change produced the out-of-order ledger. | Repository/evidence only; no DB migration until approved. |
| 1. Catalog foundation | Review and, if still needed, apply the existing `20261203120000_career_intelligence_knowledge_base`: enrichment columns on Skill/CareerRole/Project; SkillRelation, RoleSkill, ProjectRole, LearningResource, DataSource, DatasetImport and resource-skill relation; keys, indexes and FKs. | Existing tables are populated. Nullable canonical keys allow legacy rows to remain unmapped. Precheck type/default/index/FK conflicts and unique keys. Do not assign canonical keys in this migration. | Additive DDL, but failure possible on constraints/FKs. The SQL file has no explicit BEGIN/COMMIT; verify exact migration-runner atomicity and partial-failure recovery before release. |
| 2. Explicit identity and ProjectRole bridge | New forward-only migration or pre-import SQL adds reviewed canonical keys to exact/equivalent existing CareerRole, Skill and Project rows, and populates ProjectRole from legacy `Project.careerRoleId`. Do not alter any IDs. | Requires signed mapping manifests, canonicalKey unique check, all FK targets, exact role/project mapping, and before/after counts. For each non-NULL legacy project role create one primary relation; preserve legacy column during compatibility window. | Additive and reversible by clearing only newly assigned metadata if no app depends on it; preserve full mapping manifest. No deletes. |
| 3. Skill and project relation bridge | Keep existing `_CareerRoleRequiredSkills` and `_ProjectRequiredSkills` intact while verifying RoleSkill and other canonical link tables. Populate only missing pairs, using stable IDs and explicit source/provenance. | Reconcile 787 legacy role-skill pairs and 39 legacy project-skill pairs plus Project.requiredSkills arrays; report differences before inserting. Current 031400 RoleSkill backfill can be used only after checking its source unions and duplicate/index assumptions. | Additive bridge; never drop legacy pairs in this stage. Validate pair-set equality/subset expectations. |
| 4. Module 3 SkillGap compatibility | Review/sequence `20261203140000`, `20261203143000`, `20261203144500`, `20261203150000` only for product paths requiring per-analysis snapshots, nullable declared skill levels and score thresholds. | Precompute each SkillGap's target latest analysis; prove new `(careerAnalysisId,skillId)` unique index feasibility. Count legacy rows without analyses. Validate role proficiency values before score backfill. Existing settings migration is already applied; do not replay it. | Adds fields and remaps gap ownership without deleting rows, but replaces unique semantics. Several SQL files lack explicit transaction blocks; check the migration runner and preserve before-images for attributed gaps and backfilled scores. Rollback of relation attribution requires the captured pre-migration mapping. |
| 5. Learning-resource relation alignment | After catalog foundation, execute the reviewed `_LearningResourceSkills` to `_LearningResourceToSkill` reconciliation only if both exact relation definitions and counts warrant it. | Verify each source/target pair set and all Skill/LearningResource FKs. The current migration intentionally drops `_LearningResourceSkills` after copying; ensure the app uses the target relation before removing source. | Data copy + source relation table drop; transactional but not considered low risk. Preserve source export and recovery instructions. |
| 6. ResumeAnalysis compatibility | Review `20261205151000_resume_analysis_legacy_compatibility` separately from catalog. It relaxes sectionScore and normalizes five arrays. | Confirm actual NULL counts, array types/defaults and writer assumptions. Phase 5B found 2 ResumeAnalysis rows with 0 NULL sectionScore; five array NULL counts remain unverified. | Updates existing NULLs to empty arrays; NULL-vs-empty distinction is not reversible without a before-image. Not required to import catalog. |
| 7. Importer projection | Only after schema, identities and content diff pass, run a target-side preflight and staged import of canonical records. Preserve all 10 legacy project IDs and 25 recommendation FKs. | Project key mappings, role/skill mappings, unique constraints and FK references verified; explicit no-delete policy. Versioned guide remains file-backed unless separately designed. | Catalog-only writes; use tested batch/checkpoint strategy and before/after key diff. Requires separate authorization. |

## Optional or separate migrations

- `20261018000000_neon_managed_auth`: application/auth rollout, not a catalog prerequisite; check User column/index state and credential/session rollout separately.
- `20261205130000_add_student_query_indexes`: performance-only; verify every table/column and index definition, then run during a reviewed low-impact window. Not a catalog prerequisite.
- `20261210120000_github_portfolio_intelligence`: separate GitHub feature rollout. Base tables were created by a migration in the applied ledger, but live exact columns and duplicate `(connectionId, repositoryId)` pairs were not inspected in Phase 5B. Verify before applying.
- `20261205120000_remove_unlisted_job_and_notification_modules`: postpone or replace with non-destructive deprecation. Existing application-visible tables have data and source removal is not needed to support catalog import.

## Minimum schema actually needed for importer

For the current importer write model, the foundation is the relevant subset of the existing knowledge-base migration: enriched Skill/CareerRole/Project; unique canonical keys; RoleSkill; ProjectRole; SkillRelation; LearningResource and its Skill relation; DataSource and DatasetImport. Some columns may be unnecessary to user-facing project browsing, but are currently written by importer. Reduce this surface only by changing and validating importer contract first; do not diverge Prisma schema and importer ad hoc.

ProjectRecommendation already exists and carries user state. No new progress table is needed for catalog import. Project learning guides are currently source JSON and are not written by this importer; do not add a database guide model in this phase. If later product requirements need database editing, propose a separate versioned ProjectLearningGuide model with content hash and immutable revisions.

## Migration artifact and checksum gate

Production's 20260926150140 checksum is the original committed SQL hash, while the current file has a different hash. New SQL cannot change the old hash. Before any deployment, settle the immutable-repository strategy described in `PHASE5C_MIGRATION_FORENSIC_ANALYSIS.md`. Keep the production ledger untouched; do not run migration commands until the project owner accepts the migration-history repair plan.

## Required validation for each stage

Each proposed migration needs: exact current-schema preflight; before-image/backup strategy; counts and duplicate/orphan queries; application compatibility; explicit constraint/index definitions; execution and lock estimate; transaction/timeout plan; post-migration schema and row reconciliation; rollback/restore runbook. The user-facing release must not proceed while the current six-hour PITR/snapshot evidence remains insufficiently timestamped and independently verified.
