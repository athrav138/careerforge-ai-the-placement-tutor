# Module 3: Skill Gap Analysis

**Status:** Implemented; local verification passed  
**Database migration status:** Prepared, not applied  
**Verification scope:** Local unit and fixture tests. Live Neon and authenticated browser testing remain excluded.

## Evidence ownership

- StudentSkill is declared profile evidence. Profile saves no longer assign BEGINNER; the migration allows level to remain null while preserving all existing values because database rows lack per-row provenance.
- Completed AssessmentAttempt records and their unique AssessmentAnswer rows are the source of assessment history and measured performance.
- SkillPerformance is a rebuildable per-student and per-skill summary, not the evidence history. Its accuracy is calculated over attempted questions; its total question count includes the skill questions assigned in completed attempts.
- assessmentCount means the number of distinct completed attempts with at least one answered question for that skill. Reanalysis recomputes the count and summary from stored evidence.
- CareerAnalysis is a role-specific snapshot. Skill analysis selects the newest snapshot for the currently selected role and never mixes in another role's requirements.
- New SkillGap rows are associated with their CareerAnalysis. The migration keeps legacy rows without a matching analysis with a null association; no attempts, answers, analyses, or gap rows are deleted.
- RoleSkill holds role-specific proficiency, importance, and source. Legacy binary mappings receive the explicit source LEGACY_ROLE_MAPPING_UNVERIFIED, importance=IMPORTANT, requiredProficiency=BASIC, requiredScore=40, mandatory=false, and confidence=0. These are compatibility assumptions, not verified industry standards.

## Calculation rules

- Proficiency bands: 0–39 Beginner, 40–59 Basic, 60–79 Intermediate, 80–100 Advanced.
- Missing evidence is unassessed, not zero. A measured score of 0 is a valid Beginner result.
- A role requirement may carry an exact 0–100 requiredScore. If absent, the service uses the minimum of its documented proficiency band: Beginner 0, Basic 40, Intermediate 60, Advanced 80.
- Gap points are max(0, required score - measured score).
- Severity is None at 0 points, Low at 1–15, Medium at 16–30, High above 30, and Unverified when no score exists.
- Unassessed required skills receive ASSESSMENT_NEEDED; they are not displayed as confirmed gaps.
- Priority uses severity, role importance, and the mandatory flag. The rules live in src/lib/skill-gap-analysis.ts.
- Assessment percentages describe accuracy on attempted questions. They do not prove practical or workplace competence.

## Integration

- GET /api/skills/analysis returns student-scoped declared skills, assessed proficiency, role requirements, gap severity, priorities, and per-attempt assessment history.
- Career analysis reads explicit RoleSkill records, falling back to legacy role-to-skill relations during transition. It persists analysis-owned gap snapshots in the same transaction.
- The aptitude analysis endpoint rebuilds SkillPerformance from all distinct completed attempts, serializes rebuilds with a student-profile lock, and refreshes the current role's gap snapshot. Attempt finalization uses that same profile lock.
- The Skills page presents the shared result with loading, error, empty, and populated states; responsive skill cards; evidence labels; priority actions; assessment history; and score trends.
- Preparation Center uses the same proficiency and gap result for coverage, weak/strong skills, and assessment priorities.
- Learning Roadmap uses the shared priorities for confirmed gaps and creates an assessment task for unverified required skills. Other sources such as resume gaps and non-role aptitude practice remain separate evidence.
- The existing nine-dimension readiness weights and formula are unchanged.

## Migrations

1. 20261203120000_career_intelligence_knowledge_base (pre-existing workspace change): creates RoleSkill and related catalogue models.
2. 20261203140000_module3_skill_gap_integrity: backfills explicit role mappings, links old gaps to the latest matching analysis where possible, and changes gap uniqueness to (careerAnalysisId, skillId).
3. 20261203143000_module3_declared_skill_levels: makes StudentSkill.level nullable without rewriting existing student skill rows.
4. 20261203144500_module3_skill_gap_scores: stores measured score, required score, and gap points on analysis-owned gaps.
5. 20261203150000_module3_role_skill_thresholds: adds exact role requirement scores, backfills category lower bounds, and validates the 0–100 range.

All Module 3 migration steps are additive or preserve existing records. They have not been applied to Neon or another live database.

## Verification

- prisma validate: passed.
- Prisma Client generation: passed.
- tsc --noEmit: passed.
- ESLint on changed Module 3 files: passed.
- npm run build (Prisma generation and Next.js production build): passed.
- Module 3 local unit/fixture tests: 9/9 passed.
- Broader local tests excluding the existing disposable-PostgreSQL transaction test: 61/61 passed.
- The excluded transaction test requires a local PostgreSQL server at 127.0.0.1:9, which was unavailable.
- No live Neon or authenticated browser test was run.

## Phase status

- [x] Phase 1: schema audit, explicit role requirements, analysis-owned gap migration.
- [x] Phase 2: repeatable assessment aggregation and declared-skill protection.
- [x] Phase 3: shared proficiency, gap, and priority service.
- [x] Phase 4: API, Preparation Center, and Roadmap integration.
- [x] Phase 5: Skills Analysis interface.
- [x] Phase 6: local tests, static checks, and documentation.

## Outstanding release step

Before deploying the application code, apply the pending database migrations in order in an approved environment. This workspace did not apply migrations to a live database, so runtime behavior against Neon remains unverified.
