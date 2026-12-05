# Phase 7 — Read-Only Integration Audit

> Historical snapshot from before the current Career Intelligence and Module 3 worktree changes. Paths, model state, migration counts, and verification claims below may be superseded; see the current stabilization and production-readiness reports.

Audit of every service/API that must consume the Career Intelligence Knowledge Base
(`prisma/data/*` → Skill / CareerRole / RoleSkill / Project / ProjectRole / SkillRelation /
LearningResource). No application code changed by this audit.

## Current consumption map

| Module | File | What it reads today | KB-ready? |
|---|---|---|---|
| Career roles list | `src/app/api/career/roles/route.ts` | `careerRole` + `skillRelations` (M2M names only) | ⚠️ reads `skillRelations`, not `roleSkills` |
| Career analysis | `src/app/api/career/analyze/route.ts` | `careerRole.roleSkills` (fallback `skillRelations`), creates `CareerAnalysis`, calls `refreshSkillGapSnapshot` | ✅ prefers `roleSkills` — will pick up imported mappings automatically |
| Seeded roles (dead?) | `src/lib/career-roles.ts` | Hardcoded 10-role `careerRoleDataset` + `ensureCareerRoles()` | ⚠️ would overwrite `requiredSkills`/`skillRelations` if still invoked |
| Skill gap | `src/lib/skill-gap-service.ts` | `roleSkills{importance, requiredProficiency, requiredScore, mandatory, source, verifiedAt}` | ✅ fully compatible — importer populates all fields |
| Roadmap | `src/lib/roadmap.ts` | `skill-gap-service` output + `roadmapTask`; generic learn→practice→project tasks; **no `SkillRelation`/`LearningResource` use** | ⚠️ needs KB wiring for sequencing + resources |
| Project recommendation | `src/lib/projects.ts` | `project.requiredSkills` (legacy string array), `project.difficulty` EASY/MEDIUM/HARD, single `careerRoleId` | ⚠️ needs `ProjectRole`/`RoleSkill` alignment |
| Prep center | `src/lib/placement-preparation.ts` | `careerAnalysis`, `skillGap`, `learningRoadmap`, `careerAction` | ✅ consumes shared results — no change needed if upstream is canonical |
| Profile→role link | `src/app/api/profile/route.ts` | `careerRole` by title | ⚠️ title-only match; `canonicalKey`/aliases would be more robust |
| Skill normalizer | `src/lib/skill-normalization.ts` | name strings | ⚠️ aliases column can improve matching |

## Key findings

1. **Career Analysis is already KB-shaped**: it prefers `roleSkills` over `skillRelations`,
   so once imported, 829 structured mappings flow through with zero code change.
   `matchPercentage`/`missingSkills` are name-based — fine.

2. **`src/lib/career-roles.ts` is dead code**: hardcoded 10-role `careerRoleDataset` +
   `ensureCareerRoles()` have **zero callers** (verified by grep — only self-import).
   It would still be a hazard if invoked later (writes unranked `requiredSkills`/
   `skillRelations`), so delete it or convert to a dev-only seed script. Schema comment
   on `Project.difficulty` already documents BEGINNER/INTERMEDIATE/ADVANCED/EXPERT as
   canonical with EASY/MEDIUM/HARD as legacy — matching the KB vocabulary.

3. **`/api/career/roles` under-reports requirements**: returns `skillRelations` names only —
   loses importance/proficiency/requiredScore. Should expose `roleSkills` (with `importance`,
   `requiredProficiency`, `requiredScore`) so the UI can show "essential vs nice-to-have".

4. **Project recommendation is the largest gap**: ranks on `project.requiredSkills`
   (flat string array, legacy) + `difficulty` ∈ {EASY,MEDIUM,HARD}, while the KB uses
   `ProjectRole` (many roles per project, `isPrimary`), `Project.requiredSkills`/`optionalSkills`
   + `difficulty` ∈ {BEGINNER,INTERMEDIATE,ADVANCED}. Needs a mapping layer or dataset
   alignment — **do not** silently rename enum values; decide a single difficulty vocabulary.

5. **Roadmap ignores KB sequencing**: tasks are generated from gap names with no use of
   `SkillRelation` (REQUIRES edges) or `LearningResource` links. Integrating these is the
   main Phase 7 roadmap change — order gaps by prerequisites, attach curated resources.

6. **Preparation Center needs no change**: it already consumes `careerAnalysis`/`skillGap`/
   `roadmap` outputs — correct by design, as long as upstream uses the shared service.

7. **Skill-name matching is fragile**: everything keys on normalized `Skill.name`. The new
   `aliases` + `canonicalKey` columns exist but no consumer uses them. A `resolveSkill`
   helper (exact → alias → canonicalKey) would harden matching across resume/GitHub/aptitude
   ingestion paths.

## Proposed Phase 7 change list (ordered, per agreed sequence)

1. **Career Analysis / roles route** — switch `/api/career/roles` to `roleSkills` incl.
   importance/proficiency/score; verify `analyze` weights ESSENTIAL > IMPORTANT (currently
   flat name match — `matchPercentage` may over-credit OPTIONAL skills).
2. **Retire `ensureCareerRoles`** — remove or convert to a no-op/dev-seed guarded script.
3. **Skill gap service** — no change (already consumes KB fields).
4. **Roadmap** — order `missingSkills` via `SkillRelation` REQUIRES topo-sort; attach
   `LearningResource` entries per skill; keep existing task templates.
5. **Project recommendation** — rank via `ProjectRole` (primary role match + `isPrimary`),
   map BEGINNER/INTERMEDIATE/ADVANCED ↔ EASY/MEDIUM/HARD or migrate field; use
   `Project.requiredSkills`/`optionalSkills` + `prerequisiteSkillIds` for suitability.
6. **Prep center** — verify only.
7. **Resolver** — add shared `resolveSkillKey`-style lookup used by analyze/projects/roadmap.

## Blockers / decisions needed before coding

- **Difficulty vocabulary**: KB uses BEGINNER/INTERMEDIATE/ADVANCED; `projects.ts` uses
  EASY/MEDIUM/HARD. Pick one (recommend migrating project rows to BEGINNER/INTERMEDIATE/ADVANCED
  and updating `difficultySuitability`).
- **`requiredSkills` on Project**: legacy `String[]` names vs new structured fields — decide
  which is canonical for ranking.
- **Import must run before integration is meaningful** — but per instructions, no DB import
  without approval. Phase 7 code can be written and unit-tested against fixtures/dry-run data.
- **`ensureCareerRoles` callers** — ✅ verified: no callers anywhere; dead code.
