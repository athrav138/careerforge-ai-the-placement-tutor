import "server-only";

import { prisma } from "@/lib/prisma";
import { calculateReadiness } from "@/lib/readiness";
import { careerHeadlineScore } from "@/lib/career-analysis-compat";
import { legacyProjectWithSkillsSelect } from "@/lib/projects";
import { isMissingSchemaError, warnLegacyFallback, withLegacySchemaFallback } from "@/lib/schema-compat";
import type {
  CanonicalSkillInput,
  DetailedResumeAnalysis,
  PersistedResumeAnalysisInput,
  ResumeTargetRoleInput,
  StudentResumeContext,
} from "@/lib/resume-analysis";

export const RESUME_ANALYSIS_SELECT = {
  id: true,
  resumeId: true,
  atsScore: true,
  sectionScore: true,
  matchedSkills: true,
  missingSkills: true,
  detectedSkills: true,
  keywords: true,
  recommendations: true,
  educationSummary: true,
  experienceSummary: true,
  projectSummary: true,
  createdAt: true,
  updatedAt: true,
} as const;

export const RESUME_LIST_SELECT = {
  id: true,
  fileName: true,
  fileType: true,
  fileSize: true,
  targetCareerId: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  targetCareer: {
    select: {
      id: true,
      title: true,
      domain: true,
    },
  },
  analysis: {
    select: RESUME_ANALYSIS_SELECT,
  },
} as const;

export const RESUME_DETAIL_SELECT = {
  ...RESUME_LIST_SELECT,
  studentProfileId: true,
  fileUrl: true,
  extractedText: true,
} as const;

export function normalizePersistedAnalysis<T extends PersistedResumeAnalysisInput>(analysis: T): T {
  return {
    ...analysis,
    matchedSkills: analysis.matchedSkills ?? [],
    missingSkills: analysis.missingSkills ?? [],
    detectedSkills: analysis.detectedSkills ?? [],
    keywords: analysis.keywords ?? [],
    recommendations: analysis.recommendations ?? [],
  };
}

export async function loadCanonicalSkillCatalog(): Promise<CanonicalSkillInput[]> {
  try {
    const skills = await prisma.skill.findMany({
      select: { id: true, name: true, category: true, aliases: true },
      orderBy: { name: "asc" },
    });
    return skills.map((skill) => ({
      id: skill.id,
      name: skill.name,
      category: skill.category,
      aliases: skill.aliases ?? [],
    }));
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    warnLegacyFallback("resume/skill-catalog", error);
    const skills = await prisma.skill.findMany({
      select: { id: true, name: true, category: true },
      orderBy: { name: "asc" },
    });
    return skills.map((skill) => ({
      id: skill.id,
      name: skill.name,
      category: skill.category,
      aliases: [],
    }));
  }
}

export async function loadCanonicalRole(careerRoleId: string): Promise<ResumeTargetRoleInput | null> {
  try {
    const role = await prisma.careerRole.findUnique({
      where: { id: careerRoleId },
      select: {
        id: true,
        title: true,
        domain: true,
        roleSkills: {
          select: { skill: { select: { name: true } } },
          orderBy: { skill: { name: "asc" } },
        },
        skillRelations: {
          select: { name: true },
          orderBy: { name: "asc" },
        },
      },
    });
    if (!role) return null;
    const requiredSkills = role.roleSkills.length
      ? role.roleSkills.map((item) => item.skill.name)
      : role.skillRelations.map((skill) => skill.name);
    return {
      id: role.id,
      title: role.title,
      domain: role.domain,
      requiredSkills,
    };
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    warnLegacyFallback("resume/career-role", error);
    const role = await prisma.careerRole.findUnique({
      where: { id: careerRoleId },
      select: {
        id: true,
        title: true,
        domain: true,
        skillRelations: {
          select: { name: true },
          orderBy: { name: "asc" },
        },
      },
    });
    if (!role) return null;
    return {
      id: role.id,
      title: role.title,
      domain: role.domain,
      requiredSkills: role.skillRelations.map((skill) => skill.name),
    };
  }
}

export async function loadStudentResumeContext(studentProfileId: string): Promise<StudentResumeContext> {
  const [declared, performances] = await Promise.all([
    prisma.studentSkill.findMany({
      where: { studentProfileId },
      select: { skill: { select: { name: true } } },
    }),
    prisma.skillPerformance.findMany({
      where: { studentProfileId },
      select: {
        accuracy: true,
        classification: true,
        skill: { select: { name: true } },
      },
    }),
  ]);

  return {
    declaredSkills: declared.map((item) => item.skill.name),
    assessedSkills: performances.map((item) => ({
      name: item.skill.name,
      accuracy: item.accuracy,
      classification: item.classification,
    })),
  };
}

export type CareerForgeResumeIntegration = {
  readiness: {
    overallScore: number;
    overallScoreAvailable: boolean;
    resumeDimensionWeight: number;
    resumeMetric: {
      score: number;
      available: boolean;
      explanation: string;
    };
  };
  careerFit: {
    profileTargetRoleId: string | null;
    profileTargetRoleTitle: string | null;
    latestCareerAnalysisMatch: number | null;
    careerAnalysisNote: string;
  };
  skillGap: {
    unassessedResumeSkills: string[];
    missingRoleSkills: string[];
    href: string;
  };
  roadmap: {
    hasRoadmapForTarget: boolean;
    roadmapTitle: string | null;
    canSyncMissingSkills: boolean;
    learningResources: Array<{ title: string; provider: string | null; url: string; type: string }>;
    href: string;
  };
  projects: {
    recommendedProjects: Array<{
      id: string;
      title: string;
      difficulty: string;
      domain: string;
      matchedMissingSkills: string[];
    }>;
    href: string;
  };
};

export async function buildCareerForgeResumeIntegration(
  studentProfileId: string,
  analysis: DetailedResumeAnalysis,
): Promise<CareerForgeResumeIntegration> {
  const profile = await prisma.studentProfile.findUnique({
    where: { id: studentProfileId },
    select: {
      targetCareerId: true,
      targetCareer: { select: { id: true, title: true } },
    },
  });

  const targetCareerId = analysis.roleMatch?.targetRoleId ?? profile?.targetCareerId ?? null;
  const missingSkillSet = new Set(
    analysis.skillsAnalysis.missingRoleSkills.map((skill) => skill.toLowerCase()),
  );

  const [readiness, latestCareerAnalysis, roadmap, candidateProjects, learningResources] = await Promise.all([
    calculateReadiness(studentProfileId),
    profile?.targetCareerId
      ? prisma.careerAnalysis.findFirst({
          where: { studentProfileId, careerRoleId: profile.targetCareerId },
          orderBy: { createdAt: "desc" },
          select: { matchPercentage: true, evidenceMatchScore: true, declaredSkillCoverage: true, scoringVersion: true, careerRole: { select: { title: true } } },
        })
      : Promise.resolve(null),
    targetCareerId
      ? prisma.learningRoadmap.findFirst({
          where: { studentProfileId, careerRoleId: targetCareerId },
          orderBy: { updatedAt: "desc" },
          select: { id: true, title: true },
        })
      : Promise.resolve(null),
    withLegacySchemaFallback(
      () => prisma.project.findMany({
        where: targetCareerId
          ? { OR: [{ careerRoleId: targetCareerId }, { careerRoleId: null }] }
          : undefined,
        select: legacyProjectWithSkillsSelect,
        take: 15,
        orderBy: { createdAt: "desc" },
      }),
      [],
      "resume/project-recommendations",
    ),
    missingSkillSet.size > 0
      ? withLegacySchemaFallback(
          () => prisma.learningResource.findMany({
            where: {
              skills: {
                some: {
                  name: { in: analysis.skillsAnalysis.missingRoleSkills, mode: "insensitive" },
                },
              },
            },
            select: { title: true, provider: true, url: true, type: true },
            take: 4,
          }),
          [],
          "resume/learning-resources",
        )
      : Promise.resolve([]),
  ]);

  const matchedProjects = candidateProjects
    .map((project) => {
      const skillNames = [
        ...project.skillRelations.map((skill) => skill.name),
        ...(project.technologies ?? []),
      ];
      const matchedMissing = [...new Set(
        skillNames.filter((name) => missingSkillSet.has(name.toLowerCase())),
      )];
      return {
        id: project.id,
        title: project.title,
        difficulty: project.difficulty,
        domain: project.domain,
        matchedMissingSkills: matchedMissing,
      };
    })
    .sort((a, b) => b.matchedMissingSkills.length - a.matchedMissingSkills.length)
    .slice(0, 3);

  const unassessedResumeSkills = analysis.skillsAnalysis.detectedSkills
    .filter((skill) => !skill.assessedInCareerForge)
    .map((skill) => skill.name)
    .slice(0, 8);

  return {
    readiness: {
      overallScore: readiness.overallScore,
      overallScoreAvailable: readiness.overallScoreAvailable,
      resumeDimensionWeight: 12,
      resumeMetric: readiness.metrics.resume,
    },
    careerFit: {
      profileTargetRoleId: profile?.targetCareer?.id ?? null,
      profileTargetRoleTitle: profile?.targetCareer?.title ?? null,
      latestCareerAnalysisMatch: latestCareerAnalysis ? careerHeadlineScore(latestCareerAnalysis).score : null,
      careerAnalysisNote: latestCareerAnalysis
        ? `Your CareerFit ${careerHeadlineScore(latestCareerAnalysis).basis === "evidence" ? "evidence match" : "profile alignment"} for ${latestCareerAnalysis.careerRole.title} is ${careerHeadlineScore(latestCareerAnalysis).score}%, which is separate from your resume ATS score.`
        : "Run a CareerFit analysis to compare your full profile against target roles.",
    },
    skillGap: {
      unassessedResumeSkills,
      missingRoleSkills: analysis.skillsAnalysis.missingRoleSkills,
      href: "/dashboard/skills",
    },
    roadmap: {
      hasRoadmapForTarget: Boolean(roadmap),
      roadmapTitle: roadmap?.title ?? null,
      canSyncMissingSkills: Boolean(roadmap && analysis.skillsAnalysis.missingRoleSkills.length > 0),
      learningResources,
      href: "/dashboard/roadmap",
    },
    projects: {
      recommendedProjects: matchedProjects,
      href: "/dashboard/projects",
    },
  };
}
