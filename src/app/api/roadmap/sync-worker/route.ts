import { NextResponse } from "next/server";
import { drainRoadmapSyncOutbox } from "@/lib/roadmap-outbox";
import { reconcileAndDrainGitHubEvidence } from "@/lib/github-reconciliation";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/roadmap/sync-worker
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
 * - reconcileStaleWindowHours: number, stale window in hours (default 168 = 7 days)
 */
async function handleWorkerRequest(request: Request) {
  const secret = process.env.ROADMAP_SYNC_WORKER_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Worker endpoint is not configured." }, { status: 503 });
  }
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token || token !== secret) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    limit?: unknown;
    reconcile?: unknown;
    reconcileLimit?: unknown;
    reconcileMode?: unknown;
    reconcileStaleWindowHours?: unknown;
  } | null;

  const requestedLimit = typeof body?.limit === "number" && Number.isFinite(body.limit)
    ? Math.floor(body.limit)
    : 25;
  const limit = Math.max(1, Math.min(100, requestedLimit));

  const shouldReconcile = body?.reconcile !== false; // default true
  const requestedReconcileLimit = typeof body?.reconcileLimit === "number" && Number.isFinite(body.reconcileLimit)
    ? Math.floor(body.reconcileLimit)
    : 100;
  const reconcileLimit = Math.max(1, Math.min(500, requestedReconcileLimit));

  const reconcileMode = (body?.reconcileMode === 'all' ? 'all' : 'recent') as 'recent' | 'all';
  const reconcileStaleWindowHours = typeof body?.reconcileStaleWindowHours === "number" && Number.isFinite(body.reconcileStaleWindowHours)
    ? Math.floor(body.reconcileStaleWindowHours)
    : 168; // 7 days default
  const reconcileStaleWindowMs = reconcileStaleWindowHours * 60 * 60 * 1000;

  try {
    let reconciliation = null;
    if (shouldReconcile) {
      const result = await reconcileAndDrainGitHubEvidence({
        limit: reconcileLimit,
        mode: reconcileMode,
        staleWindowMs: reconcileStaleWindowMs,
      });
      reconciliation = result.reconciliation;
      console.info(JSON.stringify({
        event: "roadmap_sync_worker_reconciliation",
        profilesScanned: reconciliation.profilesScanned,
        missingEventsEnqueued: reconciliation.missingEventsEnqueued,
        skippedUpToDate: reconciliation.skippedUpToDate,
        skippedNoEvidence: reconciliation.skippedNoEvidence,
        errors: reconciliation.errors,
        mode: reconciliation.mode,
        staleWindowHours: reconciliation.staleWindowHours,
      }));
    }

    const drain = await drainRoadmapSyncOutbox({ limit });
    console.info(JSON.stringify({
      event: "roadmap_sync_worker_drain",
      claimed: drain.claimed,
      completed: drain.completed,
      retried: drain.retried,
      failed: drain.failed,
    }));

    return NextResponse.json(
      { reconciliation, drain },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error(JSON.stringify({
      event: "roadmap_sync_worker_failed",
      errorCode: error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code ?? "unknown")
        : "unknown",
    }));
    return NextResponse.json({ error: "Worker execution failed." }, { status: 500 });
  }
}

// Vercel Cron invokes scheduled routes with GET. Keep the same bearer-secret
// check for both scheduled and manual worker requests.
export async function GET(request: Request) {
  return handleWorkerRequest(request);
}

export async function POST(request: Request) {
  return handleWorkerRequest(request);
}
