-- Phase 5B read-only inspection queries.
-- STATUS: prepared for an authorized run only. Every statement is a SELECT.
--
-- SAFETY ENFORCEMENT
--   * The entire script runs inside `BEGIN TRANSACTION READ ONLY` so the
--     database itself rejects any accidental write.
--   * Additionally set `default_transaction_read_only = on` on the session
--     for defense in depth when the runner supports it.
--   * No credentials belong in this file; supply them via the environment.
--
-- IDENTITY CAVEAT
--   `current_database()`/`current_user`/`version()` describe the PostgreSQL
--   instance, NOT the Neon project or branch. Neon project/branch identity
--   must be proven out-of-band: the Console-verified endpoint hostname must
--   match the host used for this connection BEFORE these queries count as
--   evidence about that target.
--
-- GRACEFUL-DEGRADATION NOTE
--   information_schema/pg_indexes queries return empty sets for absent
--   tables rather than failing. The "_prisma_migrations" ledger query WILL
--   fail if that table does not exist — that failure is itself a finding
--   ("no Prisma migration ledger"); skip to section C in that case.
--   Same for any optional probe: an error is data, not a reason to abort
--   the remaining sections.

BEGIN TRANSACTION READ ONLY;

-- ============================================================
-- A. Server facts (instance-level; not Neon project proof)
-- ============================================================
SELECT current_database()  AS db,
       current_user       AS role,
       current_schema()   AS schema,
       version()          AS server_version,
       inet_server_addr() AS server_addr,
       inet_server_port() AS server_port;

-- ============================================================
-- B. Migration ledger — sanitized fields only.
--    Deliberately EXCLUDES the `logs` column: migration logs can contain
--    sensitive values or statement text. We capture only structural
--    indicators: presence/length of logs, not content.
-- ============================================================
SELECT migration_name,
       checksum,
       started_at,
       finished_at,
       rolled_back_at,
       applied_steps_count,
       (logs IS NOT NULL) AS has_logs
FROM "_prisma_migrations"
ORDER BY started_at;

-- Interpretation (offline, against prisma/migrations/):
--   * finished_at IS NULL            -> failed/incomplete migration
--   * rolled_back_at IS NOT NULL     -> explicitly rolled back
--   * migration_name not in local dir-> applied outside repo history
--   * checksum mismatch              -> compare offline; do NOT edit
--     _prisma_migrations or historical migration files.
--   Special attention: 20260926150140_phase4_assessment_engine.

-- ============================================================
-- C. Project-related schema inventory (absent tables -> empty result)
-- ============================================================
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN (
    'Project','ProjectRole','CareerRole','Skill','RoleSkill',
    'ProjectRecommendation','DatasetImport','DataSource',
    'LearningResource','SkillRelation','_CareerRoleRequiredSkills',
    'JobApplication','JobOpportunity','JobRecommendation','Notification'
  )
ORDER BY table_name;

SELECT table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('Project','ProjectRole','CareerRole','Skill',
                     'ProjectRecommendation','DatasetImport')
ORDER BY table_name, ordinal_position;

SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('Project','ProjectRole','CareerRole','Skill',
                    'ProjectRecommendation','DatasetImport')
ORDER BY tablename, indexname;

SELECT tc.table_name, tc.constraint_name, tc.constraint_type
FROM information_schema.table_constraints tc
WHERE tc.table_schema = 'public'
  AND tc.table_name IN ('Project','ProjectRole','CareerRole','Skill',
                        'ProjectRecommendation','DatasetImport')
ORDER BY tc.table_name, tc.constraint_name;

-- ============================================================
-- D. Aggregate catalog counts (no row content, no student data)
-- ============================================================
SELECT COUNT(*) AS project_rows FROM "Project";

SELECT COUNT(*) AS project_recommendation_rows FROM "ProjectRecommendation";
SELECT status, COUNT(*) AS n FROM "ProjectRecommendation" GROUP BY status;

-- Conditional probes — run ONLY if section C shows the column/table exists:
--   canonical-key coverage / duplicates on Project
--   SELECT COUNT(*) FROM "Project" WHERE "canonicalKey" IS NOT NULL;
--   SELECT "canonicalKey", COUNT(*) FROM "Project"
--    WHERE "canonicalKey" IS NOT NULL GROUP BY "canonicalKey" HAVING COUNT(*) > 1;
--   DatasetImport batch history (provenance only, no student data)
--   SELECT entityType, batchKey, status, recordCount, ranAt
--     FROM "DatasetImport" ORDER BY ranAt DESC LIMIT 50;

COMMIT;

-- ============================================================
-- E. Recovery evidence is Console-side (PITR/snapshots) —
--    no SQL can prove it. Record Console findings separately.
-- ============================================================
