/** Shape of the versioned local project learning-guide catalog (schemaVersion 1). */
export interface ProjectLearningGuide {
  schemaVersion: 1;
  projectKey: string;
  title: string;
  primaryRoleId: string;
  difficulty: "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
  overview: string;
  problemStatement: { context: string; problem: string; limitations: string; proposedSolution: string; benefits: string };
  learningObjectives: string[];
  prerequisites: {
    mandatory: Array<{ skillId: string; skillName: string }>;
    recommended: Array<{ skillId: string; skillName: string | undefined }>;
    optional: string[];
  };
  skillMappings: Array<{ skillId: string; skillName: string; whyNeeded: string; practiceLocation: string }>;
  technologyStack: { recommended: string[]; selectionGuidance: string };
  implementationPhases: Array<{ order: number; name: string; tasks: string; output: string; completionCriteria: string }>;
  deliverables: string[];
  assessmentRubric: Array<{ criterion: string; points: number; evidence: string }>;
  placementGuidance: { resumeBullets: string[]; readmeSections: string[]; interviewQuestions: string[] };
  qualityNotes: { sourceDescription: string; catalogOutcomes: string[]; estimatedHours: number; category: string };
}

export interface ProjectLearningGuideCatalog {
  schemaVersion: 1;
  generatedFrom: string;
  guides: ProjectLearningGuide[];
}
