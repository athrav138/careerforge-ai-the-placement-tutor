/**
 * Phase 22A.2 — pure roadmap-sync outbox helpers (no I/O).
 * Separated so unit tests can import them without server-only/prisma.
 */

export type RoadmapSyncEventType =
  | "ASSESSMENT_SUBMITTED"
  | "PORTFOLIO_DEMONSTRATION_UPDATED"
  | "GITHUB_EVIDENCE_SYNCED"
  | "CAREER_ANALYSIS_UPDATED"
  | "RESUME_GAPS_UPDATED";

export const ROADMAP_SYNC_MAX_ATTEMPTS = 5;
export const ROADMAP_SYNC_CLAIM_TIMEOUT_MINUTES = 5;
const BASE_BACKOFF_MS = 30_000;
const MAX_BACKOFF_MS = 30 * 60_000;

/** Exponential backoff for attempt N (1-based): 30s, 60s, 120s, 240s … capped. */
export function roadmapSyncBackoffMs(attempts: number): number {
  const delay = BASE_BACKOFF_MS * 2 ** Math.max(0, attempts - 1);
  return Math.min(delay, MAX_BACKOFF_MS);
}

/** A PROCESSING claim older than this is considered abandoned and reclaimable. */
export function isClaimExpired(claimedAt: Date | null, now: Date = new Date()): boolean {
  if (!claimedAt) return true;
  return now.getTime() - claimedAt.getTime() > ROADMAP_SYNC_CLAIM_TIMEOUT_MINUTES * 60_000;
}
