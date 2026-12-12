-- Phase 21: adaptive learning — task verification state and completion criteria.
-- Additive nullable columns only; existing rows are unaffected.
ALTER TABLE "RoadmapTask" ADD COLUMN "verificationState" TEXT;
ALTER TABLE "RoadmapTask" ADD COLUMN "verifiedAt" TIMESTAMP(3);
ALTER TABLE "RoadmapTask" ADD COLUMN "completionCriteria" TEXT;
