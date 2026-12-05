-- Persist the exact inputs to each analysis-owned skill gap.
ALTER TABLE "SkillGap"
    ADD COLUMN "currentScore" DOUBLE PRECISION,
    ADD COLUMN "requiredScore" DOUBLE PRECISION,
    ADD COLUMN "gapPoints" DOUBLE PRECISION;
