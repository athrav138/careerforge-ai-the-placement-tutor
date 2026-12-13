import { expect, test } from "@playwright/test";
import {
  createRoadmapSyncWorkerHandler,
  DEFAULT_RECONCILE_STALE_WINDOW_HOURS,
  MAX_RECONCILE_STALE_WINDOW_HOURS,
  parseWorkerRequestOptions,
} from "@/lib/roadmap-sync-worker-core";
import type { RoadmapSyncWorkerDependencies } from "@/lib/roadmap-sync-worker-core";

const reconciliationResult = {
  profilesScanned: 1,
  missingEventsEnqueued: 0,
  skippedUpToDate: 1,
  skippedNoEvidence: 0,
  errors: 0,
  mode: "recent" as const,
  staleWindowHours: 168,
};
const drainResult = { claimed: 1, completed: 1, retried: 0, failed: 0 };

function makeDependencies(overrides: Partial<RoadmapSyncWorkerDependencies> = {}) {
  const calls = { reconcile: [] as unknown[], drain: [] as unknown[] };
  const dependencies: RoadmapSyncWorkerDependencies = {
    getSecret: () => "worker-test-secret",
    reconcile: async (config) => {
      calls.reconcile.push(config);
      return {
        ...reconciliationResult,
        mode: config.mode ?? "recent",
        staleWindowHours: config.mode === "all"
          ? null
          : (config.staleWindowMs ?? 168 * 60 * 60 * 1000) / (60 * 60 * 1000),
      };
    },
    drain: async (options) => {
      calls.drain.push(options);
      return drainResult;
    },
    logger: { info: () => {}, error: () => {} },
    ...overrides,
  };
  return { calls, dependencies };
}

function request(method: "GET" | "POST", options: {
  authorization?: string;
  body?: string;
} = {}) {
  const headers = new Headers();
  if (options.authorization !== undefined) headers.set("authorization", options.authorization);
  if (options.body !== undefined) headers.set("content-type", "application/json");
  return new Request("http://localhost/api/roadmap/sync-worker", {
    method,
    headers,
    ...(options.body === undefined ? {} : { body: options.body }),
  });
}

test("recent stale-window defaults and accepts the documented boundaries", () => {
  expect(parseWorkerRequestOptions(undefined)).toMatchObject({
    ok: true,
    options: { reconcileStaleWindowHours: DEFAULT_RECONCILE_STALE_WINDOW_HOURS },
  });
  for (const hours of [1, 168, MAX_RECONCILE_STALE_WINDOW_HOURS]) {
    expect(parseWorkerRequestOptions({ reconcileStaleWindowHours: hours })).toMatchObject({
      ok: true,
      options: { reconcileStaleWindowHours: hours, reconcileMode: "recent" },
    });
  }
  expect(parseWorkerRequestOptions(null)).toMatchObject({ ok: false });
  for (const invalidBody of [null, "body", 1, true, []]) {
    expect(parseWorkerRequestOptions(invalidBody), `body ${String(invalidBody)} is rejected`).toMatchObject({ ok: false });
  }
});

test("recent stale-window rejects invalid and out-of-range values", () => {
  for (const hours of [0, -1, 1.5, 721, Number.NaN, Number.POSITIVE_INFINITY, "NaN", "Infinity", "168"]) {
    const parsed = parseWorkerRequestOptions({ reconcileStaleWindowHours: hours });
    expect(parsed, `value ${String(hours)} is rejected`).toMatchObject({ ok: false });
  }
});

test("all mode ignores the recent lookback cap and marks the window unused", async () => {
  const parsed = parseWorkerRequestOptions({ reconcileMode: "all", reconcileStaleWindowHours: 100_000 });
  expect(parsed).toMatchObject({
    ok: true,
    options: { reconcileMode: "all", reconcileStaleWindowHours: null },
  });

  const { calls, dependencies } = makeDependencies();
  const handle = createRoadmapSyncWorkerHandler(dependencies);
  const response = await handle(request("POST", {
    authorization: "Bearer worker-test-secret",
    body: JSON.stringify({ reconcileMode: "all", reconcileStaleWindowHours: 100_000 }),
  }));
  expect(response.status).toBe(200);
  expect(calls.reconcile).toEqual([{ limit: 100, mode: "all" }]);
  expect(calls.drain).toEqual([{ limit: 25 }]);
  expect((await response.json()).reconciliation.staleWindowHours).toBeNull();
});

test("invalid reconciliation modes safely use recent mode", () => {
  expect(parseWorkerRequestOptions({ reconcileMode: "unexpected" })).toMatchObject({
    ok: true,
    options: { reconcileMode: "recent", reconcileStaleWindowHours: 168 },
  });
});

test("batch limits remain bounded", () => {
  expect(parseWorkerRequestOptions({ limit: -5, reconcileLimit: 0 })).toMatchObject({
    ok: true,
    options: { limit: 1, reconcileLimit: 1 },
  });
  expect(parseWorkerRequestOptions({ limit: 101, reconcileLimit: 501 })).toMatchObject({
    ok: true,
    options: { limit: 100, reconcileLimit: 500 },
  });
});

for (const method of ["GET", "POST"] as const) {
  test(`${method} rejects missing and incorrect bearer credentials without work`, async () => {
    const { calls, dependencies } = makeDependencies();
    const handle = createRoadmapSyncWorkerHandler(dependencies);
    const missing = await handle(request(method));
    const incorrect = await handle(request(method, { authorization: "Bearer wrong-secret" }));
    const malformed = await handle(request(method, { authorization: "Basic worker-test-secret" }));

    expect(missing.status).toBe(401);
    expect(incorrect.status).toBe(401);
    expect(malformed.status).toBe(401);
    expect(calls.reconcile).toHaveLength(0);
    expect(calls.drain).toHaveLength(0);
    expect(missing.headers.get("cache-control")).toBe("private, no-store");
    expect(incorrect.headers.get("cache-control")).toBe("private, no-store");
    expect(malformed.headers.get("cache-control")).toBe("private, no-store");
  });

  test(`${method} fails closed when the worker secret is missing`, async () => {
    const { calls, dependencies } = makeDependencies({ getSecret: () => undefined });
    const handle = createRoadmapSyncWorkerHandler(dependencies);
    const response = await handle(request(method, { authorization: "Bearer anything" }));

    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(calls.reconcile).toHaveLength(0);
    expect(calls.drain).toHaveLength(0);
  });

  test(`${method} accepts valid bearer credentials and returns a non-cacheable result`, async () => {
    const { calls, dependencies } = makeDependencies();
    const handle = createRoadmapSyncWorkerHandler(dependencies);
    const response = await handle(request(method, {
      authorization: "Bearer worker-test-secret",
      ...(method === "POST" ? { body: JSON.stringify({ limit: 4 }) } : {}),
    }));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(calls.reconcile).toHaveLength(1);
    expect(calls.drain).toEqual([{ limit: method === "GET" ? 25 : 4 }]);
    expect(await response.json()).toMatchObject({
      reconciliation: { mode: "recent", staleWindowHours: 168 },
      drain: drainResult,
    });
  });
}

test("one drain runs after reconciliation whether or not it enqueues events", async () => {
  for (const missingEventsEnqueued of [0, 2]) {
    const { calls, dependencies } = makeDependencies({
      reconcile: async (config) => {
        calls.reconcile.push(config);
        return { ...reconciliationResult, missingEventsEnqueued };
      },
    });
    const handle = createRoadmapSyncWorkerHandler(dependencies);
    const response = await handle(request("POST", {
      authorization: "Bearer worker-test-secret",
      body: JSON.stringify({ limit: 7 }),
    }));

    expect(response.status).toBe(200);
    expect(calls.drain).toEqual([{ limit: 7 }]);
  }
});

test("malformed JSON and invalid stale windows do not invoke the worker", async () => {
  const { calls, dependencies } = makeDependencies();
  const handle = createRoadmapSyncWorkerHandler(dependencies);
  const malformed = await handle(request("POST", {
    authorization: "Bearer worker-test-secret",
    body: "{not-json",
  }));
  const invalid = await handle(request("POST", {
    authorization: "Bearer worker-test-secret",
    body: JSON.stringify({ reconcileStaleWindowHours: 721 }),
  }));
  const nonObject = await handle(request("POST", {
    authorization: "Bearer worker-test-secret",
    body: "null",
  }));

  expect(malformed.status).toBe(400);
  expect(invalid.status).toBe(400);
  expect(nonObject.status).toBe(400);
  expect(malformed.headers.get("cache-control")).toBe("private, no-store");
  expect(invalid.headers.get("cache-control")).toBe("private, no-store");
  expect(nonObject.headers.get("cache-control")).toBe("private, no-store");
  expect(calls.reconcile).toHaveLength(0);
  expect(calls.drain).toHaveLength(0);
});

test("oversized worker bodies are rejected before work starts", async () => {
  const { calls, dependencies } = makeDependencies();
  const handle = createRoadmapSyncWorkerHandler(dependencies);
  const response = await handle(request("POST", {
    authorization: "Bearer worker-test-secret",
    body: JSON.stringify({ padding: "x".repeat(9 * 1024) }),
  }));

  expect(response.status).toBe(413);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(calls.reconcile).toHaveLength(0);
  expect(calls.drain).toHaveLength(0);
});

test("worker failures return a non-cacheable generic error without leaking the secret", async () => {
  const { dependencies } = makeDependencies({
    drain: async () => { throw new Error("worker-test-secret must not be returned"); },
  });
  const handle = createRoadmapSyncWorkerHandler(dependencies);
  const response = await handle(request("POST", {
    authorization: "Bearer worker-test-secret",
    body: JSON.stringify({ reconcile: false }),
  }));

  expect(response.status).toBe(500);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(await response.text()).not.toContain("worker-test-secret");
});
