/**
 * Computes remaining cooldown milliseconds from a persisted timestamp.
 * Shared across serverless instances when backed by PostgreSQL timestamps.
 */
export function cooldownRemainingMs(
  lastTimestamp: Date | string | number | null | undefined,
  intervalMs: number,
  nowMs = Date.now(),
): number {
  if (lastTimestamp == null || !Number.isFinite(intervalMs) || intervalMs <= 0) {
    return 0;
  }
  const lastMs =
    lastTimestamp instanceof Date
      ? lastTimestamp.getTime()
      : typeof lastTimestamp === "number"
        ? lastTimestamp
        : Date.parse(lastTimestamp);
  if (!Number.isFinite(lastMs)) {
    return 0;
  }
  const elapsedMs = nowMs - lastMs;
  if (elapsedMs < 0) {
    // Clock skew or future timestamp: fail closed for at most one interval.
    return intervalMs;
  }
  return elapsedMs < intervalMs ? intervalMs - elapsedMs : 0;
}
