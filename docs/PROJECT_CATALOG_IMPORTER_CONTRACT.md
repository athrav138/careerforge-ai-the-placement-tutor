# Project catalog importer contract

**Status:** proposed contract for a future, explicitly authorized isolated-database import.  
**Execution status:** not executed against a database.  
**Current recommendation:** keep guides canonical in version-controlled JSON; treat the database `Project` rows only as a derived projection for existing recommendation services.

## 1. Inputs and identity

The importer must consume an immutable release snapshot containing:

1. `prisma/data/projects/projects.json` — project metadata, stable project key, ordered role links, canonical skill keys, outcomes and prerequisites.
2. `prisma/data/projects/project-learning-guides.v1.json` — one guide per project key, guide schema version, learning and portfolio sections.
3. `prisma/data/roles/roles.json` and `prisma/data/skills/skills.json` — canonical role and skill key sets and their DB-resolution inputs.
4. A generated import manifest containing a content hash for each input, counts, schema version, and the selected dataset/batch identifier. The current guide catalog has `schemaVersion: 1` and `generatedFrom`, but no immutable release ID or content hash; generate the manifest for a future dry run without changing source files during this assessment.

Stable identities are mandatory:

- Project: `projects[].key`, matched only to `Project.canonicalKey` when the target has a verified unique key constraint.
- Guide: `guides[].projectKey`, matched only to `projects[].key`.
- Role: `roles[].key`, matched to `CareerRole.canonicalKey` if verified on target.
- Skill: `skills[].key`, mapped to a specific database `Skill.id`. Local Prisma `Skill` has no canonical-key column, so the resolver must have a reviewed stable identity map or a future approved schema design. Name-only matching is not an acceptable silent fallback for destructive or duplicating writes.
- Project-role link: composite `(projectKey, roleKey)` plus `isPrimary`.
- Project-skill link: composite `(projectKey, skillKey)`.

Titles and display names are mutable descriptions, never import keys. Duplicate source keys are fatal. A missing target key is a proposed create; duplicate target keys or ambiguous skill/name resolution are fatal before writes.

## 2. Projection mapping

The guide remains a versioned JSON document and is not mapped into Prisma for the recommended design.

| Source field | Proposed database projection | Rules |
| --- | --- | --- |
| `project.key` | `Project.canonicalKey` | Required unique stable key; block if target lacks field/index. |
| `project.title`, `description`, `difficulty` | `Project.title`, `description`, `difficulty` | Required catalog values; preserve approved enum vocabulary and report changes. |
| primary role | `Project.careerRoleId` | Legacy single-role pointer, set to the one explicitly primary role only. |
| all role links and primary flags | `ProjectRole` | Upsert each unique pair; requires the verified table and pair constraint. |
| canonical `project.skills[]` | `Project.requiredSkills[]` and `_ProjectRequiredSkills` relation | Resolve every canonical key to one DB `Skill.id`; write both representations consistently. |
| `estimatedHours` | `Project.estimatedDuration` | Positive integer; unit is hours. |
| `project.outcomes[]` | `Project.learningOutcomes[]` | Do not trim/reword source in the importer. |
| `project.prerequisites[]` | `Project.prerequisiteSkillIds[]` | Resolve all keys; no silent dropping. |
| `project.category` | `Project.category` | Set from source; do not infer from title. |
| `project.portfolioValue`, `source`, `verificationStatus` | matching nullable Project columns | Validate documented vocabulary and types before write. |
| guide `technologyStack.recommended[]` | `Project.technologies[]`, if retained as an importer projection | Use actual stack recommendations. Do not derive technology names from `project.skills[]`. |
| all other guide fields | versioned JSON only | No database writes under the recommended architecture. |

Project roles are many-to-many. A project may have multiple projects in a role/difficulty band. Do not use `(role,difficulty)` as an upsert key or remove valid duplicates. Require exactly one primary role. Current JSON has two primary flags on `e-commerce-api`; fail preflight and request an owner correction before any import. The Phase 4 assessment did not alter it.

## 3. Preflight validation

Validation completes before a database client is constructed or a write begins.

### Source and reference checks

- Parse every JSON file and validate expected top-level and per-record schema versions.
- Reject empty, duplicate, or malformed project/role/skill keys; validate canonical slug syntax for project keys.
- Require every project to have a title, description policy, valid difficulty, positive integer hours, role array, skill array, outcomes, and prerequisites of the correct types.
- Require at least one role per project and exactly one primary role.
- Reject unknown project role/skill references, unknown prerequisite keys, duplicate project-role or project-skill pairs, and invalid guide primary role/skill/prerequisite references.
- Require each guide key to resolve to exactly one project, every project to have exactly one guide, and guide title/difficulty to match the linked project record.
- Validate all guide nested content: overview word range; objectives; ordered phases with name, description, tasks, skills practiced, output and completion criteria; deliverables; each testing section; extension opportunities; rubric row values and exactly 100 total points; README/repository/evidence/presentation/resume guidance; interview questions and discussion topics.
- Report multiple projects in each role/difficulty band as ordinary valid catalog data. Do not deduplicate them.
- Reject ambiguous database target key matches and canonical skill resolution. Never guess by title.

### Target schema checks

On a future approved isolated branch, a separate guarded read-only preflight must verify identity, migration ledger, exact tables/columns/nullability/defaults, FKs, unique indexes and required fields. The import must abort before a write if the target is not the named isolated branch or if a required table/field/constraint is absent. The historic 9 December report is not sufficient evidence for a current target.

## 4. Dry-run output contract

The dry run must not instantiate Prisma Client, open a network socket, insert a `DatasetImport` row, or modify source/target data. It should emit:

- Input release ID/hash and source counts (current snapshot: 179 projects, 179 guides, 399 role links).
- Counts by planned action: `CREATE`, `UPDATE`, `UNCHANGED`, `REMOVED_CANDIDATE`, and `BLOCKED`.
- Key-based comparisons for project, role, and skill identities; changes to each role/skill pair; and a list of all ambiguous or unresolved records.
- A field-level before/proposed-after diff for records that would change, without printing student data or connection details.
- Required schema and uniqueness constraints; whether the target satisfies each (only after a verified read-only inspection).
- Explicit final line: `DRY RUN — no Prisma Client initialized, no network connection, no database writes.`

The current `scripts/import-career-intelligence.mjs --dry-run` has a safe no-client exit and passed local validation. Its output includes the project and guide counts. Its validation gaps are recorded in the persistence assessment and must be closed before a future write path is approved.

Do not use `prisma/seed.mjs --dry-run` as the contract implementation: it constructs Prisma Client at module scope and performs target reads before reaching its dry-run branch.

## 5. Idempotent write contract (future only)

If a future phase authorizes database projection:

1. Pin the verified isolated target and immutable input hashes in the run report.
2. Re-run strict offline validation and target preflight immediately before writing.
3. Upsert projects solely by unique `canonicalKey`; roles by unique role key; use a reviewed canonical skill identity mapping; upsert relation pairs by their unique composite keys.
4. Make repeated imports of the same input hash produce no catalog-content changes. Do not rewrite timestamps/provenance without a content change. Avoid creating duplicate recommendation rows; preserve the existing `(studentProfileId, projectId)` records and their status/evidence.
5. Keep project metadata, skill arrays/relations, and role links consistent. Report the legacy `careerRoleId` as the selected primary role; preserve all other roles in `ProjectRole`.
6. Do not delete absent projects, project-role links, recommendations, or any user rows. Treat removals and key renames as `REMOVED_CANDIDATE`/`RENAME_CANDIDATE`; require an owner-reviewed tombstone/mapping plan and explicit authorization.
7. Do not create user progress, enrollment, roadmap tasks, skill proficiency, or completion records from catalog definitions.

The current importer's project/role upserts are key-based and repeatable when the richer schema is present, but the full import has no single atomic transaction, filters unresolved IDs in places, can leave old role links, updates timestamps/provenance, and writes a project technology list from skill names. It does not meet this contract yet.

## 6. Transaction, rollback, and recovery design

Before any authorized import, the owner must verify backup/PITR availability and the recovery point. Run only against the verified isolated branch.

The future implementation should make the catalog projection atomic or explicitly resumable. Prefer a validated staging/diff phase followed by a bounded transactional apply. If the dataset cannot fit safely in one transaction, use an import batch journal with idempotent chunk boundaries and a tested resume procedure; do not claim all-or-nothing behavior. Any batch journal table must first be confirmed on the target and must not be assumed from local Prisma.

Rollback/recovery must be defined before execution: retain the exact input snapshot and proposed diff; use the verified branch restore point for broad recovery; for a failed transaction, verify rollback and counts before retry; for a committed partial chunk sequence, resume using its batch ID or restore the branch. Do not reverse a catalog update by deleting project rows, because `ProjectRecommendation` references can cascade. Preserve user-owned state and report the final row counts by stable key.

## 7. Status

This document is design only. No database client, migration, seed, importer write, branch, or backup operation was run. The current offline dry run exits before Prisma Client construction and is safe to use for source validation only.

## 8. Phase 5A implementation status (10 December 2026)

The following contract items are now implemented in `scripts/import-career-intelligence.mjs` and verified by offline dry-run only:

- **Single-primary enforcement:** projects with role links must have exactly one `isPrimary` role; duplicate role links are fatal; `guide.primaryRoleId` must equal the project primary role. `e-commerce-api` was corrected in `projects.json` (see `PROJECT_CATALOG_INTEGRITY_AUDIT.md`).
- **Technology projection:** `Project.technologies` no longer receives skill names. Explicit `project.technologies` wins; otherwise names derive only from the curated `TECHNOLOGY_SKILL_KEYS` allowlist (170 derived / 9 legitimately empty / 0 fabricated on the current catalog).
- **Atomicity:** the entire write set runs inside one interactive transaction (`timeout: 300000`, `maxWait: 15000`), including `DatasetImport` provenance rows.
- **Provenance:** `DatasetImport.details` records `contentHash` (sha256 over all dataset files) and `batchKey`; `--dry-run` prints the hash and per-entity planned upsert counts.
- **Removal handling:** database catalog rows whose `canonicalKey` is absent from source are reported as `REMOVED_CANDIDATE` and never modified; deprecation vocabulary remains an owner decision.
- **Dry-run safety:** unchanged — exits before `PrismaClient` construction; verified again after hardening.

Still open against this contract:

- CREATE/UPDATE/UNCHANGED/`REMOVED_CANDIDATE` classification requires a verified read-only target inspection inside an authorized run; the offline dry run reports planned upsert counts only.
- Target-schema preflight (exact tables/columns/constraints on the intended branch) is not implemented — required before any write.
- Stale `ProjectRole` link reconciliation (delete links absent from source) is designed but not implemented.
- Per-entity batch journaling is unnecessary while the single transaction path exists, but remains the documented fallback if the target cannot sustain it.
- `prisma/seed.mjs` no longer writes legacy projects by default (`--include-legacy-projects` opt-in) and its main path now exits safely on `--dry-run` before any database access.
