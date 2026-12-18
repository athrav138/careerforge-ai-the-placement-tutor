import { drainRoadmapSyncOutbox } from "@/lib/roadmap-outbox";
import { createRoadmapSyncWorkerHandler } from "@/lib/roadmap-sync-worker-core";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/roadmap/sync-worker (Vercel Cron) and POST (manual worker request)
 *
 * Secured scheduled drain for the roadmap synchronization outbox. Intended
 * for a platform cron (e.g. Vercel Cron) invoking it on an interval; it is
 * safe to call repeatedly and processes a bounded batch per invocation.
 *
 * Drains queued roadmap synchronization events.
 *
 * Auth: `Authorization: Bearer $ROADMAP_SYNC_WORKER_SECRET`. Fails closed
 * when the secret is not configured.
 *
 * Request body (optional):
 * - limit: number of outbox events to process (1-100, default 25)
 * - limit: number of outbox events to process (1-100, default 25)
 */
const handleWorkerRequest = createRoadmapSyncWorkerHandler({
  getSecret: () => (process.env.ROADMAP_SYNC_WORKER_SECRET || process.env.CRON_SECRET || "").trim() || undefined,
  drain: ({ limit }) => drainRoadmapSyncOutbox({ limit }),
});

// Vercel Cron invokes scheduled routes with GET. Keep the same bearer-secret
// check for both scheduled and manual worker requests.
export async function GET(request: Request) {
  return handleWorkerRequest(request);
}

export async function POST(request: Request) {
  return handleWorkerRequest(request);
}
