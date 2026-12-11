-- Career portfolio core: approved profile summary and student-managed project evidence.
-- Additive only; existing profile and project recommendation data remains intact.

ALTER TABLE "StudentProfile"
  ADD COLUMN "professionalHeadline" TEXT,
  ADD COLUMN "professionalSummary" TEXT;

CREATE TABLE "PortfolioProject" (
  "id" TEXT NOT NULL,
  "studentProfileId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "problemStatement" TEXT,
  "proposedSolution" TEXT,
  "technologies" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "skillsDemonstrated" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "category" TEXT,
  "contribution" TEXT,
  "status" TEXT NOT NULL DEFAULT 'IN_PROGRESS',
  "repositoryUrl" TEXT,
  "demoUrl" TEXT,
  "startDate" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "outcomes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "learningOutcomes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "featured" BOOLEAN NOT NULL DEFAULT false,
  "isPublic" BOOLEAN NOT NULL DEFAULT true,
  "position" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PortfolioProject_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PortfolioProject_studentProfileId_isPublic_position_idx"
  ON "PortfolioProject"("studentProfileId", "isPublic", "position");

ALTER TABLE "PortfolioProject"
  ADD CONSTRAINT "PortfolioProject_studentProfileId_fkey"
    FOREIGN KEY ("studentProfileId") REFERENCES "StudentProfile"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "PortfolioSkill" (
  "id" TEXT NOT NULL,
  "studentProfileId" TEXT NOT NULL,
  "skillId" TEXT NOT NULL,
  "position" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PortfolioSkill_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PortfolioSkill_studentProfileId_skillId_key"
  ON "PortfolioSkill"("studentProfileId", "skillId");
CREATE INDEX "PortfolioSkill_studentProfileId_position_idx"
  ON "PortfolioSkill"("studentProfileId", "position");

ALTER TABLE "PortfolioSkill"
  ADD CONSTRAINT "PortfolioSkill_studentProfileId_fkey"
    FOREIGN KEY ("studentProfileId") REFERENCES "StudentProfile"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "PortfolioSkill_skillId_fkey"
    FOREIGN KEY ("skillId") REFERENCES "Skill"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
