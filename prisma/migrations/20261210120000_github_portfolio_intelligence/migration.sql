-- GitHub Portfolio Intelligence: profile snapshot, sync state, richer repo
-- metadata, and student-curated featured projects. All additive; no existing
-- rows or columns are modified or dropped.

BEGIN;

ALTER TABLE "GitHubConnection"
  ADD COLUMN "profileSnapshot" JSONB,
  ADD COLUMN "syncStatus" TEXT NOT NULL DEFAULT 'IDLE',
  ADD COLUMN "syncError" TEXT,
  ADD COLUMN "syncStartedAt" TIMESTAMP(3),
  ADD COLUMN "totalRepositories" INTEGER;

ALTER TABLE "GitHubRepository"
  ADD COLUMN "licenseName" TEXT,
  ADD COLUMN "isFork" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "isArchived" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "watchers" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "openIssues" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "defaultBranch" TEXT,
  ADD COLUMN "ownerLogin" TEXT,
  ADD COLUMN "homepageUrl" TEXT,
  ADD COLUMN "readmeUrl" TEXT,
  ADD COLUMN "diskUsage" INTEGER,
  ADD COLUMN "enrichedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "GitHubRepository_connectionId_repositoryId_key"
  ON "GitHubRepository"("connectionId", "repositoryId");

CREATE TABLE "GitHubFeaturedRepository" (
  "id" TEXT NOT NULL,
  "connectionId" TEXT NOT NULL,
  "repositoryRowId" TEXT NOT NULL,
  "isPrimary" BOOLEAN NOT NULL DEFAULT false,
  "category" TEXT,
  "note" TEXT,
  "position" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GitHubFeaturedRepository_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GitHubFeaturedRepository_connectionId_repositoryRowId_key"
  ON "GitHubFeaturedRepository"("connectionId", "repositoryRowId");
CREATE INDEX "GitHubFeaturedRepository_connectionId_idx"
  ON "GitHubFeaturedRepository"("connectionId");
CREATE INDEX "GitHubFeaturedRepository_repositoryRowId_idx"
  ON "GitHubFeaturedRepository"("repositoryRowId");

ALTER TABLE "GitHubFeaturedRepository"
  ADD CONSTRAINT "GitHubFeaturedRepository_connectionId_fkey"
    FOREIGN KEY ("connectionId") REFERENCES "GitHubConnection"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "GitHubFeaturedRepository_repositoryRowId_fkey"
    FOREIGN KEY ("repositoryRowId") REFERENCES "GitHubRepository"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
