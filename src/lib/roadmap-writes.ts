import "server-only";

import { prisma } from "@/lib/prisma";
import { existingTaskKeys, taskKeyFor } from "@/lib/roadmap-planning";
import { enqueueRoadmapSyncEvent, type RoadmapSyncEventType } from "@/lib/roadmap-outbox";
import { isMissingSchemaError, warnLegacyFallback } from "@/lib/schema-compat";
import type { Prisma } from "@prisma/client";

/**
 * Phase 22A.2 — centralized roadmap write service.
 *
 * Every writer that inserts or mutates roadmap tasks must go through these
 * helpers so they share one concurrency protocol: a row lock on the owning
 * StudentProfile inside the same transaction as the reads and writes. The
 * lock serializes competing writers per student; task state is re-read after
 * the lock is acquired so stale snapshots cannot create duplicates or
 * overwrite newer state.
 */

export type RoadmapTaskWrite = {
  title: string;
  description?: string | null;
  category: string;
  difficulty?: string;
  estimatedMinutes?: number | null;
  source?: string;
  priority?: string;
  skillId?: string | null;
  completionCriteria?: string | null;
};

const LOCK_TIMEOUT = { maxWait: 10_000, timeout: 30_000 } as const;

/** Run `fn` inside a transaction holding the per-student roadmap write lock. */
export async function withStudentRoadmapLock<T>(
  studentProfileId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "StudentProfile" WHERE "id" = ${studentProfileId} FOR UPDATE`;
    return fn(tx);
  }, LOCK_TIMEOUT);
}

/**
 * Insert tasks into a roadmap under the student lock. Existing tasks are
 * re-read after locking; dedupe uses the same (skillId, category) + title
 * keys as the refresh path, so concurrent writers cannot double-insert.
 * COMPLETED and VERIFIED tasks are never modified here.
 */
export async function addRoadmapTasks(input: {
  studentProfileId: string;
  roadmapId: string;
  tasks: RoadmapTaskWrite[];
  /** Optional outbox event committed atomically with the task writes. */
  syncEvent?: { eventType: RoadmapSyncEventType; sourceEventId: string };
}): Promise<{ added: number; progress: number; status: string }> {
  return withStudentRoadmapLock(input.studentProfileId, async (tx) => {
    const roadmap = await tx.learningRoadmap.findUnique({
      where: { id: input.roadmapId },
      select: {
        id: true,
        tasks: {
          select: { title: true, status: true, source: true, category: true, skillId: true },
        },
      },
    });
    if (!roadmap) throw new Error("Roadmap not found.");

    const existingKeys = existingTaskKeys(roadmap.tasks);
    const deduped: Prisma.RoadmapTaskCreateManyInput[] = [];
    for (const task of input.tasks) {
      const keys = taskKeyFor(task.skillId ?? undefined, task.category, task.title);
      if (keys.some((key) => existingKeys.has(key))) continue;
      keys.forEach((key) => existingKeys.add(key));
      deduped.push({
        roadmapId: roadmap.id,
        title: task.title,
        description: task.description ?? null,
        category: task.category,
        difficulty: task.difficulty ?? "MEDIUM",
        estimatedMinutes: task.estimatedMinutes ?? null,
        status: "NOT_STARTED",
        source: task.source ?? "CAREER_GAP",
        priority: task.priority ?? "MEDIUM",
        skillId: task.skillId ?? null,
        completionCriteria: task.completionCriteria ?? null,
      });
    }
    if (deduped.length) await tx.roadmapTask.createMany({ data: deduped });

    const allTasks = await tx.roadmapTask.findMany({
      where: { roadmapId: roadmap.id },
      select: { status: true },
    });
    const completed = allTasks.filter((task) => task.status === "COMPLETED").length;
    const progress = allTasks.length ? Math.round((completed / allTasks.length) * 100) : 0;
    const status = progress === 100 ? "COMPLETED" : progress > 0 ? "IN_PROGRESS" : "NOT_STARTED";
    await tx.learningRoadmap.update({ where: { id: roadmap.id }, data: { progress, status } });

    if (input.syncEvent) {
      try {
        await enqueueRoadmapSyncEvent(tx, {
          studentProfileId: input.studentProfileId,
          eventType: input.syncEvent.eventType,
          sourceEventId: input.syncEvent.sourceEventId,
        });
      } catch (error) {
        // The outbox table ships in a later migration; on unmigrated databases
        // task writes must still succeed (sync degrades to best-effort).
        if (!isMissingSchemaError(error)) throw error;
        warnLegacyFallback("roadmap-writes/sync-outbox", error);
      }
    }
    return { added: deduped.length, progress, status };
  });
}

/**
 * Apply a single-task status/verification transition under the student lock.
 * The task row is re-read after locking so a concurrent writer's newer state
 * is not overwritten; callers get the fresh row back for their response.
 */
export async function updateRoadmapTaskState(input: {
  studentProfileId: string;
  taskId: string;
  status?: string;
  verificationState?: string | null;
  verifiedAt?: Date | null;
}): Promise<{ id: string; roadmapId: string } | null> {
  return withStudentRoadmapLock(input.studentProfileId, async (tx) => {
    const task = await tx.roadmapTask.findFirst({
      where: { id: input.taskId, roadmap: { studentProfileId: input.studentProfileId } },
      select: { id: true, roadmapId: true },
    });
    if (!task) return null;

    const data: Prisma.RoadmapTaskUpdateInput = {};
    if (input.status !== undefined) {
      data.status = input.status;
      data.completedAt = input.status === "COMPLETED" ? new Date() : null;
      if (input.status !== "COMPLETED") {
        data.verificationState = null;
        data.verifiedAt = null;
      }
    }
    if (input.verificationState !== undefined) {
      data.verificationState = input.verificationState;
      data.verifiedAt = input.verifiedAt ?? null;
    }
    await tx.roadmapTask.update({ where: { id: task.id }, data });

    const tasks = await tx.roadmapTask.findMany({
      where: { roadmapId: task.roadmapId },
      select: { status: true },
    });
    const completed = tasks.filter((t) => t.status === "COMPLETED").length;
    const progress = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;
    const status = progress === 100 ? "COMPLETED" : progress > 0 ? "IN_PROGRESS" : "NOT_STARTED";
    await tx.learningRoadmap.update({ where: { id: task.roadmapId }, data: { progress, status } });
    return { id: task.id, roadmapId: task.roadmapId };
  });
}
