/**
 * Phase 21/22A.2 — pure historical skill-improvement trend builder (no I/O).
 *
 * Derives per-skill evidence progression from persisted CareerAnalysis snapshots
 * (`createdAt`, `missingSkills`, `evidenceSnapshot`). Never fabricates history
 * from current state and requires at least 2 distinct measurements per skill.
 */

export type SkillEvidenceLevel =
  | "MISSING"
  | "DECLARED"
  | "ASSESSED"
  | "DEMONSTRATED"
  | "ASSESSED_AND_DEMONSTRATED";

export type TrendDirection = "IMPROVING" | "DECLINING" | "STABLE";

export type CareerAnalysisSnapshotInput = {
  id: string;
  createdAt: Date | string;
  missingSkills?: unknown;
  evidenceSnapshot?: unknown;
};

export type SkillMeasurementPoint = {
  analysisId: string;
  measuredAt: string;
  state: SkillEvidenceLevel;
  score: number;
};

export type SkillImprovementTrend = {
  skillName: string;
  previousState: SkillEvidenceLevel;
  currentState: SkillEvidenceLevel;
  previousScore: number;
  currentScore: number;
  delta: number;
  direction: TrendDirection;
  measurementCount: number;
  firstMeasuredAt: string;
  lastMeasuredAt: string;
  history: SkillMeasurementPoint[];
};

export type SkillImprovementHistoryResult = {
  skillImprovementHistoryAvailable: boolean;
  skillImprovementTrends: SkillImprovementTrend[];
};

const EVIDENCE_SCORE: Record<SkillEvidenceLevel, number> = {
  MISSING: 0,
  DECLARED: 1,
  ASSESSED: 2,
  DEMONSTRATED: 3,
  ASSESSED_AND_DEMONSTRATED: 4,
};

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function toIsoTimestamp(value: Date | string): string | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function extractSkillStates(snapshot: CareerAnalysisSnapshotInput): Map<string, { displayName: string; state: SkillEvidenceLevel }> {
  const result = new Map<string, { displayName: string; state: SkillEvidenceLevel }>();
  const evidence = snapshot.evidenceSnapshot && typeof snapshot.evidenceSnapshot === "object" && !Array.isArray(snapshot.evidenceSnapshot)
    ? (snapshot.evidenceSnapshot as Record<string, unknown>)
    : {};

  const missing = toStringArray(snapshot.missingSkills);
  const declared = toStringArray(evidence.declaredSkills);
  const assessed = toStringArray(evidence.assessedSkills);
  const demonstrated = toStringArray(evidence.demonstratedSkills);

  const assessedSet = new Set(assessed.map((s) => s.trim().toLowerCase()));
  const demonstratedSet = new Set(demonstrated.map((s) => s.trim().toLowerCase()));

  const record = (name: string, state: SkillEvidenceLevel) => {
    const key = name.trim().toLowerCase();
    if (!key) return;
    const existing = result.get(key);
    if (!existing || EVIDENCE_SCORE[state] > EVIDENCE_SCORE[existing.state]) {
      result.set(key, { displayName: name.trim(), state });
    }
  };

  for (const s of missing) record(s, "MISSING");
  for (const s of declared) record(s, "DECLARED");
  for (const s of assessed) {
    const key = s.trim().toLowerCase();
    record(s, demonstratedSet.has(key) ? "ASSESSED_AND_DEMONSTRATED" : "ASSESSED");
  }
  for (const s of demonstrated) {
    const key = s.trim().toLowerCase();
    record(s, assessedSet.has(key) ? "ASSESSED_AND_DEMONSTRATED" : "DEMONSTRATED");
  }

  return result;
}

/**
 * Compute per-skill historical trends from persisted CareerAnalysis snapshots.
 * Deduplicates by analysisId and skips snapshots with invalid timestamps.
 */
export function buildSkillImprovementHistory(
  snapshots: CareerAnalysisSnapshotInput[],
): SkillImprovementHistoryResult {
  if (!Array.isArray(snapshots) || snapshots.length < 2) {
    return { skillImprovementHistoryAvailable: false, skillImprovementTrends: [] };
  }

  // Deduplicate by analysisId and sort chronologically (oldest -> newest)
  const seenIds = new Set<string>();
  const validSnapshots: Array<{ snapshot: CareerAnalysisSnapshotInput; iso: string; ms: number }> = [];
  for (const snapshot of snapshots) {
    if (!snapshot?.id || seenIds.has(snapshot.id)) continue;
    const iso = toIsoTimestamp(snapshot.createdAt);
    if (!iso) continue;
    seenIds.add(snapshot.id);
    validSnapshots.push({ snapshot, iso, ms: new Date(iso).getTime() });
  }

  if (validSnapshots.length < 2) {
    return { skillImprovementHistoryAvailable: false, skillImprovementTrends: [] };
  }

  validSnapshots.sort((a, b) => a.ms - b.ms || a.snapshot.id.localeCompare(b.snapshot.id));

  const perSkill = new Map<string, { displayName: string; points: SkillMeasurementPoint[] }>();

  for (const { snapshot, iso } of validSnapshots) {
    const states = extractSkillStates(snapshot);
    for (const [key, { displayName, state }] of states) {
      const entry = perSkill.get(key) ?? { displayName, points: [] };
      entry.displayName = displayName;
      entry.points.push({
        analysisId: snapshot.id,
        measuredAt: iso,
        state,
        score: EVIDENCE_SCORE[state],
      });
      perSkill.set(key, entry);
    }
  }

  const trends: SkillImprovementTrend[] = [];
  for (const { displayName, points } of perSkill.values()) {
    if (points.length < 2) continue;
    const first = points[0];
    const last = points[points.length - 1];
    const delta = last.score - first.score;
    const direction: TrendDirection = delta > 0 ? "IMPROVING" : delta < 0 ? "DECLINING" : "STABLE";

    trends.push({
      skillName: displayName,
      previousState: first.state,
      currentState: last.state,
      previousScore: first.score,
      currentScore: last.score,
      delta,
      direction,
      measurementCount: points.length,
      firstMeasuredAt: first.measuredAt,
      lastMeasuredAt: last.measuredAt,
      history: points,
    });
  }

  // Sort: improving first, then declining, then stable; alphabetically within each group
  const order: Record<TrendDirection, number> = { IMPROVING: 0, DECLINING: 1, STABLE: 2 };
  trends.sort((a, b) => order[a.direction] - order[b.direction] || a.skillName.localeCompare(b.skillName));

  return {
    skillImprovementHistoryAvailable: trends.length > 0,
    skillImprovementTrends: trends,
  };
}
