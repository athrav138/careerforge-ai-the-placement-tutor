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
