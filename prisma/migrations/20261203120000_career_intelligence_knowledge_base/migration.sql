-- Career Intelligence Knowledge Base
-- Extends existing catalogue models; does not touch student data.

-- AlterTable: Skill
ALTER TABLE "Skill"
  ADD COLUMN "description" TEXT,
  ADD COLUMN "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "isTechnical" BOOLEAN,
  ADD COLUMN "parentSkillId" TEXT;

ALTER TABLE "Skill" ADD CONSTRAINT "Skill_parentSkillId_fkey"
  FOREIGN KEY ("parentSkillId") REFERENCES "Skill"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Skill_parentSkillId_idx" ON "Skill"("parentSkillId");

-- AlterTable: CareerRole
ALTER TABLE "CareerRole"
  ADD COLUMN "canonicalKey" TEXT,
  ADD COLUMN "family" TEXT,
  ADD COLUMN "alternativeTitles" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "shortDescription" TEXT,
  ADD COLUMN "responsibilities" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "entryLevelSuitability" TEXT,
  ADD COLUMN "experienceLevel" TEXT,
  ADD COLUMN "source" TEXT,
  ADD COLUMN "sourceRef" TEXT,
  ADD COLUMN "verifiedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "CareerRole_canonicalKey_key" ON "CareerRole"("canonicalKey");

-- CreateTable: SkillRelation
CREATE TABLE "SkillRelation" (
    "id" TEXT NOT NULL,
    "fromSkillId" TEXT NOT NULL,
    "toSkillId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkillRelation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SkillRelation_fromSkillId_toSkillId_type_key" ON "SkillRelation"("fromSkillId", "toSkillId", "type");
CREATE INDEX "SkillRelation_fromSkillId_idx" ON "SkillRelation"("fromSkillId");
CREATE INDEX "SkillRelation_toSkillId_idx" ON "SkillRelation"("toSkillId");
CREATE INDEX "SkillRelation_type_idx" ON "SkillRelation"("type");

ALTER TABLE "SkillRelation" ADD CONSTRAINT "SkillRelation_fromSkillId_fkey"
  FOREIGN KEY ("fromSkillId") REFERENCES "Skill"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SkillRelation" ADD CONSTRAINT "SkillRelation_toSkillId_fkey"
  FOREIGN KEY ("toSkillId") REFERENCES "Skill"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable: RoleSkill
CREATE TABLE "RoleSkill" (
    "id" TEXT NOT NULL,
    "careerRoleId" TEXT NOT NULL,
    "skillId" TEXT NOT NULL,
    "importance" TEXT NOT NULL,
    "requiredProficiency" TEXT NOT NULL,
    "mandatory" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT,
    "source" TEXT,
    "confidence" DOUBLE PRECISION,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoleSkill_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RoleSkill_careerRoleId_skillId_key" ON "RoleSkill"("careerRoleId", "skillId");
CREATE INDEX "RoleSkill_careerRoleId_idx" ON "RoleSkill"("careerRoleId");
CREATE INDEX "RoleSkill_skillId_idx" ON "RoleSkill"("skillId");
CREATE INDEX "RoleSkill_importance_idx" ON "RoleSkill"("importance");

ALTER TABLE "RoleSkill" ADD CONSTRAINT "RoleSkill_careerRoleId_fkey"
  FOREIGN KEY ("careerRoleId") REFERENCES "CareerRole"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RoleSkill" ADD CONSTRAINT "RoleSkill_skillId_fkey"
  FOREIGN KEY ("skillId") REFERENCES "Skill"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable: Project
ALTER TABLE "Project"
  ADD COLUMN "canonicalKey" TEXT,
  ADD COLUMN "shortDescription" TEXT,
  ADD COLUMN "learningOutcomes" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "prerequisiteSkillIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "category" TEXT,
  ADD COLUMN "portfolioValue" TEXT,
  ADD COLUMN "repoUrl" TEXT,
  ADD COLUMN "docsUrl" TEXT,
  ADD COLUMN "datasetUrl" TEXT,
  ADD COLUMN "source" TEXT,
  ADD COLUMN "verificationStatus" TEXT;

CREATE UNIQUE INDEX "Project_canonicalKey_key" ON "Project"("canonicalKey");
CREATE INDEX "Project_category_idx" ON "Project"("category");

-- CreateTable: ProjectRole
CREATE TABLE "ProjectRole" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "careerRoleId" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectRole_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProjectRole_projectId_careerRoleId_key" ON "ProjectRole"("projectId", "careerRoleId");
CREATE INDEX "ProjectRole_projectId_idx" ON "ProjectRole"("projectId");
CREATE INDEX "ProjectRole_careerRoleId_idx" ON "ProjectRole"("careerRoleId");

ALTER TABLE "ProjectRole" ADD CONSTRAINT "ProjectRole_projectId_fkey"
  FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProjectRole" ADD CONSTRAINT "ProjectRole_careerRoleId_fkey"
  FOREIGN KEY ("careerRoleId") REFERENCES "CareerRole"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable: LearningResource
CREATE TABLE "LearningResource" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "provider" TEXT,
    "url" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "difficulty" TEXT,
    "durationMinutes" INTEGER,
    "language" TEXT,
    "isFree" BOOLEAN,
    "outcomes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "source" TEXT,
    "verificationStatus" TEXT,
    "lastVerifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LearningResource_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LearningResource_type_idx" ON "LearningResource"("type");
CREATE INDEX "LearningResource_difficulty_idx" ON "LearningResource"("difficulty");

-- CreateTable: DataSource
CREATE TABLE "DataSource" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT,
    "license" TEXT,
    "attribution" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DataSource_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DataSource_name_key" ON "DataSource"("name");

-- CreateTable: DatasetImport
CREATE TABLE "DatasetImport" (
    "id" TEXT NOT NULL,
    "dataSourceId" TEXT,
    "entityType" TEXT NOT NULL,
    "batchKey" TEXT NOT NULL,
    "dryRun" BOOLEAN NOT NULL DEFAULT false,
    "recordCount" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL,
    "ranAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "details" JSONB,

    CONSTRAINT "DatasetImport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DatasetImport_entityType_idx" ON "DatasetImport"("entityType");
CREATE INDEX "DatasetImport_batchKey_idx" ON "DatasetImport"("batchKey");

ALTER TABLE "DatasetImport" ADD CONSTRAINT "DatasetImport_dataSourceId_fkey"
  FOREIGN KEY ("dataSourceId") REFERENCES "DataSource"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Implicit many-to-many: LearningResource <-> Skill
CREATE TABLE "_LearningResourceSkills" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_LearningResourceSkills_AB_pkey" PRIMARY KEY ("A", "B")
);

CREATE INDEX "_LearningResourceSkills_B_index" ON "_LearningResourceSkills"("B");

ALTER TABLE "_LearningResourceSkills" ADD CONSTRAINT "_LearningResourceSkills_A_fkey"
  FOREIGN KEY ("A") REFERENCES "LearningResource"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_LearningResourceSkills" ADD CONSTRAINT "_LearningResourceSkills_B_fkey"
  FOREIGN KEY ("B") REFERENCES "Skill"("id") ON DELETE CASCADE ON UPDATE CASCADE;
