type LegacyRecommendation = {
  project: {
    requiredSkills?: string[];
    skillRelations?: { name: string }[];
    [key: string]: unknown;
  };
  [key: string]: unknown;
};

/** Supply safe view defaults for records read before progress columns existed. */
export function mapLegacyProjectRecommendation<T extends LegacyRecommendation>(recommendation: T) {
  const { requiredSkills: _requiredSkills, skillRelations, ...project } = recommendation.project;
  return {
    ...recommendation,
    status: "RECOMMENDED" as const,
    skillsDemonstrated: [] as string[],
    project: {
      ...project,
      careerRole: null,
      skillRelations: skillRelations ?? [],
    },
  };
}
