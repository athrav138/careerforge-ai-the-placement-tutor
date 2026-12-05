# Career Intelligence Data Audit

> Historical snapshot from the earlier schema/data audit. Its build-blocked, migration-count, and pre-KB model observations are not current verification results; consult `PRODUCTION_READINESS_REPORT.md` and `DATABASE_COMPATIBILITY_AUDIT.md` for the current local state. This historical document is retained for provenance.

**Date:** 2026-12-03
**Phase:** 1 — existing-system audit (no code changes made)
**Scope:** Prisma schema, seed data, career/skill/project services, module integrations.

## 1. Existing relevant Prisma models

The schema (`prisma/schema.prisma`, 998 lines, ~40 models) already contains the core entities needed for the knowledge base:

| Logical entity | Existing model | Notes |
|---|---|---|
| Career role | `CareerRole` (L137) | `id`, `title`, `domain`, `description?`, `requiredSkills String[]` (skill IDs), `skillRelations` M-N to `Skill`, relations to analyses/recommendations/roadmaps/projects/questions |
| Skill master | `Skill` (L96) | `id`, `name @unique`, `category`, timestamps only — **no description, aliases, proficiency, or relations** |
| Student-declared skill | `StudentSkill` (L116) | profile↔skill with `level` (BEGINNER/INTERMEDIATE/ADVANCED/EXPERT) and `yearsOfExperience` |
| Assessed skill evidence | `SkillPerformance` (L695) | accuracy/classification per skill — student evidence, separate from catalogue |
| Role→skill mapping | implicit via `CareerRole.skillRelations` + `requiredSkills[]` | **binary only — no importance, proficiency, mandatory flag, reason, or provenance** |
| Skill gaps | `SkillGap` (L196) | `currentLevel`, `requiredLevel`, `gapLevel` (LOW/MEDIUM/HIGH/CRITICAL), `priority`, unique per (profile, role, skill) — **read by action-center + dashboard, never written** |
| Career recommendations | `CareerRecommendation` (L176) | `matchScore`, `explanation`, unique per (profile, role) — **never written** |
| Career analysis | `CareerAnalysis` (L159) | snapshot: `matchPercentage`, `matchedSkills[]`, `missingSkills[]`, `recommendations[]` per (profile, role) |
| Project catalogue | `Project` (L566) | `title`, `description?`, `difficulty` (EASY/MEDIUM/HARD), `domain`, `technologies[]`, `requiredSkills[]`, `skillRelations` M-N, `careerRoleId?`, `estimatedDuration` hours — **no difficulty BEGINNER/EXPERT scale, no outcomes, milestones, prereqs, URLs, provenance** |
| Student project tracking | `ProjectRecommendation` (L588) | per-student status/relevance/reason — student data, must not be overwritten |
| Learning roadmap | `LearningRoadmap`/`RoadmapTask` (L223/245) | per-student; tasks have `category`, `source`, `priority`, `skillId?` |
| Learning resources | **none** | No `LearningResource` model exists |
| Provenance/import | **none** | No `DataSource`/`DatasetImport` models exist |

**Missing logical entities:** `RoleSkill` detail (importance/proficiency/mandatory/reason/evidence), `SkillRelation` (prerequisites/related), `LearningResource`(+skill links), `DataSource`, `DatasetImport`, richer `Project` metadata, skill aliases/descriptions.

## 2. Existing seed data

`prisma/seed.mjs` (582 lines) seeds:

- **10 career roles** (hardcoded `roles` map, L5–16): Data Analyst, Data Scientist, Data Engineer, Full Stack Developer, Backend Developer, Frontend Developer, ML Engineer, Cloud Engineer, DevOps Engineer, Cybersecurity Analyst. IDs `seed-<slug>`.
- **~15 skills** upserted by name (lowercased), category `CAREER`.
- **10 aptitude skills** (arithmetic, probability, statistics, reasoning, problem solving, python, sql, java, data structures, algorithms).
- **30 questions** across 6 categories linked to aptitude skills.
- **10 projects** (L31–132) with title/career/difficulty(EASY|MEDIUM|HARD)/technologies/skills/estimatedDuration — connected to a single `careerRoleId` each.

`src/lib/career-roles.ts` duplicates the same 10-role dataset as `careerRoleDataset` and exports `ensureCareerRoles()` — **imported by `api/career/analyze` but never called** (dead import; roles exist only if seed ran).

## 3. Role/skill/project coverage gaps

- Roles: 10 of the ~40–60 requested; no career *family* field (only free-text `domain` with 3 values in seed); no entry-level/internship suitability, alternative titles, responsibilities.
- Skills: ~25 total, flat `name`+`category`; no aliases (so "JS"/"JavaScript", "Postgres"/"PostgreSQL" mismatches), no descriptions, no prerequisite graph.
- Role-skill mapping: binary membership only; `matchPercentage = matched/required` treats every required skill equally.
- Projects: 10, single-role each, difficulty scale EASY/MEDIUM/HARD (≠ requested BEGINNER/INTERMEDIATE/ADVANCED/EXPERT), no skill-development mapping distinct from `requiredSkills`, no outcomes/prereqs/resources.

## 4. Inconsistencies & defects found

1. `SkillGap` + `CareerRecommendation` are **write-never, read-always**: `action-center.ts:33` and `dashboard-overview.ts` query them; no code path creates rows → Action Center career actions and dashboard "top gaps / recommended roles" are permanently empty.
2. `ensureCareerRoles` dead import in `api/career/analyze/route.ts`.
3. `CareerRole.requiredSkills String[]` duplicates `skillRelations` — two sources of truth kept in sync manually by seed upserts.
4. Seed uses `difficulty: "MEDIUM"/"HARD"` while spec wants BEGINNER/INTERMEDIATE/ADVANCED/EXPERT; `RoadmapTask.difficulty` also uses EASY/MEDIUM/HARD — scale mismatch to resolve carefully.
5. `Project.estimatedDuration` is hours (Int); spec wants estimated completion time — compatible but must be documented.
6. Skill matching (`career/analyze`) uses `normalizeSkillName` (NFKC + lowercase + whitespace) only — no alias resolution.
7. `Skill.category` is a free string; seed mixes "CAREER" for everything.

## 5. APIs & services depending on these records

| Consumer | Uses |
|---|---|
| `GET /api/career/roles` | `CareerRole` + `skillRelations` |
| `POST /api/career/analyze` | `StudentSkill`, `CareerRole.skillRelations` → writes `CareerAnalysis`, updates `targetCareerId`/`targetDomain` |
| `src/lib/readiness.ts` | latest `CareerAnalysis` for career dimension + skill-coverage sub-score; recommendations link `/dashboard/career` |
| `src/lib/roadmap.ts` (`collectUnifiedGaps`, `generateRoadmap`) | latest `CareerAnalysis.missingSkills`, `SkillPerformance`, resume gaps → `RoadmapTask`s |
| `src/lib/projects.ts` (`refreshProjectRecommendations`) | `CareerAnalysis.missingSkills`, resume/aptitude gaps, `Project.requiredSkills`/`skillRelations`, `careerRoleId` → scored `ProjectRecommendation`s |
| `src/lib/action-center.ts` | `SkillGap` (empty today), roadmap/projects/jobs/resume/interview/github/linkedin/readiness → `CareerAction`s |
| `src/lib/placement-preparation.ts` | latest `CareerAnalysis` summary |
| `src/lib/dashboard-overview.ts` | `CareerAnalysis`, `SkillGap`, `CareerRecommendation`, `SkillPerformance`, roadmap, resume, aptitude, interview, projects, jobs, actions, mentor, integrations, notifications |
| `GET /api/analytics`, `src/lib/readiness-analytics.ts` | `CareerAnalysis` history/counts |
| `src/app/api/profile` | latest `CareerAnalysis` for summary (post-Module-1: no fabricated fit) |
| Interview module | `CareerRole`/`Skill` via `interviewQuestions` relation |

## 6. Recommended database changes (proposal — Phase 2 will detail)

**Extend, don't duplicate:**

- `Skill`: add `description?`, `aliases String[]`, `isTechnical Boolean?`, `parentSkillId?` (self-relation), keep `category` but standardize values; add `SkillRelation` model (or `SkillPrerequisite`) for PREREQUISITE/RELATED/ALTERNATIVE/EXTENSION/COMPLEMENTARY edges.
- `CareerRole`: add `family`, `canonicalKey` (e.g. `ROLE_ML_ENGINEER`), `alternativeTitles String[]`, `shortDescription?`, `responsibilities String[]`, `entryLevelSuitability`, `experienceLevel`, `source`, `sourceRef`, `verifiedAt`; keep `domain` for backward compat.
- New `RoleSkill` join model replacing/augmenting `skillRelations`+`requiredSkills[]`: `importance` (ESSENTIAL/IMPORTANT/OPTIONAL), `requiredProficiency` (BEGINNER/BASIC/INTERMEDIATE/ADVANCED), `mandatory Boolean`, `reason?`, `source`, `confidence`, `verifiedAt`. Keep `skillRelations` populated for backward compatibility during transition.
- `Project`: add `canonicalKey`, `shortDescription?`, `learningOutcomes String[]`, `prerequisiteSkills` (via relation or `prerequisiteSkillIds`), `difficultyLevel` mapping or migrate to BEGINNER/INTERMEDIATE/ADVANCED/EXPERT with a compatibility view, `estimatedHours` (keep `estimatedDuration`), `portfolioValue?`, `repoUrl?`, `docsUrl?`, `datasetUrl?`, `source`, `verificationStatus`.
- New `ProjectSkill` detail if per-project skill role (develops vs requires) is needed — or reuse `skillRelations` + a `kind` field.
- New `ProjectRole` M-N (project ↔ multiple roles) — today only single `careerRoleId`.
- New `LearningResource` + `LearningResourceSkill`.
- New `DataSource` + `DatasetImport` (+ optional `DatasetImportRecord`) for provenance.
- `SkillGap`/`CareerRecommendation`: decide compute-on-read vs persisted; minimum viable fix is a service that derives gaps from `CareerAnalysis`+`SkillPerformance` so Action Center/dashboard stop depending on never-written tables (or start writing them during analyze).

**Do NOT create:** a second Skill/Role/Project model, student-evidence tables, or anything touching `StudentProfile`/attempts/snapshots.

## 7. Data sources & strategy

- Primary structured input: **curated JSON datasets** under `prisma/data/` (roles, skills, role-skills, projects, project-skills, resources, sources) — authored/normalized in-repo, license-clean, no scraping.
- Reference taxonomies: O*NET and ESCO used as *references* for role titles/skills during authoring; their content is not bulk-imported (licensing + relevance).
- No fabricated URLs: project `repoUrl`/`docsUrl`/`datasetUrl` left null unless verified; resources only with real, checked URLs.
- Import: idempotent upsert pipeline in `src/lib/data-import/` + `prisma/data/` JSON; dry-run mode mandatory; Prisma transactions per batch.

## 8. Import & validation strategy

- Stable keys: `canonicalKey`/`seed-<slug>` IDs; upserts on unique constraints.
- Validators: duplicate canonical names, alias collisions, missing descriptions, role-skill refs to nonexistent skills, project difficulty enum, URL format, prerequisite cycle detection (DFS), orphan mappings.
- Dry-run report: inserts/updates/skips/conflicts per entity.
- Tests: `tests/local/` specs for normalization, dedupe, cycle detection, idempotent re-import (against mocked Prisma or a disposable SQLite? — Neon-only; validation tests will be pure-function + dry-run level since no live DB is available).

## 9. Module integration points (Phase 7)

- `career/analyze` + new shared `career-match` service → consume `RoleSkill` importance/proficiency.
- `roadmap.ts collectUnifiedGaps` → consume role requirements + skill prerequisites.
- `projects.ts rankProject` → consume `ProjectRole`/`ProjectSkill` + difficulty scale + prereqs.
- `action-center.ts` + `dashboard-overview.ts` career section → real `SkillGap`/`CareerRecommendation` data (computed or persisted).
- `placement-preparation.ts` → same requirement source.
- Readiness formula: **unchanged** (nine dimensions, existing weights).

## 10. Environment & safety notes

- No live Neon access (isolated test credentials invalid — documented in `FINAL_APPLICATION_VERIFICATION_REPORT.md`). All import work targets the **dry-run/pure-function** level plus optional local verification; production population stays **pending approval**.
- `npm run build` currently blocked by unrelated stale node process on port 3100 locking the Prisma engine DLL; `npx next build` passes.
