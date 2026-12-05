# Codex Prompt — Development-Only Neon Migration & Career Intelligence Import

Copy everything below the line into a new Codex session.

---

You are working in `D:\Mega Project\careerforge-ai-the-placement-tutor` (Next.js 16 App Router, Prisma 5.22, Neon Postgres, Neon Managed Auth).

## Mission

Apply the Career Intelligence Knowledge Base migrations and import the curated datasets into an **isolated Neon development branch only**. This is a development-database validation task. **Production is explicitly out of scope — do not touch it.**

## Hard constraints

- Development Neon branch/endpoint ONLY. If credentials point at production, STOP and ask.
- No production migration, no production import, no deploy.
- No changes to the canonical readiness formula, Module 3 skill-gap service, or student data.
- No schema changes. If a migration fails or conflicts, STOP and report — do not improvise SQL.
- Do not delete or overwrite existing student records, roadmaps, assessments, or analyses.
- Do not commit or push unless explicitly asked.

## Phase A — Preflight (read-only)

1. `npx prisma validate` — confirm schema is valid.
2. `npx prisma migrate status` — report which migrations are pending.
3. List migration files in `prisma/migrations/` and confirm ordering:
   - `20261203120000_career_intelligence_knowledge_base` must apply **before** Module 3 migrations (`...140000`, `...150000`).
   - Verify Module 3's `RoleSkill.requiredScore` + CHECK constraint migration applies cleanly after ours.
4. Review `prisma/migrations/20261203120000_career_intelligence_knowledge_base/migration.sql`:
   - Confirm it only ADDs columns/tables/indexes (no destructive ops on existing tables).
   - Confirm no `DROP`, `TRUNCATE`, or data-rewriting statements on student tables.
5. Run `node scripts/import-career-intelligence.mjs --dry-run` — must exit 0.
6. Report the resolved `DATABASE_URL` **host only** (never print credentials) and confirm it is the dev branch.

## Phase B — Backup / recovery

1. Confirm a Neon branch point or snapshot exists for the dev branch (Neumann: create a branch or note the restore point).
2. Record row counts of key student tables BEFORE migration:
   `StudentProfile`, `StudentSkill`, `SkillPerformance`, `CareerAnalysis`, `SkillGap`, `LearningRoadmap`, `RoadmapTask`, `ProjectRecommendation`, `AssessmentAttempt`.
3. If any of these tables are non-empty on the dev branch, note it — migration must be additive and preserve them.

## Phase C — Apply migrations

1. `npx prisma migrate deploy` (NOT `migrate dev` — no drift prompts in CI-style flow).
2. After each migration batch, run `npx prisma migrate status` and capture output.
3. If `migrate deploy` fails: capture the exact error, run `npx prisma migrate status`, and STOP. Do not run `migrate resolve` or hand-edit `_prisma_migrations` without reporting first.

## Phase D — Import knowledge base

1. `npm run db:career-intel` against the dev `DATABASE_URL`.
2. Verify counts in DB match dataset summary:
   - Skills 496, CareerRoles 69, RoleSkill 829, SkillRelation 70, Project 121, ProjectRole 341, LearningResource 37, DataSource ≥14, DatasetImport rows written.
3. Verify provenance: `DatasetImport` rows exist with `dryRun=false`, correct `entityType`/`batchKey`/`recordCount`.
4. Spot-check: pick `data-scientist` role — confirm `RoleSkill` rows have `importance` in {ESSENTIAL,IMPORTANT,OPTIONAL}, `requiredProficiency` in {BEGINNER,BASIC,INTERMEDIATE,ADVANCED}, `requiredScore` in {0,40,60,80}.
5. Re-run `npm run db:career-intel` once to prove idempotency — counts must NOT change.

## Phase E — Post-import smoke test (authenticated)

Using a test student account on the dev environment:

1. **Career Analysis**: select Data Scientist → `POST /api/career/analyze` → confirm `matchPercentage`, `matchedSkills`, `missingSkills` returned and `CareerAnalysis` row created.
2. **Skill Gap**: confirm `SkillGap` snapshot rows written for the analysis (shared service output).
3. **Roadmap**: `POST /api/roadmap` → confirm tasks generated; prerequisite skills appear before dependents where applicable; `READING` tasks exist for skills with learning resources.
4. **Project Recommendation**: `GET /api/projects/recommendations` (or refresh endpoint) → confirm projects linked to the target role rank highest; difficulty values canonical.
5. **Preparation Center**: `GET /api/placement-preparation` → confirm it consumes the same analysis/gap/roadmap data with no errors.
6. Repeat steps 1–5 for one software-development role (e.g. `software-engineer`) and one security/cloud role (e.g. `cybersecurity-analyst` or `cloud-engineer`).

## Phase F — Data preservation check

Re-run the Phase B row counts. Confirm:
- Student tables unchanged (same row counts; roadmap `COMPLETED` tasks still `COMPLETED`).
- New KB tables populated; existing tables only gained additive columns.

## Deliverables — report back

1. Migration order applied + status output.
2. Import counts vs expected (table).
3. Idempotency re-run result.
4. Smoke-test results per role (pass/fail + any errors).
5. Before/after row counts for student tables.
6. Any warnings, surprises, or blockers — verbatim errors.
7. Explicit statement: "dev import complete" or "blocked at <phase> because <reason>".

## If anything is ambiguous

- Do NOT guess credentials, branches, or endpoints — ask.
- Do NOT apply to production "just to test".
- Do NOT modify migration SQL to force it through — report the conflict.
