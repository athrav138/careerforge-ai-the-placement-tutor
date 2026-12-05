-- A profile skill is declared evidence, not a measured proficiency level.
-- Allow future declarations to remain ungraded without rewriting legacy rows.
-- Existing BEGINNER values are preserved because the database stores no
-- per-row provenance for whether a value was generated or explicitly edited.
-- Keep schema and data changes atomic if this migration is extended later.
BEGIN;

ALTER TABLE "StudentSkill" ALTER COLUMN "level" DROP NOT NULL;

COMMIT;
