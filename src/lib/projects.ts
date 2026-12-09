import "server-only";

import { prisma } from "@/lib/prisma";
import { careerRelevanceScore, difficultyScore } from "@/lib/project-ranking";
import { resolveSkills } from "@/lib/skill-resolver";
import { isMissingSchemaError, warnLegacyFallback } from "@/lib/schema-compat";
import { mapLegacyProjectRecommendation } from "@/lib/project-recommendation-compat";

const RECOMMENDATION_STATUSES = ["RECOMMENDED", "IN_PROGRESS", "COMPLETED"] as const;

// These are the Project columns present in the live legacy production schema.
export const legacyProjectSelect = {
  id: true,
  title: true,
  description: true,
  difficulty: true,
  domain: true,
  technologies: true,
  requiredSkills: true,
  estimatedDuration: true,
  careerRoleId: true,
  createdAt: true,
  updatedAt: true,
} as const;

export const legacyProjectWithSkillsSelect = {
  ...legacyProjectSelect,
  careerRole: { select: { title: true } },
  skillRelations: { select: { name: true } },
} as const;

export type ProjectRecommendationStatus = (typeof RECOMMENDATION_STATUSES)[number];

type ProjectEvidence = {
  careerGaps: Set<string>;
  aptitudeGaps: Set<string>;
  resumeGaps: Set<string>;
  roadmapProjectSkills: Set<string>;
  knownSkills: Set<string>;
  targetCareerId: string | null;
};

function normalize(value: string) {
  return value.trim().toLowerCase();
}

function overlap(requiredSkills: string[], evidence: Set<string>) {
  return requiredSkills.filter((skill) => evidence.has(normalize(skill)));
}

function buildReason(
  project: { title: string; careerRole: { title: string } | null; projectRoles?: { careerRole: { title: string } }[] },
  skillNames: string[],
  evidence: ProjectEvidence,
) {
  const covered = [
    ...overlap(skillNames, evidence.careerGaps),
    ...overlap(skillNames, evidence.aptitudeGaps),
    ...overlap(skillNames, evidence.resumeGaps),
  ];
  const skills = [...new Set(covered)];
  const sourceLabels = [
    overlap(skillNames, evidence.careerGaps).length ? "career analysis" : null,
    overlap(skillNames, evidence.aptitudeGaps).length ? "aptitude performance" : null,
    overlap(skillNames, evidence.resumeGaps).length ? "resume analysis" : null,
    overlap(skillNames, evidence.roadmapProjectSkills).length ? "roadmap project tasks" : null,
  ].filter(Boolean);
  const roleTitle =
    project.projectRoles?.find((link) => link.careerRole)?.careerRole.title ??
    project.careerRole?.title ??
    "your target path";

  if (skills.length) {
    return `Recommended for ${roleTitle} because it addresses ${skills.join(", ")} gaps identified from ${sourceLabels.join(", ")}.`;
  }
  return `Recommended for ${roleTitle} because its technologies and scope align with your current placement preparation.`;
}

async function loadEvidence(studentProfileId: string): Promise<ProjectEvidence> {
  const profile = await prisma.studentProfile.findUnique({
    where: { id: studentProfileId },
    select: {
      targetCareerId: true,
      studentSkills: { select: { skill: { select: { name: true } } } },
      skillPerformances: {
        where: { classification: { in: ["CRITICAL", "WEAK", "DEVELOPING"] } },
        select: { skill: { select: { name: true } } },
      },
    },
  });

  if (!profile) throw new Error("Student profile not found.");
  const [careerAnalysis, latestResume, activeRoadmap] = await Promise.all([
    prisma.careerAnalysis.findFirst({
      where: { studentProfileId, careerRoleId: profile.targetCareerId ?? "" },
      orderBy: { createdAt: "desc" },
      select: { missingSkills: true },
    }),
    prisma.resume.findFirst({
      where: { studentProfileId, targetCareerId: profile.targetCareerId ?? "", status: "ANALYZED" },
      orderBy: { createdAt: "desc" },
      select: { analysis: { select: { missingSkills: true } } },
    }),
    prisma.learningRoadmap.findFirst({
      where: { studentProfileId, careerRoleId: profile.targetCareerId ?? "" },
      orderBy: { updatedAt: "desc" },
      select: { tasks: { where: { category: "PROJECT" }, select: { title: true } } },
    }),
  ]);

  const projectTaskText = activeRoadmap?.tasks.map((task) => normalize(task.title)).join(" ") ?? "";
  const knownSkills = new Set(profile.studentSkills.map(({ skill }) => normalize(skill.name)));
  const careerGaps = new Set((careerAnalysis?.missingSkills ?? []).map(normalize));
  const aptitudeGaps = new Set(profile.skillPerformances.map(({ skill }) => normalize(skill.name)));
  const resumeGaps = new Set((latestResume?.analysis?.missingSkills ?? []).map(normalize));
  const roadmapProjectSkills = new Set([...careerGaps, ...aptitudeGaps, ...resumeGaps].filter((skill) => projectTaskText.includes(skill)));

  return { careerGaps, aptitudeGaps, resumeGaps, roadmapProjectSkills, knownSkills, targetCareerId: profile.targetCareerId };
}

function rankProject(
  project: {
    careerRoleId: string | null;
    difficulty: string;
    projectRoles?: { careerRoleId: string; isPrimary: boolean }[];
  },
  skillNames: string[],
  evidence: ProjectEvidence,
) {
  const careerRelevance = careerRelevanceScore(project, evidence.targetCareerId);
  const required = skillNames.map(normalize);
  const denominator = Math.max(1, required.length);
  const careerCoverage = (overlap(required, evidence.careerGaps).length / denominator) * 25;
  const aptitudeCoverage = (overlap(required, evidence.aptitudeGaps).length / denominator) * 20;
  const resumeCoverage = (overlap(required, evidence.resumeGaps).length / denominator) * 15;
  const roadmapAlignment = (overlap(required, evidence.roadmapProjectSkills).length / denominator) * 10;
  const knownRatio = overlap(required, evidence.knownSkills).length / denominator;
  return Math.round(careerRelevance + careerCoverage + aptitudeCoverage + resumeCoverage + roadmapAlignment + difficultyScore(project.difficulty, knownRatio));
}

export async function refreshProjectRecommendations(studentProfileId: string) {
  const evidence = await loadEvidence(studentProfileId);
  // ProjectRole is a KB-migration table — on databases without it, fall back
  // to the legacy single-careerRoleId filter and include set.
  let projects;
  try {
    projects = await prisma.project.findMany({
      where: evidence.targetCareerId ? { OR: [{ careerRoleId: evidence.targetCareerId }, { careerRoleId: null }, { projectRoles: { some: { careerRoleId: evidence.targetCareerId } } }] } : {},
      select: {
        ...legacyProjectSelect,
        careerRole: { select: { title: true } },
        projectRoles: { select: { careerRoleId: true, isPrimary: true, careerRole: { select: { title: true } } } },
        skillRelations: { select: { name: true } },
      },
    });
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    warnLegacyFallback("projects/recommendations", error);
    const legacyWhere = evidence.targetCareerId ? { OR: [{ careerRoleId: evidence.targetCareerId }, { careerRoleId: null }] } : {};
    try {
      projects = await prisma.project.findMany({ where: legacyWhere, select: legacyProjectWithSkillsSelect });
    } catch (legacyError) {
      if (!isMissingSchemaError(legacyError)) throw legacyError;
      warnLegacyFallback("projects/recommendations base schema", legacyError);
      const baseProjects = await prisma.project.findMany({
        where: legacyWhere,
        select: { ...legacyProjectSelect, careerRole: { select: { title: true } } },
      });
      projects = baseProjects.map((project) => ({ ...project, skillRelations: [] }));
    }
  }

  // Canonical skill names come from the project↔skill relation. Legacy rows
  // that only have requiredSkills refs fall back through the shared resolver
  // (ids, canonical names, aliases), then to the raw string for old name lists.
  const unresolvedRefs = projects
    .filter((project) => project.skillRelations.length === 0)
    .flatMap((project) => project.requiredSkills);
  let resolvedRefs: ({ id: string; name: string; category: string } | null)[];
  try {
    resolvedRefs = await resolveSkills(unresolvedRefs);
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    warnLegacyFallback("projects/skill-resolve", error);
    resolvedRefs = unresolvedRefs.map(() => null);
  }
  let refCursor = 0;
  const skillNamesByProject = new Map<string, string[]>(
    projects.map((project) => {
      if (project.skillRelations.length > 0) {
        return [project.id, project.skillRelations.map((skill) => skill.name)] as const;
      }
      const names = project.requiredSkills.map((ref) => {
        const resolved = resolvedRefs[refCursor++];
        return resolved?.name ?? ref;
      });
      return [project.id, names] as const;
    }),
  );

  const recommendations = await prisma.$transaction(
    projects.map((project) => {
      const skillNames = skillNamesByProject.get(project.id) ?? [];
      const relevanceScore = rankProject(project, skillNames, evidence);
      const reason = buildReason(project, skillNames, evidence);
      return prisma.projectRecommendation.upsert({
        where: { studentProfileId_projectId: { studentProfileId, projectId: project.id } },
        create: { studentProfileId, projectId: project.id, relevanceScore, reason },
        update: { relevanceScore, reason },
        select: {
          id: true,
          relevanceScore: true,
          reason: true,
          createdAt: true,
          status: true,
          skillsDemonstrated: true,
          project: { select: legacyProjectWithSkillsSelect },
        },
      });
    })
  );

  return recommendations.sort((a, b) => b.relevanceScore - a.relevanceScore);
}

export async function getProjectRecommendations(studentProfileId: string) {
  try {
    const recommendations = await prisma.projectRecommendation.findMany({
      where: { studentProfileId },
      orderBy: [{ relevanceScore: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        relevanceScore: true,
        reason: true,
        createdAt: true,
        status: true,
        skillsDemonstrated: true,
        project: {
          select: legacyProjectWithSkillsSelect,
        },
      },
    });
    return { recommendations, schemaCompatibility: "current" as const };
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    warnLegacyFallback("projects/recommendations read", error);

    try {
      const recommendations = await prisma.projectRecommendation.findMany({
        where: { studentProfileId },
        orderBy: [{ relevanceScore: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          relevanceScore: true,
          reason: true,
          createdAt: true,
          project: {
            select: {
              ...legacyProjectSelect,
              skillRelations: { select: { name: true } },
            },
          },
        },
      });
      return {
        recommendations: recommendations.map(mapLegacyProjectRecommendation),
        schemaCompatibility: "legacy-read-only" as const,
      };
    } catch (legacyError) {
      if (!isMissingSchemaError(legacyError)) throw legacyError;
      warnLegacyFallback("projects/recommendations base schema", legacyError);
      const recommendations = await prisma.projectRecommendation.findMany({
        where: { studentProfileId },
        orderBy: [{ relevanceScore: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          relevanceScore: true,
          reason: true,
          createdAt: true,
          project: {
            select: {
              ...legacyProjectSelect,
            },
          },
        },
      });
      return {
        recommendations: recommendations.map((recommendation) =>
          mapLegacyProjectRecommendation({
            ...recommendation,
            project: { ...recommendation.project, skillRelations: [] },
          }),
        ),
        schemaCompatibility: "legacy-read-only" as const,
      };
    }
  }
}

export function isProjectRecommendationStatus(value: unknown): value is ProjectRecommendationStatus {
  return typeof value === "string" && RECOMMENDATION_STATUSES.includes(value as ProjectRecommendationStatus);
}
