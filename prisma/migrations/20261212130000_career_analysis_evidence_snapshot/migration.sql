-- Phase 20: additive evidence-snapshot columns on CareerAnalysis.
-- All columns are nullable; existing rows are untouched and keep their
-- historical matchPercentage semantics (declared-skill coverage).
ALTER TABLE "CareerAnalysis"
  ADD COLUMN "evidenceMatchScore" INTEGER,
  ADD COLUMN "evidenceCoverage" INTEGER,
  ADD COLUMN "declaredSkillCoverage" INTEGER,
  ADD COLUMN "scoringVersion" TEXT,
  ADD COLUMN "evidenceSnapshot" JSONB;
