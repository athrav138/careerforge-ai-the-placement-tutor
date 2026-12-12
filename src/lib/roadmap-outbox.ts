import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import {
  isClaimExpired,
  ROADMAP_SYNC_CLAIM_TIMEOUT_MINUTES,
  ROADMAP_SYNC_MAX_ATTEMPTS,
  roadmapSyncBackoffMs,
  type RoadmapSyncEventType,
} from "@/lib/roadmap-outbox-core";

export {
  isClaimExpired,
  ROADMAP_SYNC_CLAIM_TIMEOUT_MINUTES,
  ROADMAP_SYNC_MAX_ATTEMPTS,
  roadmapSyncBackoffMs,
  type RoadmapSyncEventType,
} from "@/lib/roadmap-outbox-core";

/**
 * Phase 22A.2 — durable roadmap synchronization outbox.
 *
 * Evidence writes enqueue a RoadmapSyncEvent inside the same transaction as
 * the evidence mutation, so a process crash after commit cannot lose the
 * synchronization request. A drain claims due events with FOR UPDATE SKIP
 * LOCKED, refreshes each affected student's roadmap once, and applies
 * bounded exponential backoff before marking events FAILED.
 */

type DbClient = Prisma.TransactionClient | typeof prisma;

const MAX_ATTEMPTS = ROADMAP_SYNC_MAX_ATTEMPTS;
const CLAIM_TIMEOUT_MINUTES = ROADMAP_SYNC_CLAIM_TIMEOUT_MINUTES;

/**
 * Insert a sync event. Pass the transaction client when the evidence write
 * is transactional so event and evidence commit atomically; otherwise the
 * standalone client is used and the event is durable from that point on.
 */
export async function enqueueRoadmapSyncEvent(
  client: DbClient,
  input: {
    studentProfileId: string;
    eventType: RoadmapSyncEventType;
    sourceEventId: string;
  },
): Promise<string> {
  const event = await client.roadmapSyncEvent.create({
    data: {
      studentProfileId: input.studentProfileId,
      eventType: input.eventType,
      sourceEventId: input.sourceEventId,
      status: "PENDING",
    },
    select: { id: true },
  });
  return event.id;
}

type ClaimedEvent = {
  id: string;
  studentProfileId: string;
  attempts: number;
  maxAttempts: number;
};

/**
 * Claim due events atomically. Expired PROCESSING claims are recovered so a
 * worker crash never loses an event permanently.
 */
async function claimDueEvents(limit: number, studentProfileId?: string): Promise<ClaimedEvent[]> {
  const scope = studentProfileId ?? null;
  return prisma.$queryRaw<ClaimedEvent[]>`
    WITH due AS (
      SELECT "id"
      FROM "RoadmapSyncEvent"
      WHERE (("status" = 'PENDING' AND "nextAttemptAt" <= now())
         OR ("status" = 'PROCESSING' AND "claimedAt" < now() - make_interval(mins => ${CLAIM_TIMEOUT_MINUTES}::int)))
        AND (${scope}::text IS NULL OR "studentProfileId" = ${scope})
      ORDER BY "createdAt" ASC
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    UPDATE "RoadmapSyncEvent" AS event
    SET "status" = 'PROCESSING',
        "attempts" = event."attempts" + 1,
        "claimedAt" = now(),
        "updatedAt" = now()
    FROM due
    WHERE event."id" = due."id"
    RETURNING event."id", event."studentProfileId", event."attempts", event."maxAttempts"
  `;
}

async function completeEvent(id: string): Promise<void> {
  await prisma.roadmapSyncEvent.update({
    where: { id },
    data: { status: "DONE", claimedAt: null, lastError: null },
  });
}

async function failEvent(event: ClaimedEvent, error: unknown): Promise<void> {
  const message = error instanceof Error ? error.message : String(error);
  const terminal = event.attempts >= event.maxAttempts;
  await prisma.roadmapSyncEvent.update({
    where: { id: event.id },
    data: terminal
      ? { status: "FAILED", claimedAt: null, lastError: message.slice(0, 500) }
      : {
          status: "PENDING",
          claimedAt: null,
          nextAttemptAt: new Date(Date.now() + roadmapSyncBackoffMs(event.attempts)),
          lastError: message.slice(0, 500),
        },
  });
}

export type DrainResult = {
  claimed: number;
  completed: number;
  failed: number;
  retried: number;
};

/**
 * Process due outbox events. One roadmap refresh runs per student regardless
 * of how many of their events were claimed — refreshRoadmapWithNewGaps is
 * idempotent, so duplicate delivery cannot create duplicate tasks.
 */
export async function drainRoadmapSyncOutbox(options?: {
  limit?: number;
  studentProfileId?: string;
  refresh?: (studentProfileId: string) => Promise<unknown>;
}): Promise<DrainResult> {
  const limit = options?.limit ?? 25;
  // Lazy import avoids a module cycle: roadmap.ts → roadmap-writes.ts →
  // roadmap-outbox.ts → roadmap.ts.
  const refresh = options?.refresh ?? (async (id: string) => {
    const { refreshRoadmapWithNewGaps } = await import("@/lib/roadmap");
    return refreshRoadmapWithNewGaps(id);
  });
  const claimed = await claimDueEvents(limit, options?.studentProfileId);
  const result: DrainResult = { claimed: claimed.length, completed: 0, failed: 0, retried: 0 };

  const byStudent = new Map<string, ClaimedEvent[]>();
  for (const event of claimed) {
    const list = byStudent.get(event.studentProfileId) ?? [];
    list.push(event);
    byStudent.set(event.studentProfileId, list);
  }

  for (const [studentProfileId, events] of byStudent) {
    try {
      await refresh(studentProfileId);
      for (const event of events) await completeEvent(event.id);
      result.completed += events.length;
    } catch (error) {
      for (const event of events) {
        const terminal = event.attempts >= event.maxAttempts;
        await failEvent(event, error);
        if (terminal) result.failed += 1;
        else result.retried += 1;
      }
      console.error(JSON.stringify({
        event: "roadmap_sync_drain_failed",
        studentProfileId,
        eventCount: events.length,
        errorCode: error && typeof error === "object" && "code" in error
          ? String((error as { code?: unknown }).code ?? "unknown")
          : "unknown",
      }));
    }
  }
  return result;
}

let outboxAvailability: Promise<boolean> | null = null;

/**
 * Whether the RoadmapSyncEvent table exists on this database. Callers that
 * enqueue inside a transaction MUST check this first: a failed statement
 * inside a Postgres transaction aborts the whole transaction even when the
 * error is caught, so in-transaction enqueues are only safe once the table
 * is known to exist.
 */
export function roadmapSyncOutboxAvailable(): Promise<boolean> {
  outboxAvailability ??= prisma
    .$queryRaw<[{ reg: string | null }]>`SELECT to_regclass('public."RoadmapSyncEvent"')::text AS reg`
    .then((rows) => Boolean(rows[0]?.reg))
    .catch(() => false);
  return outboxAvailability;
}

/** Test hook: reset the cached availability probe. */
export function resetRoadmapSyncOutboxAvailability(): void {
  outboxAvailability = null;
}

/** New opaque event id for callers that do not have a natural source id. */
export function newRoadmapSyncEventId(): string {
  return randomUUID();
}
