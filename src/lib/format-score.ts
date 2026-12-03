/** Format a score or percentage consistently as a bounded value with two decimals. */
export function formatScore(value: number): string {
  if (!Number.isFinite(value)) return "0.00";
  return Math.max(0, Math.min(100, value)).toFixed(2);
}
