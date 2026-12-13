-- Additive LinkedIn import provenance and profile detail fields.
-- Existing rows are retained with explicit unknown/legacy provenance defaults.
-- Source-reference backfills preserve known profile URLs without claiming data origin.
ALTER TABLE "LinkedInProfile"
  ADD COLUMN "currentDesignation" TEXT,
  ADD COLUMN "industry" TEXT,
  ADD COLUMN "profileImageUrl" TEXT,
  ADD COLUMN "importSource" TEXT NOT NULL DEFAULT 'LEGACY_UNKNOWN',
  ADD COLUMN "sourceReference" TEXT,
  ADD COLUMN "userReviewedAt" TIMESTAMP(3),
  ADD COLUMN "evidenceConfidence" DOUBLE PRECISION,
  ADD COLUMN "lastImportedAt" TIMESTAMP(3),
  ADD COLUMN "importStatus" TEXT NOT NULL DEFAULT 'UNKNOWN',
  ADD COLUMN "apiConnectionStatus" TEXT NOT NULL DEFAULT 'UNKNOWN';

ALTER TABLE "LinkedInSkill"
  ADD COLUMN "sourceType" TEXT NOT NULL DEFAULT 'LEGACY_UNKNOWN',
  ADD COLUMN "sourceReference" TEXT,
  ADD COLUMN "userReviewedAt" TIMESTAMP(3),
  ADD COLUMN "verified" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN "evidenceType" TEXT NOT NULL DEFAULT 'UNKNOWN',
  ADD COLUMN "evidenceConfidence" DOUBLE PRECISION,
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "LinkedInExperience"
  ADD COLUMN "employmentType" TEXT,
  ADD COLUMN "responsibilities" TEXT,
  ADD COLUMN "skillsUsed" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "sourceType" TEXT NOT NULL DEFAULT 'LEGACY_UNKNOWN',
  ADD COLUMN "sourceReference" TEXT,
  ADD COLUMN "userReviewedAt" TIMESTAMP(3),
  ADD COLUMN "verified" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN "evidenceType" TEXT NOT NULL DEFAULT 'UNKNOWN',
  ADD COLUMN "evidenceConfidence" DOUBLE PRECISION,
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "LinkedInEducation"
  ADD COLUMN "grade" TEXT,
  ADD COLUMN "activities" TEXT,
  ADD COLUMN "description" TEXT,
  ADD COLUMN "sourceType" TEXT NOT NULL DEFAULT 'LEGACY_UNKNOWN',
  ADD COLUMN "sourceReference" TEXT,
  ADD COLUMN "userReviewedAt" TIMESTAMP(3),
  ADD COLUMN "verified" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN "evidenceType" TEXT NOT NULL DEFAULT 'UNKNOWN',
  ADD COLUMN "evidenceConfidence" DOUBLE PRECISION,
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "LinkedInProfile"
SET "sourceReference" = "profileUrl"
WHERE "sourceReference" IS NULL AND "profileUrl" IS NOT NULL;

UPDATE "LinkedInSkill" AS item
SET "sourceReference" = profile."profileUrl"
FROM "LinkedInProfile" AS profile
WHERE item."profileId" = profile."id" AND item."sourceReference" IS NULL;

UPDATE "LinkedInExperience" AS item
SET "sourceReference" = profile."profileUrl"
FROM "LinkedInProfile" AS profile
WHERE item."profileId" = profile."id" AND item."sourceReference" IS NULL;

UPDATE "LinkedInEducation" AS item
SET "sourceReference" = profile."profileUrl"
FROM "LinkedInProfile" AS profile
WHERE item."profileId" = profile."id" AND item."sourceReference" IS NULL;
