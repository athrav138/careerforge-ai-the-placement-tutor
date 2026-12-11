# CareerForge Production Schema Compatibility Report

**Inspection date:** 9 December 2026  
**Scope:** CareerFit, profile read/save, Skill Gap, profile resume summary, Settings preferences, and the roadmap/project links exposed by those screens.  
**Database access:** Read-only Prisma and PostgreSQL catalog queries using the configured Neon URL. The connected database reported `neondb`, schema `public`; this inspection did not independently resolve a Neon branch name.  
**Writes and migrations:** None. A Prisma schema diff was generated in memory for comparison and discarded; it was not applied.

## Executive result

The role catalog is internally consistent in the inspected database:

| Check | Result |
| --- | ---: |
| Career roles | 74 |
| Skills | 222 |
| Legacy role-skill mappings | 787 |
| Roles without mappings | 0 |
| Orphaned role mappings | 0 |
| Orphaned skill mappings | 0 |
| Duplicate role-skill pairs | 0 |
| Duplicate normalized role titles | 0 |
| Duplicate normalized skill names | 0 |
| Roles missing title, domain, or description | 0 |

The live schema supports the basic role list, profile fields, declared skills, career-analysis record, and assessment evidence queries. The `RoleSkill` table and richer career-intelligence metadata are absent, so the application must use the legacy `_CareerRoleRequiredSkills` relation and must leave requirement proficiency unverified.

The SkillGap table supports a legacy current-state row per student, role, and skill. It does **not** support the current Prisma snapshot shape linked to a specific CareerAnalysis or numeric score columns. A code-only fallback can preserve current status in the legacy fields; per-analysis history and numeric gap scores require schema changes.

## Live columns used by the inspected workflow

`?` means the column is nullable in the live database. Only schema metadata was read; no student values were queried.

| Table | Live columns relevant to this scope | Compatibility |
| --- | --- | --- |
| `User` | `id`, `name`, `email`, `neonAuthUserId?`, `createdAt`, `updatedAt`, `passwordHash?` | Session-owned profile lookup and the profile foreign key are supported. |
| `StudentProfile` | `id`, `userId`, `phone?`, `location?`, `college?`, `degree?`, `branch?`, `graduationYear?`, `cgpa?`, `careerGoal?`, `targetDomain?`, `profileCompletion`, `createdAt`, `updatedAt`, `certifications?`, `databases?`, `experience?`, `frameworks?`, `github?`, `linkedin?`, `portfolio?`, `preferredDomain?`, `preferredJobType?`, `programmingLanguages?`, `projects?`, `targetCareerId?`, `tools?` | Core profile read/save and career target fields exist. `mentorTone`, `recommendationFrequency`, and `portfolioVisibility` do not. |
| `StudentSkill` | `id`, `studentProfileId`, `skillId`, `level` (NOT NULL), `yearsOfExperience?`, `createdAt`, `updatedAt` | The live `level` constraint is stricter than Prisma’s nullable field. The active profile writer supplies `UNASSESSED`. |
| `Skill` | `id`, `name`, `category`, `createdAt` | Canonical ID/name lookups work. `aliases`, `description`, `isTechnical`, and `parentSkillId` are absent. |
| `CareerRole` | `id`, `title`, `domain`, `description?`, `requiredSkills?`, `createdAt`, `updatedAt` | The legacy role list fields exist. `canonicalKey`, `family`, alternative titles, responsibilities, source, and verification metadata are absent. |
| `_CareerRoleRequiredSkills` | `A`, `B` | Present, unique on `(A, B)`, with foreign keys from `A` to `CareerRole.id` and `B` to `Skill.id`. |
| `RoleSkill` | **Table absent** | Role importance, required proficiency/score, verification source, and `verifiedAt` cannot be read from this table. |
| `CareerAnalysis` | `id`, `studentProfileId`, `careerRoleId`, `matchPercentage`, `matchedSkills?`, `missingSkills?`, `recommendations?`, `createdAt` | Fields used by current analysis persistence exist. The three arrays are nullable in the database; aggregate inspection found zero nulls in the 25 existing records. |
| `SkillGap` | `id`, `studentProfileId`, `careerRoleId`, `skillId`, `currentLevel`, `requiredLevel`, `gapLevel`, `priority`, `createdAt`, `updatedAt` | Legacy current-state fields exist. `careerAnalysisId`, `currentScore`, `requiredScore`, and `gapPoints` are absent. |
| `SkillPerformance` | `id`, `studentProfileId`, `skillId`, `totalQuestions`, `attemptedQuestions`, `correctAnswers`, `incorrectAnswers`, `accuracy`, `classification`, `priority`, `assessmentCount`, `lastAssessedAt`, `createdAt`, `updatedAt` | Fields selected by Skill Gap evidence reads exist. |
| `AssessmentAttempt` | `id`, `assessmentId`, `studentProfileId`, `startedAt`, `completedAt?`, `status`, `score?`, `percentage?`, `correctAnswers?`, `incorrectAnswers?`, `unanswered?`, `createdAt` | Fields used to find completed attempts exist. |
| `AssessmentAnswer` | `id`, `attemptId`, `questionId`, `selectedAnswer`, `isCorrect`, `answeredAt` | Fields used to derive answered skill evidence exist. |
| `Question` | `id`, `question`, `category`, `difficulty`, `optionA`, `optionB`, `optionC`, `optionD`, `correctAnswer`, `explanation?`, `skillId?`, `createdAt`, `updatedAt` | The nested answer-to-question skill lookup is supported. |
| `Resume` / `ResumeAnalysis` | Profile summary fields (`studentProfileId`, `createdAt`, `analysis.atsScore`) exist. | The normal profile summary selection is supported. Production `ResumeAnalysis.sectionScore` is NOT NULL while Prisma allows null; `scoreResumeText` currently always supplies a numeric score, and the profile summary does not read this field. |

The legacy `CareerAnalysis` arrays and `CareerRole.requiredSkills` are nullable in the schema. Aggregate checks found no null values in existing records for these fields. Readers should still normalize nullable arrays to empty arrays for defensive compatibility.

## Compatibility classification

### 1. Read-only safe with the existing schema

- **Career role list:** `/api/career/roles` first attempts richer `RoleSkill` fields, then its missing-schema fallback selects `CareerRole` base fields and the legacy `_CareerRoleRequiredSkills` relation. The catalog and mapping integrity checks above passed.
- **Career analysis input reads:** Profile skill IDs/names, role IDs/titles/domains/descriptions, and legacy role-skill IDs/names are present. Canonical ID matching is supported.
- **CareerAnalysis write shape:** `StudentProfile.targetCareerId` and `targetDomain` exist. `CareerAnalysis` has the fields written by the current route. Its update/create calls use explicit selections. This establishes schema compatibility only; no write was attempted.
- **Profile GET and profile save fields:** The normal profile GET selection uses available fields. The profile save’s explicit SQL column list matches the live profile columns inspected, and its StudentSkill insert supplies the live NOT NULL `level` value `UNASSESSED`. The profile form now blocks saving if the saved profile did not load.
- **Skill Gap calculation reads:** Student declarations, assessment aggregates, completed attempts, answers, question skill IDs, and legacy role mappings are available. The service can calculate a current report without reading SkillGap snapshot rows. Missing role requirement metadata remains explicitly unverified.
- **Roadmap knowledge-base fallback:** The current roadmap code catches missing `SkillRelation` and `LearningResource` tables and continues without prerequisite ordering or resource links.

### 2. Code compatibility fixes; no migration needed for degraded behavior

- **Legacy role requirements:** Keep using `_CareerRoleRequiredSkills` for required skill names. Do not infer verified proficiency or scores from this relation. To expose verified levels, the missing `RoleSkill` metadata must be populated through a reviewed schema/data change.
- **SkillGap current-state persistence:** Implemented locally. On the verified legacy schema, it uses the unique key `(studentProfileId, careerRoleId, skillId)` and existing `currentLevel`, `requiredLevel`, `gapLevel`, and `priority` columns. If a newer schema has replaced that index with per-analysis uniqueness, it updates/inserts a current-state row with a NULL analysis link under the same student-profile lock. Both paths are owner-scoped, transactionally serialized against career-analysis creation, idempotent within the lock, and skip an older analysis if a newer one exists. Neither path attaches current-state rows to a particular CareerAnalysis or persists numeric scores. No database write was run to validate these paths.
- **Project role fallback:** `ProjectRole` is absent. Project listing, detail, recommendation generation, and recommendation detail/update routes now explicitly select the verified legacy `Project` columns; recommendation generation falls back to legacy role and skill relations, then to base Project columns if the optional skill relation is unavailable. No authenticated production project workflow was run.
- **Profile preferences:** The GET path can continue returning defaults and keep controls disabled. There is no existing preference column to write to safely. A migration is required if persistent preferences are a product requirement.
- **StudentSkill nullability:** The live constraint is NOT NULL, despite Prisma declaring `level` nullable. Keep explicit `UNASSESSED` on all active writers. No migration is needed for this workflow’s current writer.
- **Nullable legacy arrays:** Normalize nullable analysis arrays defensively. Current aggregate data had no nulls, so this is a code hardening item, not a current data anomaly.
- **Optional role/skill metadata:** Missing `CareerRole` enrichment and `Skill` alias columns do not block the inspected paths that use canonical IDs, names, and the legacy mapping. Add a migration only if those richer fields become required.

### 3. Migration required for the full newer feature set

- **Verified role requirements:** `RoleSkill` is absent. Requirement importance, verified proficiency, numeric requirement scores, source, and verification timestamp cannot be represented by the current role mapping. Until migrated, show `Requirement level not verified.`
- **Per-analysis SkillGap snapshots and numeric scores:** `SkillGap.careerAnalysisId`, `currentScore`, `requiredScore`, and `gapPoints` are absent. The current Prisma upsert therefore cannot persist its full model shape on production. A legacy current-state upsert is possible as a code fix, but analysis-specific history and numeric score storage require these columns and the corresponding unique key.
- **Settings preference persistence:** `StudentProfile.mentorTone`, `recommendationFrequency`, and `portfolioVisibility` are absent. The current preference PATCH cannot persist these settings safely on this schema.
- **Learning-resource catalog:** `LearningResource`, `_LearningResourceToSkill`, and `SkillRelation` are absent. Current roadmap code degrades without them; curated resources and prerequisite ordering require the corresponding catalog schema and data.
- **Data import support:** `DataSource` and `DatasetImport` are absent. These are import/admin schema requirements, not prerequisites for reading the current 74-role catalog.

## Whole-schema diff safety finding

A read-only Prisma-to-live diff summarized **63 proposed DDL statements**, including 7 table creates, 23 table alters, 4 table drops, and 28 index creates (constraint operations are included in the table-alter statements). It was not applied. Among the proposed drops are live `JobApplication`, `JobOpportunity`, `JobRecommendation`, and `Notification` tables that are not represented in the current Prisma schema. **Do not apply this generated diff as a deployment migration.** It would affect unrelated existing data. Other drift includes `Project`, `ProjectRole`, `LearningResource`, `SkillRelation`, and indexes; those need separate feature-specific review.

The rest of the detected table-level drift is classified below so the whole-schema diff is not mistaken for a CareerFit-only change:

| Diff item | Classification | Effect |
| --- | --- | --- |
| `CareerRole` enrichment columns (`canonicalKey`, `family`, alternative titles, source and verification metadata) | Code compatibility for current pages; migration only for enriched catalog features | Current role matching can use title, domain, description, ID, and the legacy mapping. |
| `Skill` enrichment columns (`aliases`, description, technical flag, parent ID) | Code compatibility for current profile matching; migration for alias/hierarchy features | Current matching uses canonical ID and name. |
| `StudentProfile` preference columns | Migration required for persistent settings | Current profile API can return defaults; the preference PATCH cannot persist absent columns. |
| `StudentSkill.level` nullable change | Code compatibility | Keep writing `UNASSESSED`; the live NOT NULL constraint is valid for the active profile writer. |
| `SkillGap` analysis ID and score columns | Code compatibility for one current state; migration for per-analysis/numeric snapshots | The legacy unique index allows a current-state upsert, but no per-analysis history or numeric score storage. |
| `Project` enrichment columns (`canonicalKey`, category, URLs, learning outcomes, portfolio value, prerequisites, source and verification status) | Code compatibility for the legacy project catalog | Current project reads must select only live fields; current no-select queries return absent Prisma scalar fields and can fail. |
| `ProjectRole` table | Code compatibility for project recommendations; migration for multi-role project tagging | Recommendation service has a legacy `careerRoleId` fallback. Its current fallback still needs a live-column Project selection. |
| `LearningResource`, `SkillRelation`, `_LearningResourceToSkill` tables | Code compatibility for degraded roadmap; migration for resources and prerequisite graph | Current roadmap catches these missing tables and can proceed without links/order. |
| `DataSource`, `DatasetImport` tables | Migration required for the catalog import/audit pipeline | Not required to read the already-loaded role catalog. |
| `ResumeAnalysis.sectionScore` nullability | Code compatibility | Live column is NOT NULL while Prisma permits NULL. The current resume scorer must always provide a numeric section score when writing. Profile summary reads only `atsScore`. |
| `JobApplication`, `JobOpportunity`, `JobRecommendation`, `Notification` live tables missing from current Prisma schema | Preserve and review separately | They contain existing live schema/data but are not represented by the current Prisma models. The generated diff proposes dropping them; do not do that without a separate preservation plan. |
| Missing composite indexes on CareerAnalysis, AssessmentAttempt, LearningRoadmap, ProjectRecommendation, and Resume | Performance-only migration candidates | These are query-performance differences, not missing selected columns; review query plans before adding indexes. |

## Recommended implementation order

1. Keep the CareerRole legacy fallback and verified-level warning.
2. The legacy SkillGap upsert and Project live-column selections are implemented locally; verify them through a permitted authenticated test account only when write verification is authorized.
3. Keep Settings preference controls unavailable until schema support is reviewed.
4. Review any schema change against the known migration checksum discrepancy and an independently restorable backup before considering migration work.

## Remaining verification limits

- No authenticated profile, analysis, SkillGap, settings, roadmap, or project workflow was executed. An end-to-end integration test is prepared, but the strict integration migration guard currently expects 26 migrations while this workspace contains 27; it was not bypassed. Local unit tests model concurrent refresh ordering but do not prove PostgreSQL lock behavior.
- No individual student rows were read.
- The configured database reported `neondb.public`; this report did not independently confirm the Neon branch name.
- The previously reported migration checksum discrepancy and independent backup uncertainty remain unresolved.
- No schema change, database write, seed, migration, commit, push, or deployment was performed.
