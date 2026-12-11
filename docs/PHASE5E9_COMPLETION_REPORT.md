# Phase 5E.9 completion report

**Preparation result: PASS WITH LIMITATIONS**  
**Export execution status: `NOT_EXECUTED_BY_ASSISTANT`**  
**Date:** 2026-12-10

## Exact records

Six exact production IDs were taken from the Phase 5E.6 candidate CSV and cross-checked against Phase 5E.7/5E.8 source references:

- `seed-network-administrator`
- `seed-network-engineer`
- `seed-qa-engineer`
- `seed-software-test-engineer`
- `seed-system-architect`
- `seed-technical-writer`

No IDs were inferred from titles.

## Schema evidence inspected

- `prisma/schema.prisma`: CareerRole at lines 164–197; Skill at 96–122; implicit legacy skill relation and explicit `RoleSkill` model; downstream references in StudentProfile, CareerAnalysis, CareerRecommendation, SkillGap, LearningRoadmap, Resume, InterviewQuestion, Project, and ProjectRole.
- `docs/PHASE5B_LIVE_SCHEMA_COMPATIBILITY.md`: last recorded production inspection says CareerRole has base fields `id`, `title`, `domain`, `description`, `requiredSkills`, `createdAt`, `updatedAt`; Skill has `id`, `name`, `category`, `createdAt`; `_CareerRoleRequiredSkills` has `A`, `B`; `RoleSkill` and `ProjectRole` were absent. Enrichment/provenance fields were absent in that inspection.
- `scripts/phase5b-inspection-result.json`: offline record of inspected production columns corroborates the legacy fields above.
- `prisma/migrations/20260809173538_init/migration.sql` and `20261203120000_career_intelligence_knowledge_base/migration.sql`: relation and enrichment definitions used to understand Prisma naming and field provenance; migration files are not evidence those newer structures exist in production.

The production schema state may have changed since that inspection. Therefore the SQL begins with a public-schema capability query, and instructions require the owner to verify the current project/branch/database and confirm columns before executing dependent statements.

## Queries prepared

`docs/PHASE5E9_BATCH_B_OWNER_EXPORT.sql` contains:

1. Schema/column capability check.
2. Restricted CareerRole detail export, including original description and timestamps plus dynamic optional provenance/taxonomy fields.
3. Restricted Skill and legacy role-skill relation export, preserving original IDs and detecting optional description/relationship fields.
4. Aggregate counts for previously verified direct references and project recommendations without exporting student-level data.
5. Separate optional count/export queries for Resume, LearningRoadmap, InterviewQuestion, CareerRecommendation, RoleSkill, and ProjectRole, each to run only if schema preflight confirms required columns.

`to_jsonb` field access returns optional field values without hard-failing when a newer enrichment column is absent; explicit field-presence flags distinguish absent columns from stored NULLs. The legacy `_CareerRoleRequiredSkills` relation is used for the known production schema. Its A/B relation has no attributes or timestamps in the last recorded production inspection.

## Safety review and limitations

- SQL is limited to `SELECT` statements, exact role IDs, directly related Skill rows, aggregate counts, and public schema metadata.
- No writes, schema changes, migrations, seeds, database functions with side effects, or student-level output are included.
- Source provenance/taxonomy fields (`source`, `sourceRef`, `verifiedAt`, and canonical metadata) were absent from the last observed production CareerRole schema; query output marks their field presence dynamically.
- Skill descriptions and role-skill attributes/timestamps were absent from the last observed production schema. Optional queries may be skipped when the capability result reports missing fields/tables.
- The taxonomy rationale for QA Engineer versus Software Test Engineer may not be stored in the database. If no source field provides it, return `NOT_AVAILABLE_IN_SOURCE`; do not infer it.
- Export execution is pending owner verification and manual execution in Neon Console.

Static validation: `node scripts/validate-phase5e9-export-sql.mjs` — PASS, 9 checks; ten executable statements, each begins with `SELECT`, six exact IDs, optional columns guarded by a schema preflight, and no personal-data fields selected. The SQL was not parsed or executed by a database engine.

Existing offline validators:

- Phase 5E — PASS, 66 checks; 1,133 pending register rows.
- Phase 5E.1 — PASS, 90 checks; zero production connections.
- Phase 5E.2 — PASS, 1,133 IDs exactly once; all register decisions pending.
- Phase 5E.5 — PASS, 25 valid, 0 invalid; all 25 remain deferred.
- Phase 5E.6 — PASS, 65 focused checks.
- Phase 5E.7 — PASS, 78 focused checks.
- Phase 5E.8 — PASS, 87 focused checks.
- `git diff --check` — PASS; it reported line-ending conversion notices for unrelated existing working-tree files.

## Deliverables

- `docs/PHASE5E9_BATCH_B_OWNER_EXPORT.sql`
- `docs/PHASE5E9_OWNER_EXPORT_INSTRUCTIONS.md`
- `docs/PHASE5E9_EXPORT_ACCEPTANCE_CHECKLIST.md`
- This completion report.

**Phase 5E.9: preparation complete with limitations.** No production connection or SQL execution occurred. No owner decisions or reconciliation changes were made. Phase 5F remains blocked.
