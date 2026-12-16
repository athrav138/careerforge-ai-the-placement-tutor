import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readBoundedJsonBody } from "../../src/lib/bounded-request-body";
import { consumeLinkedInOAuthState } from "../../src/lib/linkedin-oauth";
import { createRoadmapSyncWorkerHandler } from "../../src/lib/roadmap-sync-worker-core";

const root = join(__dirname, "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

test.describe("Stage 3 low-severity security hardening", () => {
  test("readBoundedJsonBody parses valid JSON, returns 400 on malformed/empty JSON, and 413 on oversized bodies", async () => {
    const validReq = new Request("http://localhost/api/test", {
      method: "POST",
      body: JSON.stringify({ status: "COMPLETED" }),
      headers: { "content-type": "application/json" },
    });
    const valid = await readBoundedJsonBody(validReq, 1024);
    expect(valid).toEqual({ ok: true, data: { status: "COMPLETED" } });

    const malformedReq = new Request("http://localhost/api/test", {
      method: "POST",
      body: "{not-valid-json",
      headers: { "content-type": "application/json" },
    });
    const malformed = await readBoundedJsonBody(malformedReq, 1024);
    expect(malformed).toEqual({ ok: false, status: 400, error: "Invalid JSON request body." });

    const emptyReq = new Request("http://localhost/api/test", { method: "POST", body: "   " });
    const empty = await readBoundedJsonBody(emptyReq, 1024);
    expect(empty).toEqual({ ok: false, status: 400, error: "Invalid request body." });

    const oversizedReq = new Request("http://localhost/api/test", {
      method: "POST",
      body: JSON.stringify({ payload: "x".repeat(200) }),
    });
    const oversized = await readBoundedJsonBody(oversizedReq, 64);
    expect(oversized).toEqual({ ok: false, status: 413, error: "Request body is too large." });
  });

  test("consumeLinkedInOAuthState enforces single-use state consumption", () => {
    const futureExp = Math.floor(Date.now() / 1000) + 300;
    const state = `state-${Date.now()}-${Math.random()}`;
    expect(consumeLinkedInOAuthState(state, futureExp)).toBe(true);
    expect(consumeLinkedInOAuthState(state, futureExp)).toBe(false);
  });

  test("createRoadmapSyncWorkerHandler uses timing-safe Bearer comparison", async () => {
    const handler = createRoadmapSyncWorkerHandler({
      getSecret: () => "super-secret-worker-token-value",
      reconcile: async () => ({
        mode: "all" as const,
        staleWindowHours: 24,
        profilesScanned: 0,
        missingEventsEnqueued: 0,
        skippedUpToDate: 0,
        skippedNoEvidence: 0,
        skippedDisabled: 0,
        skippedMissingSchema: 0,
        errors: 0,
      }),
      drain: async () => ({ claimed: 0, completed: 0, failed: 0, retried: 0 }),
    });

    const badRes = await handler(
      new Request("http://localhost/api/roadmap/sync-worker", {
        method: "GET",
        headers: { authorization: "Bearer wrong-token" },
      }),
    );
    expect(badRes.status).toBe(401);

    const okRes = await handler(
      new Request("http://localhost/api/roadmap/sync-worker", {
        method: "GET",
        headers: { authorization: "Bearer super-secret-worker-token-value" },
      }),
    );
    expect(okRes.status).toBe(200);

    const workerSource = read("src/lib/roadmap-sync-worker-core.ts");
    expect(workerSource).toContain("timingSafeEqual");
  });

  test("interview submit uses atomic updateMany with status guard, and DOCX upload avoids double parse", () => {
    const submitSource = read("src/app/api/interview/sessions/[id]/submit/route.ts");
    expect(submitSource).toContain("prisma.interviewSession.updateMany");
    expect(submitSource).toContain('status: { not: "COMPLETED" }');

    const extractionSource = read("src/lib/resume-extraction.ts");
    const validateSection = extractionSource.slice(
      extractionSource.indexOf("export async function validateUploadedResumeDocument"),
    );
    expect(validateSection).not.toContain("validateSafeDocxArchive");
  });

  test("mutable JSON endpoints use readBoundedJsonBody", () => {
    const jsonRoutes = [
      "src/app/api/roadmap/tasks/[id]/route.ts",
      "src/app/api/jobs/applications/route.ts",
      "src/app/api/jobs/applications/[id]/route.ts",
      "src/app/api/projects/recommendations/[id]/route.ts",
      "src/app/api/settings/preferences/route.ts",
      "src/app/api/interview/sessions/route.ts",
      "src/app/api/interview/sessions/[id]/answers/route.ts",
    ];
    for (const file of jsonRoutes) {
      expect(read(file), `${file} must use readBoundedJsonBody`).toContain("readBoundedJsonBody");
    }
  });
});
