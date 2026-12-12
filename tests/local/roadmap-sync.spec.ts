import { expect, test } from "@playwright/test";
import { runRoadmapSyncWithRetry } from "../../src/lib/roadmap-sync";

test("roadmap sync retries once after a transient refresh failure", async () => {
  let calls = 0;
  const result = await runRoadmapSyncWithRetry(
    { event: "ASSESSMENT_SUBMITTED", eventId: "assessment-test-id" },
    async () => {
      calls += 1;
      if (calls === 1) throw Object.assign(new Error("temporary"), { code: "P1001" });
    },
  );

  expect(result).toBe(true);
  expect(calls).toBe(2);
});

test("roadmap sync reports a final failure after the bounded retry", async () => {
  let calls = 0;
  const result = await runRoadmapSyncWithRetry(
    { event: "GITHUB_EVIDENCE_SYNCED", eventId: "github-test-id" },
    async () => {
      calls += 1;
      throw new Error("unavailable");
    },
  );

  expect(result).toBe(false);
  expect(calls).toBe(2);
});
