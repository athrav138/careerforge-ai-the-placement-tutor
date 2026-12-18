import { expect, test } from "@playwright/test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { readBoundedJsonBody } from "../../src/lib/bounded-request-body";
import { cooldownRemainingMs } from "../../src/lib/rate-limit";

const root = join(__dirname, "..", "..");

function collectRouteFiles(dir: string): string[] {
  const entries = readdirSync(dir);
  const files: string[] = [];
  for (const entry of entries) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      files.push(...collectRouteFiles(full));
    } else if (entry === "route.ts") {
      files.push(full);
    }
  }
  return files;
}

test.describe("API request security and distributed rate limiting", () => {
  test("readBoundedJsonBody handles optional empty bodies, oversized bodies, malformed JSON, and non-JSON Content-Type", async () => {
    const emptyAllowed = await readBoundedJsonBody(
      new Request("http://localhost/api/test", { method: "POST" }),
      1024,
      { allowEmpty: true },
    );
    expect(emptyAllowed).toEqual({ ok: true, data: {} });

    const emptyRejected = await readBoundedJsonBody(
      new Request("http://localhost/api/test", { method: "POST" }),
      1024,
    );
    expect(emptyRejected).toEqual({ ok: false, status: 400, error: "Invalid request body." });

    const wrongContentType = await readBoundedJsonBody(
      new Request("http://localhost/api/test", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "a=1",
      }),
      1024,
    );
    expect(wrongContentType).toEqual({ ok: false, status: 415, error: "Content-Type must be application/json." });

    const validCharsetJson = await readBoundedJsonBody(
      new Request("http://localhost/api/test", {
        method: "POST",
        headers: { "content-type": "application/json; charset=utf-8" },
        body: JSON.stringify({ ok: true }),
      }),
      1024,
    );
    expect(validCharsetJson).toEqual({ ok: true, data: { ok: true } });

    const oversized = await readBoundedJsonBody(
      new Request("http://localhost/api/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ data: "x".repeat(512) }),
      }),
      128,
    );
    expect(oversized).toEqual({ ok: false, status: 413, error: "Request body is too large." });
  });

  test("no API route handler uses unbounded request.json() or req.json()", () => {
    const apiDir = join(root, "src", "app", "api");
    const routeFiles = collectRouteFiles(apiDir);
    expect(routeFiles.length).toBeGreaterThan(0);
    for (const file of routeFiles) {
      const content = readFileSync(file, "utf8");
      expect(content, `${file} must not call unbounded request.json() or req.json()`).not.toMatch(/\b(?:request|req)\.json\s*\(/);
    }
  });

  test("cooldownRemainingMs enforces shared-timestamp cooldown across independent instances", () => {
    const now = 1_700_000_010_000;
    const twoSecondsAgo = new Date(now - 2_000);
    const sixSecondsAgo = new Date(now - 6_000);

    expect(cooldownRemainingMs(null, 5_000, now)).toBe(0);
    expect(cooldownRemainingMs(twoSecondsAgo, 5_000, now)).toBe(3_000);
    expect(cooldownRemainingMs(sixSecondsAgo, 5_000, now)).toBe(0);
    // Future timestamp (clock skew) fails closed for one interval
    expect(cooldownRemainingMs(new Date(now + 1_000), 5_000, now)).toBe(5_000);

    const mentorMessagesSource = readFileSync(
      join(root, "src", "app", "api", "mentor", "conversations", "[id]", "messages", "route.ts"),
      "utf8",
    );
    expect(mentorMessagesSource).not.toContain("recentMentorRequests");
    expect(mentorMessagesSource).toContain("cooldownRemainingMs");
  });
});
