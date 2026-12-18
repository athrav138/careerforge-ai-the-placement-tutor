import type { DrainResult } from "@/lib/roadmap-outbox";
import { createHash, timingSafeEqual } from "node:crypto";
import { readBoundedRequestBody } from "@/lib/bounded-request-body";

const MAX_WORKER_BODY_BYTES = 8 * 1024;

export interface WorkerRequestOptions {
  limit: number;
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
  return {
    ok: true,
    options: {
      limit: boundedInteger(input.limit, 25, 1, 100),
    },
  };
}

export interface RoadmapSyncWorkerDependencies {
  getSecret: () => string | undefined;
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

      return jsonResponse({ drain });
    } catch (error) {
      logger.error(JSON.stringify({
        event: "roadmap_sync_worker_failed",
        errorCode: safeErrorCode(error),
      }));
      return jsonResponse({ error: "Worker execution failed." }, 500);
    }
  };
}
