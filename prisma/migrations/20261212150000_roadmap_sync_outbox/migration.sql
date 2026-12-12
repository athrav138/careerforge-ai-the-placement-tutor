-- Phase 22A.2: durable roadmap synchronization outbox.
-- Additive only; existing roadmap and evidence records are unaffected.
CREATE TABLE "RoadmapSyncEvent" (
    "id" TEXT NOT NULL,
    "studentProfileId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "sourceEventId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoadmapSyncEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RoadmapSyncEvent_status_nextAttemptAt_idx" ON "RoadmapSyncEvent"("status", "nextAttemptAt");
CREATE INDEX "RoadmapSyncEvent_studentProfileId_idx" ON "RoadmapSyncEvent"("studentProfileId");
