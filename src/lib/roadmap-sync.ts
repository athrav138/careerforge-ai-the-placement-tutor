import { prisma } from "@/lib/prisma";
import { isMissingSchemaError } from "@/lib/schema-compat";
import {
  drainRoadmapSyncOutbox,
  enqueueRoadmapSyncEvent,
  type RoadmapSyncEventType,
} from "@/lib/roadmap-outbox";

export type RoadmapEvidenceEvent = RoadmapSyncEventType;

/**
 * Phase 22A.2 — durable roadmap synchronization.
 *
 * Evidence writes persist a RoadmapSyncEvent (preferably inside the same
 * transaction as the evidence mutation via `enqueueRoadmapSyncEvent`) and
 * then drain the outbox. If the process crashes after the evidence commit,
 * the PENDING event survives and is picked up by the next drain — invoked
 * here after every evidence write, by roadmap mutations, or by an external
 * scheduler calling `drainRoadmapSyncOutbox` directly.
 *
 * Sync remains best-effort for the caller: evidence success is never
 * converted into a failed student operation, and drain failures leave the
 * event queued for bounded retry.
 */
export async function synchronizeRoadmapAfterEvidence(input: {
  studentProfileId: string;
  event: RoadmapEvidenceEvent;
  eventId: string;
}): Promise<boolean> {
  try {
    await enqueueRoadmapSyncEvent(prisma, {
      studentProfileId: input.studentProfileId,
      eventType: input.event,
      sourceEventId: input.eventId,
    });
  } catch (error) {
    console.error(JSON.stringify({
      event: "roadmap_sync_enqueue_failed",
      sourceEvent: input.event,
      sourceEventId: input.eventId,
      errorCode: error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code ?? "unknown")
        : "unknown",
    }));
    // On databases without the outbox migration, fall back to the previous
    // in-process best-effort refresh so evidence sync still works.
    if (isMissingSchemaError(error)) {
      const { refreshRoadmapWithNewGaps } = await import("@/lib/roadmap");
      return runRoadmapSyncWithRetry(input, () => refreshRoadmapWithNewGaps(input.studentProfileId));
    }
    return false;
  }

  try {
    await drainRoadmapSyncOutbox({ studentProfileId: input.studentProfileId });
    return true;
  } catch {
    // The event stays PENDING/PROCESSING in the outbox for the next drain.
    return false;
  }
}

/**
 * Post-commit drain for callers that already enqueued inside a transaction.
 * When the outbox table is unavailable the previous in-process refresh is
 * used instead. Best-effort: never throws.
 */
export async function drainRoadmapSync(
  studentProfileId: string,
  options?: { outboxReady?: boolean; event?: RoadmapEvidenceEvent; eventId?: string },
): Promise<void> {
  try {
    if (options?.outboxReady === false) {
      const { refreshRoadmapWithNewGaps } = await import("@/lib/roadmap");
      await runRoadmapSyncWithRetry(
        { event: options.event ?? "CAREER_ANALYSIS_UPDATED", eventId: options.eventId ?? studentProfileId },
        () => refreshRoadmapWithNewGaps(studentProfileId),
      );
      return;
    }
    await drainRoadmapSyncOutbox({ studentProfileId });
  } catch (error) {
    // Outbox table missing on unmigrated databases → keep the previous
    // in-process best-effort refresh so sync still works there.
    if (isMissingSchemaError(error)) {
      const { refreshRoadmapWithNewGaps } = await import("@/lib/roadmap");
      await runRoadmapSyncWithRetry(
        { event: options?.event ?? "CAREER_ANALYSIS_UPDATED", eventId: options?.eventId ?? studentProfileId },
        () => refreshRoadmapWithNewGaps(studentProfileId),
      ).catch(() => false);
    }
    // Other drain failures leave events queued for the next drain.
  }
}

/**
 * Legacy in-process retry helper retained for compatibility with callers
 * that bypass the outbox. New code should enqueue + drain instead.
 */
export async function runRoadmapSyncWithRetry(
  input: { event: RoadmapEvidenceEvent; eventId: string },
  refresh: () => Promise<unknown>,
): Promise<boolean> {
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      await refresh();
      return true;
    } catch (error) {
      console.error(JSON.stringify({
        event: "roadmap_evidence_sync_failed",
        sourceEvent: input.event,
        sourceEventId: input.eventId,
        attempt,
        errorCode: error && typeof error === "object" && "code" in error
          ? String((error as { code?: unknown }).code ?? "unknown")
          : "unknown",
      }));
    }
  }
  return false;
}

// Re-exported so route handlers can enqueue inside their evidence transaction.
export { enqueueRoadmapSyncEvent };
