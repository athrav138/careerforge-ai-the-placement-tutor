# Career Intelligence Data Architecture

**Date:** 2026-12-03 · **Status:** Proposed → implemented in schema (migration pending application)

## Logical model → Prisma mapping

| Logical entity | Prisma model | Change |
|---|---|---|
| Career role | `CareerRole` | extended |
| Skill master | `Skill` | extended |
| Role→skill requirement | **new `RoleSkill`** | replaces binary `skillRelations` as source of truth (kept in sync for compat) |
| Skill relationships | **new `SkillRelation`** | directed edges with type |
| Project catalogue | `Project` | extended |
| Project→role | **new `ProjectRole`** | project may serve many roles |
| Project→skill | `Project.skillRelations` (+ new `ProjectSkill` only if per-skill role needed — deferred; `requiredSkills[]` kept for compat) | unchanged |
| Learning resources | **new `LearningResource`** | + implicit M-N `skills` |
| Provenance | **new `DataSource`, `DatasetImport`** | import audit trail |
| Student evidence | `StudentSkill`, `SkillPerformance`, `SkillGap`, `CareerAnalysis`, `CareerRecommendation`, `ProjectRecommendation` | **untouched** — catalogue never overwrites student data |

## New/extended fields

### `Skill` (extended)
`description?`, `aliases String[]`, `isTechnical?`, `parentSkillId?` (self-FK, acyclic by validation).

### `SkillRelation` (new)
`fromSkillId → Skill`, `toSkillId → Skill`, `type` ∈ PREREQUISITE | RELATED | ALTERNATIVE | EXTENSION | COMPLEMENTARY. Unique `(from,to,type)`; indexes on both FKs. PREREQUISITE edges validated acyclic at import.

### `CareerRole` (extended)
`canonicalKey @unique` (e.g. `ROLE_ML_ENGINEER`), `family` (SOFTWARE_DEVELOPMENT | MOBILE | DATA_ANALYTICS | DATA_SCIENCE | DATA_ENGINEERING | AI | ML_DEEP_LEARNING | CYBERSECURITY | CLOUD_DEVOPS | NETWORKING_SYSTEMS | DATABASE_QA | EMERGING_TECH), `alternativeTitles[]`, `shortDescription?`, `responsibilities[]`, `entryLevelSuitability` (ENTRY_LEVEL|INTERNSHIP|JUNIOR|MID|SENIOR), `experienceLevel?`, `source?`, `sourceRef?`, `verifiedAt?`. `domain` retained for backward compatibility.

### `RoleSkill` (new)
`careerRoleId`, `skillId`, `importance` ∈ ESSENTIAL|IMPORTANT|OPTIONAL, `requiredProficiency` ∈ BEGINNER|BASIC|INTERMEDIATE|ADVANCED, `mandatory Boolean`, `reason?`, `source?`, `confidence?`, `verifiedAt?`. Unique `(careerRoleId, skillId)`.

### `Project` (extended)
`canonicalKey @unique`, `shortDescription?`, `learningOutcomes[]`, `prerequisiteSkillIds[]` (skill IDs, validated), `category?` (project family), `portfolioValue?`, `repoUrl?`, `docsUrl?`, `datasetUrl?`, `source?`, `verificationStatus?` (CURATED_CONCEPT|VERIFIED_EXTERNAL|UNVERIFIED). `difficulty` values standardized to BEGINNER|INTERMEDIATE|ADVANCED|EXPERT in new data; existing EASY/MEDIUM/HARD rows mapped (EASY→BEGINNER, MEDIUM→INTERMEDIATE, HARD→ADVANCED) during import with a compatibility note — consumers must tolerate both during transition.

### `ProjectRole` (new)
`projectId`, `careerRoleId`, `isPrimary Boolean`; unique pair.

### `LearningResource` (new)
`title`, `provider?`, `url`, `type` (COURSE|DOCUMENTATION|TUTORIAL|ARTICLE|DATASET|BOOK), `difficulty?`, `durationMinutes?`, `language?`, `isFree?`, `outcomes[]`, `source?`, `verificationStatus?`, `lastVerifiedAt?`; implicit M-N `skills Skill[]`.

### `DataSource` / `DatasetImport` (new)
`DataSource`: name, url?, license?, attribution?, notes?. `DatasetImport`: dataSourceId?, entityType, batchKey, dryRun, recordCount, status, ranAt, details Json?.

## ER (simplified)

```mermaid
erDiagram
  CareerRole ||--o{ RoleSkill : requires
  Skill ||--o{ RoleSkill : required_by
  Skill ||--o{ SkillRelation : from
  Skill ||--o{ SkillRelation : to
  Skill ||--o{ Skill : parent
  CareerRole ||--o{ CareerAnalysis : analyzed_in
  CareerRole ||--o{ CareerRecommendation : recommends
  CareerRole ||--o{ SkillGap : gaps
  CareerRole ||--o{ LearningRoadmap : guides
  CareerRole ||--o{ ProjectRole : targets
  Project ||--o{ ProjectRole : serves
  Project }o--o{ Skill : develops
  Project ||--o{ ProjectRecommendation : suggested_to
  LearningResource }o--o{ Skill : teaches
  DataSource ||--o{ DatasetImport : produced
```

## Data flow

```
prisma/data/*.json  →  src/lib/data-import/ (parse→normalize→resolve→validate→dry-run/import)
                    →  Prisma upserts (idempotent, batched, transactional)
                    →  CareerRole/Skill/RoleSkill/SkillRelation/Project/ProjectRole/LearningResource
                    →  consumed by: career analyze/match, roadmap gaps, project ranking,
                       action center, dashboard overview, placement preparation
```

Student evidence (`StudentSkill`, `SkillPerformance`, `SkillGap`, `CareerAnalysis`, `ProjectRecommendation`) remains the *only* source of what a student can demonstrate; catalogue data defines only what roles require.

## Import architecture

- `prisma/data/{roles,skills,role-skills,skill-relations,projects,project-roles,learning-resources,sources}/` JSON files.
- `src/lib/data-import/`: `normalize.ts` (names/aliases), `validate.ts` (refs, cycles, dupes, URLs), `import.ts` (dry-run + transactional upserts), `report.ts`.
- CLI: `npx tsx src/lib/data-import/cli.ts --dry-run` / `--apply` (tsx already available via devDeps? — verify; else node script).
- Every record carries `source`/`sourceRef`/`verifiedAt`; every run writes a `DatasetImport` row.

## Module integration (Phase 7)

- New `src/lib/career-match.ts`: shared requirement computation from `RoleSkill` (importance-weighted match) reused by `api/career/analyze` and recommendation services.
- `SkillGap`/`CareerRecommendation`: populate during analyze (or compute-on-read in action-center/overview) — decision documented in Phase 7.
- `projects.ts`: prefer `ProjectRole`/`ProjectSkill` + difficulty + prereqs when present; fall back to legacy fields.
- Readiness formula unchanged.
