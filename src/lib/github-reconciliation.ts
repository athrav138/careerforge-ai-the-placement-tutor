import "server-only";

import { prisma } from "@/lib/prisma";
import { roadmapSyncOutboxAvailable } from "@/lib/roadmap-outbox";

/**
 * Configuration for GitHub evidence reconciliation.
 */
export interface ReconciliationConfig {
  /**
   * Time window to look back for stale evidence (default: 15 minutes).
   * Evidence updated within this window is considered for reconciliation.
   */
  staleWindowMs?: number;

  /**
   * Grace period after a successful sync event (default: 5 minutes).
   * If a GITHUB_EVIDENCE_SYNCED event occurred within this period,
   * the evidence is considered up-to-date.
   */
  syncGracePeriodMs?: number;

  /**
   * Maximum number of profiles to reconcile per run (default: 100).
   */
  limit?: number;
}

const DEFAULT_CONFIG: Required<ReconciliationConfig> = {
  staleWindowMs: 15 * 60 * 1000, // 15 minutes
  syncGracePeriodMs: 5 * 60 * 1000, // 5 minutes
  limit: 100,
};

/**
 * Reconciliation result summary.
 */
export interface ReconciliationResult {
  profilesScanned: number;
  missingEventsEnqueued: number;
  skippedUpToDate: number;
  skippedNoEvidence: number;
  errors: number;
}

/**
 * Scan for GitHub evidence that may have missed roadmap sync events and
 * enqueue missing events idempotently.
 *
 * This addresses the durability gap where GitHub evidence is committed
 * in syncGitHubConnection but the outbox event is enqueued afterward.
 * A process crash between those operations can leave evidence without a
 * corresponding roadmap sync event.
 *
 * The reconciliation is idempotent: it uses a deterministic sourceEventId
 * based on connectionId and lastAnalyzedAt timestamp, so repeated runs
 * will not create duplicate events.
 */
export async function reconcileGitHubEvidence(config: ReconciliationConfig = {}): Promise<ReconciliationResult> {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  const now = new Date();
  const staleThreshold = new Date(now.getTime() - cfg.staleWindowMs);
  const syncGraceThreshold = new Date(now.getTime() - cfg.syncGracePeriodMs);

  // Check if outbox table exists (migration applied)
  const outboxAvailable = await roadmapSyncOutboxAvailable();
  if (!outboxAvailable) {
    return { profilesScanned: 0, missingEventsEnqueued: 0, skippedUpToDate: 0, skippedNoEvidence: 0, errors: 0 };
  }

  let profilesScanned = 0;
  let missingEventsEnqueued = 0;
  let skippedUpToDate = 0;
  let skippedNoEvidence = 0;
  let errors = 0;

  // Find active GitHub connections with recent evidence
  const connections = await prisma.gitHubConnection.findMany({
    where: {
      isActive: true,
      lastSyncedAt: { gte: staleThreshold },
    },
    select: {
      id: true,
      studentProfileId: true,
      lastSyncedAt: true,
    },
    take: cfg.limit,
  });

  for (const conn of connections) {
    profilesScanned++;

    try {
      // Check if this connection has any skill evidence
      const evidence = await prisma.gitHubSkillEvidence.findFirst({
        where: { connectionId: conn.id },
        select: { lastAnalyzedAt: true },
        orderBy: { lastAnalyzedAt: "desc" },
      });

      if (!evidence) {
        skippedNoEvidence++;
        continue;
      }

      // Check if there's a recent GITHUB_EVIDENCE_SYNCED event for this profile
      const recentSync = await prisma.roadmapSyncEvent.findFirst({
        where: {
          studentProfileId: conn.studentProfileId,
          eventType: "GITHUB_EVIDENCE_SYNCED",
          status: { in: ["PENDING", "PROCESSING", "DONE"] },
          createdAt: { gte: syncGraceThreshold },
        },
        select: { id: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      });

      // If a recent sync event exists and it's newer than the evidence,
      // consider the evidence up-to-date.
      if (recentSync && recentSync.createdAt >= evidence.lastAnalyzedAt) {
        skippedUpToDate++;
        continue;
      }

      // Evidence is stale or missing a sync event. Enqueue a reconciliation event.
      // Use a deterministic sourceEventId based on connectionId + lastAnalyzedAt
      // to ensure idempotency across multiple reconciliation runs.
      const sourceEventId = `github-reconcile-${conn.id}-${evidence.lastAnalyzedAt.getTime()}`;

      // Check if this exact reconciliation event already exists
      const existing = await prisma.roadmapSyncEvent.findUnique({
        where: { id: sourceEventId },
        select: { id: true },
      });

      if (existing) {
        skippedUpToDate++;
        continue;
      }

      // Enqueue the missing event. We use a custom ID for idempotency.
      await prisma.roadmapSyncEvent.create({
        data: {
          id: sourceEventId,
          studentProfileId: conn.studentProfileId,
          eventType: "GITHUB_EVIDENCE_SYNCED",
          sourceEventId,
          status: "PENDING",
          attempts: 0,
          maxAttempts: 5,
          nextAttemptAt: now,
        },
      });

      missingEventsEnqueued++;
    } catch (error) {
      console.error(`GitHub reconciliation failed for connection ${conn.id}:`, error);
      errors++;
    }
  }

  return {
    profilesScanned,
    missingEventsEnqueued,
    skippedUpToDate,
    skippedNoEvidence,
    errors,
  };
}

/**
 * Execute reconciliation and immediately drain the outbox for any newly
 * enqueued events. This is useful for cron-based workers that want to
 * reconcile and process in a single invocation.
 */
export async function reconcileAndDrainGitHubEvidence(config: ReconciliationConfig = {}): Promise<{
  reconciliation: ReconciliationResult;
  drain: Awaited<ReturnType<typeof import("@/lib/roadmap-outbox").drainRoadmapSyncOutbox>>,
}> {
  const reconciliation = await reconcileGitHubEvidence(config);

  // Only drain if we actually enqueued events
  if (reconciliation.missingEventsEnqueued > 0) {
    const { drainRoadmapSyncOutbox } = await import("@/lib/roadmap-outbox");
    const drain = await drainRoadmapSyncOutbox({ limit: 50 });
    return { reconciliation, drain };
  }

  // Return empty drain result if no events were enqueued
  return {
    reconciliation,
    drain: { claimed: 0, completed: 0, retried: 0, failed: 0 },
  };
}
