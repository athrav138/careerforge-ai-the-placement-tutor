import { expect, test } from "@playwright/test";
import { createRoadmapSyncWorkerHandler, parseWorkerRequestOptions } from "@/lib/roadmap-sync-worker-core";
import type { RoadmapSyncWorkerDependencies } from "@/lib/roadmap-sync-worker-core";

const drainResult = { claimed: 1, completed: 1, retried: 0, failed: 0 };
function setup(overrides: Partial<RoadmapSyncWorkerDependencies> = {}) {
  const calls: number[] = [];
  const dependencies: RoadmapSyncWorkerDependencies = {
    getSecret: () => "worker-test-secret",
    drain: async ({ limit }) => { calls.push(limit); return drainResult; },
    logger: { info: () => {}, error: () => {} },
    ...overrides,
  };
  return { calls, handler: createRoadmapSyncWorkerHandler(dependencies) };
}
function request(method: "GET" | "POST", authorization?: string, body?: string) {
  const headers = new Headers();
  if (authorization) headers.set("authorization", authorization);
  if (body !== undefined) headers.set("content-type", "application/json");
  return new Request("http://localhost/api/roadmap/sync-worker", { method, headers, ...(body === undefined ? {} : { body }) });
}

test("worker request parser validates object bodies and clamps drain limits", () => {
  expect(parseWorkerRequestOptions(undefined)).toMatchObject({ ok: true, options: { limit: 25 } });
  expect(parseWorkerRequestOptions({ limit: -2 })).toMatchObject({ ok: true, options: { limit: 1 } });
  expect(parseWorkerRequestOptions({ limit: 200 })).toMatchObject({ ok: true, options: { limit: 100 } });
  expect(parseWorkerRequestOptions(null)).toMatchObject({ ok: false });
});

test("authorized GET and POST requests drain the roadmap outbox", async () => {
  const { calls, handler } = setup();
  const get = await handler(request("GET", "Bearer worker-test-secret"));
  const post = await handler(request("POST", "Bearer worker-test-secret", JSON.stringify({ limit: 4 })));
  expect(get.status).toBe(200);
  expect(post.status).toBe(200);
  expect(calls).toEqual([25, 4]);
  expect(await post.json()).toEqual({ drain: drainResult });
});

test("unauthorized requests never drain the outbox", async () => {
  const { calls, handler } = setup();
  expect((await handler(request("POST"))).status).toBe(401);
  expect((await handler(request("GET", "Bearer wrong"))).status).toBe(401);
  expect(calls).toEqual([]);
});

test("invalid, malformed, and oversized requests do not drain", async () => {
  const { calls, handler } = setup();
  expect((await handler(request("POST", "Bearer worker-test-secret", "null"))).status).toBe(400);
  expect((await handler(request("POST", "Bearer worker-test-secret", "{bad"))).status).toBe(400);
  expect((await handler(request("POST", "Bearer worker-test-secret", JSON.stringify({ padding: "x".repeat(9 * 1024) })))).status).toBe(413);
  expect(calls).toEqual([]);
});
