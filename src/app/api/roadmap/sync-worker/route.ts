import { NextResponse } from "next/server";
import { drainRoadmapSyncOutbox } from "@/lib/roadmap-outbox";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/roadmap/sync-worker
 *
 * Secured scheduled drain for the roadmap synchronization outbox. Intended
 * for a platform cron (e.g. Vercel Cron) invoking it on an interval; it is
 * safe to call repeatedly and processes a bounded batch per invocation.
 *
 * Auth: `Authorization: Bearer $ROADMAP_SYNC_WORKER_SECRET`. Fails closed
 * when the secret is not configured.
 */
export async function POST(request: Request) {
  const secret = process.env.ROADMAP_SYNC_WORKER_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Worker endpoint is not configured." }, { status: 503 });
  }
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token || token !== secret) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { limit?: unknown } | null;
  const requested = typeof body?.limit === "number" && Number.isFinite(body.limit)
    ? Math.floor(body.limit)
    : 25;
  const limit = Math.max(1, Math.min(100, requested));

  try {
    const result = await drainRoadmapSyncOutbox({ limit });
    console.info(JSON.stringify({
      event: "roadmap_sync_worker_drain",
      claimed: result.claimed,
      completed: result.completed,
      retried: result.retried,
      failed: result.failed,
    }));
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error(JSON.stringify({
      event: "roadmap_sync_worker_failed",
      errorCode: error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code ?? "unknown")
        : "unknown",
    }));
    return NextResponse.json({ error: "Drain failed." }, { status: 500 });
  }
}
