export const READINESS_WEIGHTS = {
  career: 12,
  skills: 18,
  resume: 12,
  aptitude: 12,
  interview: 12,
  learning: 12,
  projects: 8,
} as const;

type MetricKey = keyof typeof READINESS_WEIGHTS;
type ScoredMetric = { score: number; available: boolean };
type ReadinessMetric = ScoredMetric & { explanation: string };

export function isForCurrentCareer(targetCareerId: string | null, recordCareerId: string | null): boolean {
  return targetCareerId !== null && recordCareerId === targetCareerId;
}

/** Renormalize the established dimension weights over measured evidence only. */
export function calculateWeightedReadiness(metrics: Record<MetricKey, ScoredMetric>): number {
  const keys = Object.keys(READINESS_WEIGHTS) as MetricKey[];
  const availableWeight = keys.reduce((total, key) => total + (metrics[key].available ? READINESS_WEIGHTS[key] : 0), 0);
  if (availableWeight === 0) return 0;
  const weightedScore = keys.reduce(
    (total, key) => total + (metrics[key].available ? metrics[key].score * READINESS_WEIGHTS[key] : 0),
    0,
  );
  return Math.max(0, Math.min(100, Math.round(weightedScore / availableWeight)));
}

export function calculateReadinessCoverage(metrics: Record<MetricKey, ScoredMetric>): number {
  const keys = Object.keys(READINESS_WEIGHTS) as MetricKey[];
  return keys.reduce((total, key) => total + (metrics[key].available ? READINESS_WEIGHTS[key] : 0), 0);
}

export function calculateCareerSkillCoverage(matchedSkillCount: number, missingSkillCount: number): number | null {
  const total = matchedSkillCount + missingSkillCount;
  if (total <= 0) return null;
  return Math.round((matchedSkillCount / total) * 100);
}

export function getReadinessCategory(score: number, coverage: number): string {
  if (coverage === 0) return "Not measured";
  if (coverage < 40) return "Early estimate";
  if (score < 40) return "Beginner";
  if (score < 60) return "Developing";
  if (score < 80) return "Intermediate";
  return "Placement ready";
}
