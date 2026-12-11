import type { ProjectLearningGuide, ProjectLearningGuideCatalog } from "@/lib/project-learning-guide-types";

export type ProjectCatalogSource = {
  key: string;
  title: string;
  description: string;
  category: string;
  difficulty: string;
  estimatedHours: number;
  roles: Array<{ key: string; isPrimary: boolean }>;
  skills: string[];
  outcomes: string[];
  prerequisites: string[];
};

export class ProjectGuideCatalogError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProjectGuideCatalogError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function requireGuideShape(value: unknown, key: string): asserts value is ProjectLearningGuide {
  if (!isRecord(value)) throw new ProjectGuideCatalogError(`Guide ${key} must be an object.`);
  const guide = value as Record<string, unknown>;
  const wordCount = typeof guide.overview === "string" ? guide.overview.trim().split(/\s+/).filter(Boolean).length : 0;
  if (guide.schemaVersion !== 1 || guide.projectKey !== key || typeof guide.title !== "string" || !guide.title.trim()) {
    throw new ProjectGuideCatalogError(`Guide ${key} has invalid version or identity fields.`);
  }
  if (wordCount < 150 || wordCount > 250) throw new ProjectGuideCatalogError(`Guide ${key} overview must contain 150-250 words.`);
  if (!isStringArray(guide.learningObjectives) || guide.learningObjectives.length < 5 || guide.learningObjectives.length > 8) {
    throw new ProjectGuideCatalogError(`Guide ${key} must contain 5-8 learning objectives.`);
  }
  if (!Array.isArray(guide.implementationPhases) || guide.implementationPhases.length < 6 || guide.implementationPhases.length > 10) {
    throw new ProjectGuideCatalogError(`Guide ${key} must contain 6-10 implementation phases.`);
  }
  if (!Array.isArray(guide.assessmentRubric) || guide.assessmentRubric.reduce((total, item) => total + (isRecord(item) && typeof item.points === "number" ? item.points : 0), 0) !== 100) {
    throw new ProjectGuideCatalogError(`Guide ${key} rubric must total 100 points.`);
  }
  if (!isRecord(guide.problemStatement) || !isRecord(guide.prerequisites) || !isRecord(guide.technologyStack) || !isRecord(guide.placementGuidance) || !isRecord(guide.testingAndValidation)) {
    throw new ProjectGuideCatalogError(`Guide ${key} is missing a required section.`);
  }
  const phases = guide.implementationPhases as unknown[];
  if (phases.some((phase) => !isRecord(phase) || typeof phase.name !== "string" || typeof phase.description !== "string" || typeof phase.tasks !== "string" || !isStringArray(phase.skillsPracticed) || typeof phase.output !== "string" || typeof phase.completionCriteria !== "string")) {
    throw new ProjectGuideCatalogError(`Guide ${key} has an incomplete roadmap phase.`);
  }
  const placement = guide.placementGuidance as Record<string, unknown>;
  if (!isStringArray(placement.resumeBullets) || !isStringArray(placement.readmeSections) || !isStringArray(placement.interviewQuestions) || placement.interviewQuestions.length !== 5 || !isStringArray(placement.technicalDiscussionTopics) || placement.technicalDiscussionTopics.length !== 3) {
    throw new ProjectGuideCatalogError(`Guide ${key} has incomplete placement guidance.`);
  }
  if (!isStringArray(guide.extensionOpportunities) || guide.extensionOpportunities.length < 3) {
    throw new ProjectGuideCatalogError(`Guide ${key} needs at least three extension opportunities.`);
  }
}

export function validateProjectGuideCatalog(input: unknown, projects: ProjectCatalogSource[], roleKeys: Set<string>, skillKeys: Set<string>) {
  if (!isRecord(input) || input.schemaVersion !== 1 || !Array.isArray(input.guides)) {
    throw new ProjectGuideCatalogError("Learning guide catalog has an unsupported or malformed schema.");
  }
  const projectByKey = new Map<string, ProjectCatalogSource>();
  for (const project of projects) {
    if (!project.key || projectByKey.has(project.key)) throw new ProjectGuideCatalogError(`Duplicate or empty project key: ${project.key || "(empty)"}.`);
    projectByKey.set(project.key, project);
    for (const role of project.roles ?? []) if (!roleKeys.has(role.key)) throw new ProjectGuideCatalogError(`Project ${project.key} references unknown role ${role.key}.`);
    for (const skill of project.skills ?? []) if (!skillKeys.has(skill)) throw new ProjectGuideCatalogError(`Project ${project.key} references unknown skill ${skill}.`);
  }

  const guides = new Map<string, ProjectLearningGuide>();
  for (const rawGuide of input.guides) {
    if (!isRecord(rawGuide) || typeof rawGuide.projectKey !== "string") throw new ProjectGuideCatalogError("Every guide must include a projectKey.");
    const key = rawGuide.projectKey;
    if (guides.has(key)) throw new ProjectGuideCatalogError(`Duplicate guide key: ${key}.`);
    const project = projectByKey.get(key);
    if (!project) throw new ProjectGuideCatalogError(`Guide references missing project ${key}.`);
    requireGuideShape(rawGuide, key);
    if (rawGuide.title !== project.title || rawGuide.difficulty !== project.difficulty) {
      throw new ProjectGuideCatalogError(`Guide ${key} identity does not match its project catalog record.`);
    }
    if (!roleKeys.has(rawGuide.primaryRoleId)) throw new ProjectGuideCatalogError(`Guide ${key} references unknown role ${rawGuide.primaryRoleId}.`);
    if (!project.roles.some((role) => role.key === rawGuide.primaryRoleId)) throw new ProjectGuideCatalogError(`Guide ${key} primary role is not linked to its project.`);
    for (const mapping of rawGuide.skillMappings) {
      if (!skillKeys.has(mapping.skillId)) throw new ProjectGuideCatalogError(`Guide ${key} references unknown skill ${mapping.skillId}.`);
    }
    for (const tier of [rawGuide.prerequisites.mandatory, rawGuide.prerequisites.recommended]) {
      if (!Array.isArray(tier)) throw new ProjectGuideCatalogError(`Guide ${key} has malformed prerequisites.`);
      for (const prerequisite of tier) {
        if (!isRecord(prerequisite) || typeof prerequisite.skillId !== "string" || !skillKeys.has(prerequisite.skillId)) {
          throw new ProjectGuideCatalogError(`Guide ${key} has an unknown canonical prerequisite skill.`);
        }
      }
    }
    for (const section of Object.values(rawGuide.testingAndValidation)) {
      if (!isStringArray(section) || section.length === 0) throw new ProjectGuideCatalogError(`Guide ${key} has incomplete testing and validation guidance.`);
    }
    guides.set(key, rawGuide);
  }
  return { projectByKey, guides };
}
