import { drainRoadmapSyncOutbox } from "@/lib/roadmap-outbox";
import { reconcileGitHubEvidence } from "@/lib/github-reconciliation";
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
 * Optionally runs GitHub evidence reconciliation before draining to detect
 * and enqueue missing roadmap sync events that may have been lost due to
 * process crashes during GitHub sync.
 *
 * Auth: `Authorization: Bearer $ROADMAP_SYNC_WORKER_SECRET`. Fails closed
 * when the secret is not configured.
 *
 * Request body (optional):
 * - limit: number of outbox events to process (1-100, default 25)
 * - reconcile: boolean, whether to run GitHub reconciliation (default true)
 * - reconcileLimit: number of profiles to scan for reconciliation (default 100)
 * - reconcileMode: 'recent' or 'all' (default 'recent')
 * - reconcileStaleWindowHours: integer from 1 to 720 in recent mode (default 168 = 7 days)
 *   Ignored in all mode, which reports a null lookback window.
 */
const handleWorkerRequest = createRoadmapSyncWorkerHandler({
  getSecret: () => process.env.ROADMAP_SYNC_WORKER_SECRET,
  reconcile: reconcileGitHubEvidence,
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
