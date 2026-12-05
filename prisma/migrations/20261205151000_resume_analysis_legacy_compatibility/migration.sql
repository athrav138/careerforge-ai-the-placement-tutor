BEGIN;

-- Keep legacy analyses explicitly unscored for the current section rubric.
-- Never derive sectionScore from a legacy component score.
ALTER TABLE "ResumeAnalysis"
  ALTER COLUMN "sectionScore" DROP NOT NULL,
  ALTER COLUMN "matchedSkills" SET DEFAULT ARRAY[]::TEXT[],
  ALTER COLUMN "missingSkills" SET DEFAULT ARRAY[]::TEXT[],
  ALTER COLUMN "detectedSkills" SET DEFAULT ARRAY[]::TEXT[],
  ALTER COLUMN "keywords" SET DEFAULT ARRAY[]::TEXT[],
  ALTER COLUMN "recommendations" SET DEFAULT ARRAY[]::TEXT[];

UPDATE "ResumeAnalysis"
SET "matchedSkills" = COALESCE("matchedSkills", ARRAY[]::TEXT[]),
    "missingSkills" = COALESCE("missingSkills", ARRAY[]::TEXT[]),
    "detectedSkills" = COALESCE("detectedSkills", ARRAY[]::TEXT[]),
    "keywords" = COALESCE("keywords", ARRAY[]::TEXT[]),
    "recommendations" = COALESCE("recommendations", ARRAY[]::TEXT[])
WHERE "matchedSkills" IS NULL
   OR "missingSkills" IS NULL
   OR "detectedSkills" IS NULL
   OR "keywords" IS NULL
   OR "recommendations" IS NULL;

ALTER TABLE "ResumeAnalysis"
  ALTER COLUMN "matchedSkills" SET NOT NULL,
  ALTER COLUMN "missingSkills" SET NOT NULL,
  ALTER COLUMN "detectedSkills" SET NOT NULL,
  ALTER COLUMN "keywords" SET NOT NULL,
  ALTER COLUMN "recommendations" SET NOT NULL;

COMMIT;
