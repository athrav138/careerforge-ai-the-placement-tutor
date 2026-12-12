import { expect, test } from "@playwright/test";
import {
  isClaimExpired,
  ROADMAP_SYNC_CLAIM_TIMEOUT_MINUTES,
  ROADMAP_SYNC_MAX_ATTEMPTS,
  roadmapSyncBackoffMs,
} from "../../src/lib/roadmap-outbox-core";

test("retry backoff grows exponentially and stays bounded", () => {
  expect(roadmapSyncBackoffMs(1)).toBe(30_000);
  expect(roadmapSyncBackoffMs(2)).toBe(60_000);
  expect(roadmapSyncBackoffMs(3)).toBe(120_000);
  expect(roadmapSyncBackoffMs(4)).toBe(240_000);
  expect(roadmapSyncBackoffMs(5)).toBe(480_000);
  expect(roadmapSyncBackoffMs(10)).toBe(30 * 60_000);
  expect(roadmapSyncBackoffMs(50)).toBe(30 * 60_000);
});

test("non-positive attempt counts still produce the base delay", () => {
  expect(roadmapSyncBackoffMs(0)).toBe(30_000);
  expect(roadmapSyncBackoffMs(-3)).toBe(30_000);
});

test("processing claims expire only after the timeout window", () => {
  const now = new Date("2026-12-12T12:00:00Z");
  expect(isClaimExpired(null, now)).toBe(true);
  const fresh = new Date(now.getTime() - (ROADMAP_SYNC_CLAIM_TIMEOUT_MINUTES - 1) * 60_000);
  const stale = new Date(now.getTime() - (ROADMAP_SYNC_CLAIM_TIMEOUT_MINUTES + 1) * 60_000);
  expect(isClaimExpired(fresh, now)).toBe(false);
  expect(isClaimExpired(stale, now)).toBe(true);
});

test("max attempts bound terminal failure classification", () => {
  expect(ROADMAP_SYNC_MAX_ATTEMPTS).toBe(5);
});
