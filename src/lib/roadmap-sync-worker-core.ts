import type { ReconciliationConfig, ReconciliationResult } from "@/lib/github-reconciliation";
import type { DrainResult } from "@/lib/roadmap-outbox";
import { createHash, timingSafeEqual } from "node:crypto";
import { readBoundedRequestBody } from "@/lib/bounded-request-body";

export const DEFAULT_RECONCILE_STALE_WINDOW_HOURS = 168;
export const MAX_RECONCILE_STALE_WINDOW_HOURS = 720;
const MAX_WORKER_BODY_BYTES = 8 * 1024;

export interface WorkerRequestOptions {
  limit: number;
  reconcile: boolean;
  reconcileLimit: number;
  reconcileMode: "recent" | "all";
  reconcileStaleWindowHours: number | null;
}

export type WorkerRequestParseResult =
  | { ok: true; options: WorkerRequestOptions }
  | { ok: false; error: string };

const boundedInteger = (value: unknown, fallback: number, min: number, max: number) => {
  const requested = typeof value === "number" && Number.isFinite(value)
    ? Math.floor(value)
    : fallback;
  return Math.max(min, Math.min(max, requested));
};

/** Normalize the request fields that have historically defaulted or clamped. */
export function parseWorkerRequestOptions(body: unknown): WorkerRequestParseResult {
  if (body === undefined) body = {};
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }

  const input = body as Record<string, unknown>;
  const reconcileMode = input.reconcileMode === "all" ? "all" : "recent";
  let reconcileStaleWindowHours: number | null = null;

  if (reconcileMode === "recent") {
    const staleWindow = input.reconcileStaleWindowHours;
    if (staleWindow === undefined) {
      reconcileStaleWindowHours = DEFAULT_RECONCILE_STALE_WINDOW_HOURS;
    } else if (
      typeof staleWindow !== "number" ||
      !Number.isFinite(staleWindow) ||
      !Number.isInteger(staleWindow) ||
      staleWindow < 1 ||
      staleWindow > MAX_RECONCILE_STALE_WINDOW_HOURS
    ) {
      return {
        ok: false,
        error: `reconcileStaleWindowHours must be an integer from 1 to ${MAX_RECONCILE_STALE_WINDOW_HOURS} in recent mode.`,
      };
    } else {
      reconcileStaleWindowHours = staleWindow;
    }
  }

  return {
    ok: true,
    options: {
      limit: boundedInteger(input.limit, 25, 1, 100),
      reconcile: input.reconcile !== false,
      reconcileLimit: boundedInteger(input.reconcileLimit, 100, 1, 500),
      reconcileMode,
      // `all` ignores this value and reports null in reconciliation metadata.
      reconcileStaleWindowHours,
    },
  };
}

export interface RoadmapSyncWorkerDependencies {
  getSecret: () => string | undefined;
  reconcile: (config: ReconciliationConfig) => Promise<ReconciliationResult>;
  drain: (options: { limit: number }) => Promise<DrainResult>;
  logger?: Pick<Console, "info" | "error">;
}

const CACHE_HEADERS = { "Cache-Control": "private, no-store" };

function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: CACHE_HEADERS });
}

function safeErrorCode(error: unknown): string {
  return error && typeof error === "object" && "code" in error
    ? String((error as { code?: unknown }).code ?? "unknown")
    : "unknown";
}

/** Shared, injectable HTTP handler used by both the GET cron route and POST. */
export function createRoadmapSyncWorkerHandler(dependencies: RoadmapSyncWorkerDependencies) {
  const logger = dependencies.logger ?? console;

  return async function handleRoadmapSyncWorkerRequest(request: Request): Promise<Response> {
    const secret = dependencies.getSecret();
    if (!secret) {
      return jsonResponse({ error: "Worker endpoint is not configured." }, 503);
    }

    const header = request.headers.get("authorization") ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    if (!token) {
      return jsonResponse({ error: "Unauthorized." }, 401);
    }
    const tokenDigest = createHash("sha256").update(token).digest();
    const secretDigest = createHash("sha256").update(secret).digest();
    if (!timingSafeEqual(tokenDigest, secretDigest)) {
      return jsonResponse({ error: "Unauthorized." }, 401);
    }

    let body: unknown;
    if (request.method !== "GET") {
      let rawBodyBytes: Uint8Array | null;
      try {
        rawBodyBytes = await readBoundedRequestBody(request, MAX_WORKER_BODY_BYTES);
      } catch {
        return jsonResponse({ error: "Invalid request body." }, 400);
      }
      if (!rawBodyBytes) {
        return jsonResponse({ error: "Request body is too large." }, 413);
      }
      const rawBody = new TextDecoder().decode(rawBodyBytes);
      if (rawBody.trim()) {
        try {
          body = JSON.parse(rawBody);
        } catch {
          return jsonResponse({ error: "Invalid request body." }, 400);
        }
      }
    }

    const parsed = parseWorkerRequestOptions(body);
    if (parsed.ok === false) {
      return jsonResponse({ error: parsed.error }, 400);
    }

    const options = parsed.options;
    try {
      let reconciliation: ReconciliationResult | null = null;
      if (options.reconcile) {
        const config: ReconciliationConfig = {
          limit: options.reconcileLimit,
          mode: options.reconcileMode,
          ...(options.reconcileMode === "recent" && options.reconcileStaleWindowHours !== null
            ? { staleWindowMs: options.reconcileStaleWindowHours * 60 * 60 * 1000 }
            : {}),
        };
        reconciliation = await dependencies.reconcile(config);
        logger.info(JSON.stringify({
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

      // Reconciliation only enqueues. Always drain once so pending events are
      // processed even when this reconciliation found nothing new.
      const drain = await dependencies.drain({ limit: options.limit });
      logger.info(JSON.stringify({
        event: "roadmap_sync_worker_drain",
        claimed: drain.claimed,
        completed: drain.completed,
        retried: drain.retried,
        failed: drain.failed,
      }));

      return jsonResponse({ reconciliation, drain });
    } catch (error) {
      logger.error(JSON.stringify({
        event: "roadmap_sync_worker_failed",
        errorCode: safeErrorCode(error),
      }));
      return jsonResponse({ error: "Worker execution failed." }, 500);
    }
  };
}
