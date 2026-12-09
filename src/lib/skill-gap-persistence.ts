import type { SkillAnalysisRow } from "@/lib/skill-gap-analysis";

export function isLatestSkillGapAnalysis(requestedAnalysisId: string, latestAnalysisId: string | null) {
  return latestAnalysisId === requestedAnalysisId;
}

export type SkillGapPersistenceStatus = "PERSISTED" | "STALE_ANALYSIS" | "UNAVAILABLE";

export async function persistOnlyLatestSkillGapAnalysis(input: {
  requestedAnalysisId: string;
  withProfileLock: <T>(work: () => Promise<T>) => Promise<T | null>;
  getLatestAnalysisId: () => Promise<string | null>;
  persist: () => Promise<void>;
}): Promise<SkillGapPersistenceStatus> {
  const status = await input.withProfileLock(async () => {
    if (!isLatestSkillGapAnalysis(input.requestedAnalysisId, await input.getLatestAnalysisId())) {
      return "STALE_ANALYSIS" as const;
    }
    await input.persist();
    return "PERSISTED" as const;
  });
  return status ?? "UNAVAILABLE";
}

export function legacySkillGapValues(skill: Pick<SkillAnalysisRow, "proficiency" | "requiredProficiency" | "severity" | "priority">) {
  return {
    currentLevel: skill.proficiency ?? "UNASSESSED",
    requiredLevel: skill.requiredProficiency ?? "UNVERIFIED",
    gapLevel: skill.severity,
    priority: skill.priority,
  };
}

export function buildLegacySkillGapRows(skills: SkillAnalysisRow[]) {
  const uniqueRequired = new Map(skills.filter((skill) => skill.required).map((skill) => [skill.skillId, skill]));
  return [...uniqueRequired.values()].map((skill) => ({ skillId: skill.skillId, ...legacySkillGapValues(skill) }));
}
