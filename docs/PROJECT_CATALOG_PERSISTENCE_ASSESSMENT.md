# Project catalog persistence and database compatibility assessment

**Phase 4 status: PASS WITH LIMITATIONS**  
**Assessment mode:** offline repository review only  
**Database changes:** none  
**Target branch identity, live schema, migration ledger, credentials, and backups:** unverified

## Decision

Keep the versioned project definitions and structured learning guides in source-controlled JSON as their canonical source. Continue to use the existing PostgreSQL `Project` projection for the established recommendation engine and `ProjectRecommendation` for saved, per-student recommendation status and evidence. This is the hybrid approach (C), with JSON owning catalog definitions and PostgreSQL owning user-specific recommendation state.

The current requirements are browsing, search/filtering, stable-key detail routes, and static guide content. Those needs do not require guide rows in PostgreSQL. The Phase 3 service already reads the JSON on the server, validates it, caches the catalog per process, sends summaries to the listing, and resolves a guide by exact stable key on the detail route. Next output tracing includes the source JSON files. Adding guide tables or columns would add schema, importer, rollout, and backup risk without enabling a currently required feature.

Keep guide viewing read-only. Do not create enrollment, completion, proficiency, or roadmap records when a user opens a guide. Existing recommendation status remains in `ProjectRecommendation` and is updated only through its existing actions.

The importer can still materialize project metadata into `Project` for the existing recommendation service, but that is a separate, target-schema-dependent synchronization operation. Do not run it until the intended isolated database identity and actual schema have been verified. Historical repository reports say the live schema lacked several fields and `ProjectRole`; that evidence is not fresh.

## Current catalog evidence

The counts below were computed directly from the checked-in JSON files during this assessment. The catalog JSON was not changed.

| Item | Count/result |
| --- | ---: |
| Project definitions | 179 |
| Career-role definitions in the local role catalog | 69 |
| Canonical skill definitions in the local skill catalog | 496 |
| Project-to-role links | 399 |
| Project-to-skill references | 850 |
| Learning guides | 179 |
| Duplicate project keys / guide keys | 0 / 0 |
| Missing or orphaned guide keys | 0 / 0 |
| Invalid project role/skill references | 0 / 0 |
| Invalid guide primary-role, skill-mapping, or prerequisite references | 0 / 0 |
| Guide title/difficulty mismatches against project definitions | 0 / 0 |
| Guide phase count / rubric total | 7 each / 100 points each |

Project keys match the lowercase hyphenated slug pattern and are unique in `projects.json`. Guide identity is `projectKey`, and guide keys match project keys one-to-one. Of 179 projects, 103 have multiple role links (maximum seven). `e-commerce-api` has two role links marked `isPrimary`; its guide selects `backend-developer`. This inconsistency is recorded for owner review and was not silently corrected. Multiple projects in the same role/difficulty band are valid: 78 such role/difficulty pairs have more than one project, with a maximum of 14. No uniqueness rule should collapse those projects.

The local catalog is not the historical production catalog. An earlier report recorded 74 production roles and 222 skills, while the current local JSON has 69 roles and 496 skills. That historical count and any alignment with the current database are not freshly verified.

### Project source fields

`prisma/data/projects/projects.json` contains project `key`, `title`, `description`, `category`, `difficulty`, `estimatedHours`, `roles[]` (`key`, `isPrimary`), `skills[]` (canonical skill keys), `outcomes[]`, `prerequisites[]`, `portfolioValue`, `source`, and `verificationStatus`.

The generator and importer treat project keys, role links, and skill links as catalog identity/references. The importer derives a primary legacy `careerRoleId` from the primary role and maps the full role list to `ProjectRole`. It currently sets `Project.technologies` from the project skill names even though the project JSON has no separate technology field. That mapping conflates canonical skills and technologies; a future importer revision should source stack names from `technologyStack.recommended` or add an explicitly separate technology field. Do not rewrite the existing dataset during this assessment.

### Guide fields

`project-learning-guides.v1.json` has catalog `schemaVersion: 1`, a `generatedFrom` marker, and one guide per project. Guide fields are `projectKey`, title, primary role, difficulty, 150–250 word overview, problem statement, learning objectives, prerequisite tiers, canonical skill mappings with rationale and practice location, technology stack guidance, ordered implementation phases, testing/validation, extension opportunities, deliverables, a 100-point rubric, portfolio/resume/README/repository/evidence/presentation/interview guidance, and quality notes.

These guide fields are not persisted by the current Prisma `Project` model or by the guide importer. The current UI resolves them from JSON.

## Current application and persistence boundaries

| Concern | Current source/owner | Repository evidence |
| --- | --- | --- |
| Project definitions and catalog search | Version-controlled JSON | `projects.json`, `project-catalog-filters.ts` |
| Full project guide | Version-controlled, versioned JSON | `project-learning-guides.v1.json`, `project-guide-service.ts` |
| Stable detail route | Project `key` / guide `projectKey` exact lookup | `/dashboard/projects/[projectKey]` |
| Personalized recommendation ranking | Existing database project records plus role/skill evidence | `src/lib/projects.ts` |
| Saved recommendation and user status/evidence | `ProjectRecommendation` row per student profile and project | Prisma model; unique `(studentProfileId, projectId)` |
| Roadmap progress | Existing `LearningRoadmap` / `RoadmapTask` records | Prisma models; guide links do not write these records |
| Project enrollment separate from recommendation | No separate model found | No `ProjectEnrollment`/`StudentProject` model in `schema.prisma` |

`ProjectRecommendation` stores relevance score, reason, status, repository/demo URLs, summary, demonstrated skills, and start/completion timestamps. It has a unique student-profile/project pair and a foreign key to `Project`. It is the existing progress-like record for recommendations; the UI must not create one merely because the catalog was viewed.

The Phase 3 recommendation endpoint adds an exact `canonicalKey` lookup when the generated Prisma schema and database support it. Its fallback keeps recommendations visible without a guide link. It deliberately does not join by approximate title. If a verified target lacks `Project.canonicalKey`, recommendation-to-guide linking remains unavailable until a separately reviewed compatibility design is approved; the catalog listing and stable-key detail routes still work from JSON.

## Persistence alternatives

| Criterion | A. JSON canonical | B. Persist guides in PostgreSQL | C. Hybrid (recommended) |
| --- | --- | --- | --- |
| Data integrity | JSON validation, unit tests, canonical-key/reference checks; no database foreign keys for guide data | Can add database constraints, but deeply nested guides need JSONB or many child tables and cross-table validation | JSON validates catalog definitions; database constraints protect user-specific records and the materialized `Project` projection |
| Review and rollback | Excellent source diffs; revert a catalog change through Git/deploy | Guide changes become database data updates and need migration/import history and backup recovery | Definitions remain reviewable in Git; user state remains database-managed |
| Read performance | One server-side load/cache per process; 3,156,894-byte guide JSON for 179 guides; no query per guide | Database queries and indexes; likely no advantage at this catalog size | Static list/detail content avoids database reads; recommendation queries remain as they are |
| Recommendation compatibility | Existing database ranking remains separate; exact guide linking needs a key on the DB project record | Same recommendation system, plus schema/import coupling | Keeps the existing ranking and status model; exact key link is conditional on schema support |
| Updates and rollback | Versioned catalog and generator; deployment required for a catalog release | Import/migration and branch/backup planning required | Catalog release by deploy; user state changes through existing application actions |
| Per-user progress | Not appropriate for shared JSON | Can be persisted, but guide content storage is not the same as user progress | Existing `ProjectRecommendation` remains the owner-scoped per-user record; no synthetic defaults |
| Production compatibility | The read-only catalog service has no Prisma import; independent of DB schema | Highest exposure to known schema drift and the unresolved database identity | Local UI works offline; DB-backed feature compatibility remains separately gated |
| Deployment complexity | JSON files must be included in server output; configured through output tracing | Requires migration, importer, schema compatibility, and recovery process | Existing output tracing plus the current DB recommendation integration |

### Why no guide migration is proposed

The JSON catalog already contains the fields required by all guide pages, and current pages can render from it without Prisma initialization. No current feature edits guides per student, queries guide content relationally, or requires database-side filtering. Therefore no `ProjectLearningGuide` table or `Project` guide JSON column is necessary now. `docs/PROJECT_CATALOG_MIGRATION_PROPOSAL.md` records this no-migration decision; it does not contain executable SQL.

If future requirements add student-authored guide annotations, collaborative guide editing, database-side publication controls, or per-guide user progress, model those separately. Do not place user-specific state inside the shared guide JSON or overload `ProjectRecommendation` without an explicit product/data design.

## Prisma compatibility matrix

Classification is explicit: **Repository-confirmed** means the checked-in Prisma schema/migrations establish the local shape. **Previously reported live evidence** means a repository report dated 9 December 2026; it was not refreshed for this assessment and did not independently establish a Neon branch. **Unknown** means it requires a future authorized read-only inspection after database identity verification.

| Model/relation | Repository-confirmed local shape | Previously reported live evidence (not fresh) | Current live status |
| --- | --- | --- | --- |
| `Project` | Base fields: `id`, `title`, nullable `description`, required `difficulty`, required `domain`, required string arrays `technologies`/`requiredSkills`, nullable `estimatedDuration`, `createdAt`, `updatedAt`. Enrichment: nullable unique `canonicalKey`, `shortDescription`, `learningOutcomes[]` and `prerequisiteSkillIds[]` default empty, nullable `category`, `portfolioValue`, repository/docs/dataset URLs, `source`, `verificationStatus`. | Earlier compatibility report described the live project schema as legacy and reported enrichment fields including `canonicalKey`, category, URLs, outcomes, portfolio value, prerequisites, source, and verification status absent. It did not provide a complete exhaustive `Project` column inventory. | Unknown; exact columns, types, nullability, defaults and indexes require a verified-target inspection. |
| `ProjectRole` | Explicit link model; required project/role FKs; `isPrimary` defaults false; unique `(projectId, careerRoleId)`; individual indexes; cascading deletes. Added by local career-intelligence migration. | Earlier report stated the table was absent and recommendation code needed the legacy `Project.careerRoleId` fallback. | Unknown; table and constraints require fresh inspection. |
| `_ProjectRequiredSkills` | Implicit many-to-many relation between Project and Skill; local initial migration creates the relation with a unique `(A,B)` index and foreign keys. `Project.requiredSkills` is also a string-array field, so the importer maintains both representations. | Prior project compatibility notes relied on project skill relations as a legacy fallback; they do not establish the current live relation definition. | Unknown; table/index/FK names and contents require fresh inspection. |
| `CareerRole` | Required `title`, `domain`, `requiredSkills[]`; nullable `description`; nullable unique `canonicalKey`; optional enrichment such as `family`, alternative titles, responsibilities, entry-level suitability, source and verification; role relations. | Earlier report found base role fields and the legacy `_CareerRoleRequiredSkills` relation, while reporting `canonicalKey` and richer metadata absent. | Unknown; exact current columns and relation constraints require fresh inspection. |
| `_CareerRoleRequiredSkills` / `RoleSkill` | Legacy implicit relation remains in Prisma. `RoleSkill` is a separate richer relation with unique role/skill pair and indexes. | Earlier report said `_CareerRoleRequiredSkills` was present and `RoleSkill` table absent. | Unknown; verify both relation variants and all keys before import. |
| `Skill` | Required `name` (unique), required `category`, generated `id`; optional description/technical flag/parent, aliases default empty; hierarchy and implicit project/role relations. There is no `canonicalKey` column. | Earlier report listed only `id`, `name`, `category`, `createdAt`, and reported aliases, description, technical flag and parent ID absent. | Unknown; exact current columns and unique/index definitions require fresh inspection. |
| `ProjectRecommendation` | User/project FKs; required relevance score; status default `RECOMMENDED`; optional reason/repository/demo/summary and lifecycle timestamps; `skillsDemonstrated[]` default empty; unique student/project pair and indexes. | The historical report did not establish an exhaustive live shape for this table. | Unknown; existing recommendation rows, constraints and data must be preserved and inspected before any change. |
| `LearningRoadmap` / `RoadmapTask` | User/role-specific roadmap and task rows, progress/status defaults, task status and source; no FK from a guide key. | Not freshly verified for the target in this assessment. | Unknown; guide pages do not read or write these records. |

### Local required/default and uniqueness constraints relevant to an importer

- `Project.title`, `difficulty`, `domain`, `technologies`, and `requiredSkills` are required without Prisma defaults; `createdAt` defaults, and Prisma supplies `updatedAt` on writes. `id` has a Prisma-side `cuid()` default.
- `Project.canonicalKey` is nullable but unique. PostgreSQL permits multiple NULLs in a normal unique index; every imported catalog project should nevertheless have a non-null key.
- `ProjectRole.projectId` and `careerRoleId` are required; `isPrimary` defaults false; the pair is unique. The schema has no database rule enforcing exactly one primary link per project.
- `CareerRole.title`, `domain`, `requiredSkills[]` and `Skill.name`, `category` are required. Skill names are unique locally; skill canonical keys are not stored as a DB field.
- `ProjectRecommendation.studentProfileId`, `projectId`, and `relevanceScore` are required; status defaults to `RECOMMENDED`; student/project pair is unique.
- The local migrations create these constraints, but this does not prove they are present in the target database.

### Git and migration history evidence

- Local migration inventory contains 27 migration directories. The initial migration creates base `Project`, `CareerRole`, `Skill`, `ProjectRecommendation` and implicit role/skill relations.
- Local migration `20261203120000_career_intelligence_knowledge_base` adds `Project.canonicalKey` and other project enrichment fields, adds `ProjectRole`, and adds other knowledge-base models. It does not add a learning-guide table or guide fields.
- The latest local migration `20261210120000_github_portfolio_intelligence` is unrelated to guide persistence.
- Commit `7ea6548` (“Enrich career project catalog with learning guides”) adds the versioned guide JSON, generator, tests and documentation without a Prisma schema change. Commit `832a488` introduced project recommendations. Commit `14b542d` revised schema/migration work. These are repository history facts, not evidence that migrations ran remotely.
- The repository's 9 December compatibility report records a prior read-only schema comparison and warns that the broad Prisma diff included unrelated live tables that are not in the local schema. Its target branch was not independently resolved. Do not apply that whole-schema diff or treat it as current target evidence.

## Importer assessment and compatibility risks

`scripts/import-career-intelligence.mjs --dry-run` loads all JSON files, validates data, prints counts, then exits before constructing `PrismaClient`. It passed during this assessment. The script imports the Prisma Client module at top level, but does not create a client or query a database on the dry-run path.

The real import path is not database-safe to execute based on current evidence. It uses Prisma upserts by `CareerRole.canonicalKey` and `Project.canonicalKey`, writes richer Skill fields, writes `RoleSkill`, `SkillRelation`, `LearningResource`, `DataSource`, and `ProjectRole`, and mutates both project skill representations. Those columns/tables were absent in the historical live report. The complete import is not wrapped as one all-or-nothing transaction; a later failure can leave earlier rows changed. Its exact update set also leaves removed project-role pairs in place, and it has no explicit retired-project/tombstone workflow.

The separate `prisma/seed.mjs` is not an alternative safe dry-run. It constructs `PrismaClient` at module scope and its `--dry-run` branch occurs only after database reads. Do not run it under the offline-only restriction.

Validation already present in the importer includes unique project/role/skill keys, known project skill/role keys, positive project hours, guide coverage and duplicate guide keys, overview word count, objective/phase count, phase description/skills-practiced arrays, rubric total, interview/discussion counts, guide skill and primary-role keys, and base role/skill/source validations. The stricter Phase 3 core validator and local tests additionally check guide identity/title/difficulty consistency, linked primary role, prerequisite skill IDs, nested validation sections, and missing/orphan guide behavior.

Known importer gaps to close before any future write:

1. Add strict schema-version and nested-shape validation for every guide section, including phase order/tasks/output/completion criteria, all prerequisite tiers, deliverables, rubric row types, portfolio arrays, and testing subsection arrays.
2. Reject projects whose role links do not contain exactly one primary role. Current JSON has one exception: `e-commerce-api` marks both `backend-developer` and `application-developer` primary.
3. Validate role and skill resolution as a complete preflight; do not silently `.filter(Boolean)` missing mapped IDs.
4. Separate technologies from canonical skills. The source project JSON currently has no technology field, and the importer copies skill names into `Project.technologies`.
5. Provide a deterministic catalog release identifier or content hash and a key-by-key proposed change report.
6. Report removed projects and removed role/skill links as candidates; never delete or cascade existing `ProjectRecommendation` rows automatically.
7. Define batch atomicity/recovery and target-schema preconditions. Do not assume `DataSource`/`DatasetImport` exist on the target.
8. Resolve skill keys to database IDs using a stable mapping. `Skill` has no canonical-key column; name-only matching is sensitive to renames and duplicates.

## Preconditions before any future database implementation

1. Independently verify the exact Neon project, branch ID/name, database and role in the approved secure console/configuration flow; resolve the known `28P01` failure without involving production credentials.
2. Verify restore/PITR/backup availability and recovery point with the database owner.
3. Run only the repository's guarded read-only identity, schema and migration-ledger checks against that verified isolated target. Capture exact columns, nullability, defaults, foreign keys, unique constraints/indexes, and current project/recommendation counts without exposing student rows.
4. Compare the target to the full importer field set. The previous compatibility report and local migration directory are not enough to establish that the migration is applied.
5. Produce an offline key-based dry-run diff, including duplicate/renamed/missing role and skill keys, project removals, multi-role changes and the `e-commerce-api` primary-role ambiguity.
6. Obtain explicit approval for any migration/import and take a verified recovery point. Do not use `db push` or the whole-schema Prisma diff.

## Limits and remaining unknowns

- No live database identity, current schema, applied migration ledger/checksum, target role, credentials, or backup status was inspected in this phase.
- The prior live-schema evidence is dated 9 December 2026 and its report says it did not independently resolve the Neon branch. It must remain historical until refreshed on a verified isolated target.
- Local role and skill counts differ from historical production counts. No catalog merge or update was attempted.
- Whether `Project.canonicalKey` and `ProjectRole` exist on the current target is unknown. Exact recommendation-to-guide linking may be unavailable on a legacy target; do not substitute title matching.
- The content structure is validated, but the guide text uses generated instructional templates and still needs domain expert review.
