-- Job matching & opportunities: provider-synced listings plus per-student application tracking.
-- Additive only; no existing tables or records are modified. Named OpportunityApplication
-- because the legacy JobApplication table was archived by the module cleanup migration.

CREATE TABLE "JobListing" (
  "id" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "externalId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "company" TEXT NOT NULL,
  "location" TEXT,
  "workMode" TEXT,
  "employmentType" TEXT,
  "experienceLevel" TEXT,
  "description" TEXT,
  "requiredSkills" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "preferredSkills" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "educationLevel" TEXT,
  "salaryText" TEXT,
  "applicationUrl" TEXT NOT NULL,
  "publishedAt" TIMESTAMP(3),
  "expiresAt" TIMESTAMP(3),
  "lastVerifiedAt" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "JobListing_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "JobListing_source_externalId_key"
  ON "JobListing"("source", "externalId");
CREATE INDEX "JobListing_status_publishedAt_idx"
  ON "JobListing"("status", "publishedAt");
CREATE INDEX "JobListing_company_idx"
  ON "JobListing"("company");
CREATE INDEX "JobListing_employmentType_idx"
  ON "JobListing"("employmentType");

CREATE TABLE "OpportunityApplication" (
  "id" TEXT NOT NULL,
  "studentProfileId" TEXT NOT NULL,
  "jobListingId" TEXT NOT NULL,
  "stage" TEXT NOT NULL DEFAULT 'SAVED',
  "appliedAt" TIMESTAMP(3),
  "deadline" TIMESTAMP(3),
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OpportunityApplication_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OpportunityApplication_studentProfileId_jobListingId_key"
  ON "OpportunityApplication"("studentProfileId", "jobListingId");
CREATE INDEX "OpportunityApplication_studentProfileId_stage_idx"
  ON "OpportunityApplication"("studentProfileId", "stage");
CREATE INDEX "OpportunityApplication_jobListingId_idx"
  ON "OpportunityApplication"("jobListingId");

ALTER TABLE "OpportunityApplication"
  ADD CONSTRAINT "OpportunityApplication_studentProfileId_fkey"
    FOREIGN KEY ("studentProfileId") REFERENCES "StudentProfile"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "OpportunityApplication_jobListingId_fkey"
    FOREIGN KEY ("jobListingId") REFERENCES "JobListing"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
