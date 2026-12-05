# Codex Prompt — Phase 5A: Database Identity & Backup Verification

Copy everything below the line into a new Codex session.

---

You are working in `D:\Mega Project\careerforge-ai-the-placement-tutor` (Next.js 16 App Router, Prisma 5.22, Neon Postgres).

## Mission

Produce a **database identity and backup verification report** for the Neon development target. This phase is READ-ONLY. No migrations, imports, seeds, or writes of any kind.

## Context already established (do not re-derive)

- `prisma validate` passes; `prisma migrate status` against `.env` `DATABASE_URL` (`ep-fancy-bread-axzex13s-pooler.c-4.us-east-2.aws.neon.tech`, db `neondb`) succeeds — credentials are valid.
- Pending migrations on that endpoint (6): `20261018000000_neon_managed_auth`, `20261203120000_career_intelligence_knowledge_base`, `20261203140000`/`143000`/`144500`/`150000` Module 3 migrations.
- `.env.integration.local` points at a DIFFERENT endpoint (`ep-plain-poetry-b4cy32gr`) — a separate integration-test DB.
- KB tables (`RoleSkill`, `SkillRelation`, `LearningResource`, `ProjectRole`, `DatasetImport`, `DataSource`) confirmed ABSENT (P2021) on the `.env` endpoint.
- **Critical finding**: migration `20260926150140_phase4_assessment_engine` drops 7 legacy `ResumeAnalysis` columns (`contentScore`, `feedback`, `keywordScore`, `overallScore`, `readabilityScore`, `skillsScore`, `structureScore`) and adds required `sectionScore`/`updatedAt` **without defaults** — it would fail on a non-empty `ResumeAnalysis` table. `migrate status` shows this migration as already applied on `ep-fancy-bread`, meaning the 7 fields are already dropped there (any historical values already lost on that endpoint).
- The app now has schema-compat fallbacks: all KB-dependent reads degrade gracefully on the legacy schema (verified: `tsc`/`eslint`/`next build` clean; fallbacks trigger only on P2021/P2022/42P01/42703).

## Phase 5A tasks

### Step 1 — Target identity (requires Neon Console, performed by the user)

Ask the user to confirm from the Neon Console:
- Project name, development branch name, endpoint ID, database name.
- Whether the endpoint is pooled or direct.
- Whether `ep-fancy-bread-axzex13s` is that dev branch or something else (e.g., production/main).
- Whether `ep-plain-poetry-b4cy32gr` is a disposable integration-test branch.

Do NOT proceed past Step 1 until the user confirms which endpoint is the isolated dev target. If the confirmed dev endpoint differs from `.env`, ask how credentials should be supplied (env var name only — never paste secrets into chat).

### Step 2 — Backup / restore point

Ask the user to confirm:
- Neon branch restore point or snapshot exists for the dev branch.
- Backup timestamp.
- Documented restore procedure.
- NOTE: because `20260926150140` is already applied on `ep-fancy-bread`, a backup must predate that migration if the 7 legacy `ResumeAnalysis` fields still hold needed data anywhere. Determine whether any environment still has those columns (see Step 3 inspection of `ep-plain-poetry` if it is a candidate).

### Step 3 — Read-only baseline inspection (ONLY after Steps 1–2 confirmed)

Using `DATABASE_URL`/`DIRECT_URL` env vars (never echo credentials), run read-only queries:

```sql
-- migration history
SELECT migration_name, finished_at, rolled_back_at FROM "_prisma_migrations" ORDER BY started_at;

-- ResumeAnalysis: columns present + row count
SELECT column_name FROM information_schema.columns WHERE table_name='ResumeAnalysis' ORDER BY ordinal_position;
SELECT count(*) FROM "ResumeAnalysis";

-- legacy 7 fields: per-field existence, SQL type, and nullability — record EACH
SELECT column_name, data_type, is_nullable FROM information_schema.columns
WHERE table_name='ResumeAnalysis' AND column_name IN
('contentScore','feedback','keywordScore','overallScore','readabilityScore','skillsScore','structureScore')
ORDER BY column_name;
-- For each field report: EXISTS / MISSING, type, nullable. Also record whether
-- any backup/restore point predates migration 20260926150140.

-- KB tables/columns presence
SELECT table_name FROM information_schema.tables
WHERE table_name IN ('RoleSkill','SkillRelation','LearningResource','ProjectRole','DataSource','DatasetImport');
SELECT column_name FROM information_schema.columns WHERE table_name='CareerRole' AND column_name IN ('canonicalKey','family','alternativeTitles');
SELECT column_name FROM information_schema.columns WHERE table_name='Skill' AND column_name IN ('aliases','parentSkillId','isTechnical');
SELECT column_name FROM information_schema.columns WHERE table_name='RoleSkill' ; -- table may not exist
SELECT column_name FROM information_schema.columns WHERE table_name='Project' AND column_name IN ('canonicalKey','learningOutcomes','prerequisiteSkillIds','verificationStatus');

-- student data counts
SELECT (SELECT count(*) FROM "StudentProfile") AS profiles,
       (SELECT count(*) FROM "StudentSkill") AS student_skills,
       (SELECT count(*) FROM "SkillPerformance") AS performances,
       (SELECT count(*) FROM "CareerAnalysis") AS analyses,
       (SELECT count(*) FROM "SkillGap") AS skill_gaps,
       (SELECT count(*) FROM "LearningRoadmap") AS roadmaps,
       (SELECT count(*) FROM "RoadmapTask") AS roadmap_tasks,
       (SELECT count(*) FROM "ProjectRecommendation") AS project_recs,
       (SELECT count(*) FROM "AssessmentAttempt") AS attempts;

-- schema drift spot-check: columns Prisma expects vs actual on key tables
SELECT table_name, column_name FROM information_schema.columns
WHERE table_name IN ('Skill','CareerRole','Project','RoleSkill','StudentSkill','SkillGap')
ORDER BY table_name, ordinal_position;
```

Run the same inspection against `ep-plain-poetry-b4cy32gr` (`.env.integration.local`) ONLY if the user designates it as a candidate AND its ownership/branch identity/backup status have been verified first. Treat it as UNCLASSIFIED until then — it may hold the 7 legacy columns, partial migrations, or production-derived student data. It must NOT be used as a migration-test target; migration experiments require a separately created disposable PostgreSQL environment after independent authorization.

### Step 4 — Report

Deliver a Phase 5A report containing:
1. Confirmed dev branch name + endpoint ID + pooled/direct + db name.
2. Backup/restore point status.
3. Migration history table (applied vs pending) per endpoint inspected.
4. ResumeAnalysis column inventory + row count; the 7 legacy fields reported individually (exists/missing, SQL type, nullable) per endpoint, plus whether any backup predates `20260926150140`.
5. KB schema presence matrix.
6. Student-data counts per endpoint.
7. Drift findings.
8. Explicit migration scenario: which of {fresh, pending-empty, populated-pending, drifted} applies.
9. Decision: PASS / PASS WITH CONDITIONS / FAIL for proceeding to Phase 5C disposable-DB migration testing.

## Constraints

- READ-ONLY. No `migrate deploy`, `migrate dev`, `db push`, imports, seeds, or writes.
- **Never use an existing Neon endpoint as a disposable migration-test database. Never restore, reset, branch, modify, migrate, seed, or import into either existing endpoint during Phase 5A. Migration experiments must use a separately created disposable PostgreSQL environment after independent authorization.**
- `ep-plain-poetry-b4cy32gr` is unclassified until its branch identity and backup status are verified — do not assume it is safe because it is an "integration" endpoint.
- Migration-history presence ≠ physical schema match: verify actual `information_schema` state, not just `_prisma_migrations` rows.
- No credentials or connection strings in output — hosts and branch names only.
- If the dev target cannot be positively identified, STOP and report — do not guess.
