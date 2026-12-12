export function normalizeCareerAnalysisArrays<T extends {
  matchedSkills: string[] | null;
  missingSkills: string[] | null;
  recommendations: string[] | null;
}>(analysis: T) {
  return {
    ...analysis,
    matchedSkills: analysis.matchedSkills ?? [],
    missingSkills: analysis.missingSkills ?? [],
    recommendations: analysis.recommendations ?? [],
  };
}

export type CareerAnalysisScoreFields = {
  matchPercentage: number;
  evidenceMatchScore?: number | null;
  declaredSkillCoverage?: number | null;
  scoringVersion?: string | null;
};

/**
 * Declared-skill coverage for a persisted analysis. Rows written before the
 * evidence engine stored declared coverage in matchPercentage, so the
 * fallback is historically accurate for legacy rows.
 */
export function careerDeclaredSkillCoverage(analysis: CareerAnalysisScoreFields): number {
  return analysis.declaredSkillCoverage ?? analysis.matchPercentage;
}

/**
 * Evidence-match score for a persisted analysis, or null for legacy rows
 * whose matchPercentage meant declared coverage. Never reinterpret a legacy
 * row as an evidence score.
 */
export function careerEvidenceMatchScore(analysis: CareerAnalysisScoreFields): number | null {
  if (analysis.scoringVersion == null) return null;
  return analysis.evidenceMatchScore ?? analysis.declaredSkillCoverage ?? null;
}

/** Best available headline score with its semantic label for display. */
export function careerHeadlineScore(analysis: CareerAnalysisScoreFields): { score: number; basis: "evidence" | "declared-coverage" } {
  const evidence = careerEvidenceMatchScore(analysis);
  return evidence != null
    ? { score: evidence, basis: "evidence" }
    : { score: careerDeclaredSkillCoverage(analysis), basis: "declared-coverage" };
}
