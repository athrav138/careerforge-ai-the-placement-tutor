-- GitHub App user authorization with public-resource-only default access.
-- Existing OAuth tokens remain identifiable as legacy and must reconnect;
-- this migration does not silently grant them a new permission model.

BEGIN;

ALTER TABLE "GitHubConnection"
  ADD COLUMN "refreshToken" TEXT,
  ADD COLUMN "tokenExpiresAt" TIMESTAMP(3),
  ADD COLUMN "refreshTokenExpiresAt" TIMESTAMP(3),
  ADD COLUMN "githubUserId" TEXT,
  ADD COLUMN "authMode" TEXT NOT NULL DEFAULT 'LEGACY_OAUTH';

CREATE UNIQUE INDEX "GitHubConnection_githubUserId_key"
  ON "GitHubConnection"("githubUserId");

CREATE TABLE "GitHubOAuthAttempt" (
  "stateHash" TEXT NOT NULL,
  "studentProfileId" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GitHubOAuthAttempt_pkey" PRIMARY KEY ("stateHash")
);

CREATE INDEX "GitHubOAuthAttempt_studentProfileId_expiresAt_idx"
  ON "GitHubOAuthAttempt"("studentProfileId", "expiresAt");

ALTER TABLE "GitHubOAuthAttempt"
  ADD CONSTRAINT "GitHubOAuthAttempt_studentProfileId_fkey"
  FOREIGN KEY ("studentProfileId") REFERENCES "StudentProfile"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "GitHubSkillEvidence"
  ADD COLUMN "evidenceTypes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "evidenceDetails" JSONB,
  ADD COLUMN "verificationStatus" TEXT NOT NULL DEFAULT 'UNVERIFIED';

ALTER TABLE "GitHubRepository"
  ADD COLUMN "readmeTechnologies" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "manifestTechnologies" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "isAccessible" BOOLEAN NOT NULL DEFAULT true;

COMMIT;
