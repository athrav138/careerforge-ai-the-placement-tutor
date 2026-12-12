import "server-only";

import { prisma } from "@/lib/prisma";
import { getCurrentSkillGapAnalysis } from "@/lib/skill-gap-service";
import { normalizeDeclaredSkillLevel } from "@/lib/profile-skills";
import { isMissingSchemaError, warnLegacyFallback, withLegacySchemaFallback } from "@/lib/schema-compat";
import {
  analyzeProfileQuality,
  type ProfileOptimizerDeclaredSkill,
  type ProfileOptimizerProject,
  type ProfileOptimizerRoleSkill,
  type ProfileQualityInput,
  type ProfileQualityReport,
} from "@/lib/profile-quality-analysis";

type BaseProfile = {
  id: string;
  targetCareerId: string | null;
  targetCareer: { id: string; title: string } | null;
  careerGoal: string | null;
  targetDomain: string | null;
  preferredDomain: string | null;
  preferredJobType: string | null;
  degree: string | null;
  branch: string | null;
  graduationYear: number | null;
  programmingLanguages: string | null;
  frameworks: string | null;
  databases: string | null;
  tools: string | null;
  certifications: string | null;
  projects: string | null;
  experience: string | null;
  portfolioVisibility: string;
  professionalHeadline?: string | null;
  professionalSummary?: string | null;
};

const PROFILE_SELECT = {
  id: true,
  targetCareerId: true,
  targetCareer: { select: { id: true, title: true } },
  careerGoal: true,
  targetDomain: true,
  preferredDomain: true,
  preferredJobType: true,
  degree: true,
  branch: true,
  graduationYear: true,
  programmingLanguages: true,
  frameworks: true,
  databases: true,
  tools: true,
  certifications: true,
  projects: true,
  experience: true,
  portfolioVisibility: true,
  professionalHeadline: true,
  professionalSummary: true,
} as const;

const PROFILE_SELECT_WITHOUT_PORTFOLIO_FIELDS = {
  id: true,
  targetCareerId: true,
  targetCareer: { select: { id: true, title: true } },
  careerGoal: true,
  targetDomain: true,
  preferredDomain: true,
  preferredJobType: true,
  degree: true,
  branch: true,
  graduationYear: true,
  programmingLanguages: true,
  frameworks: true,
  databases: true,
  tools: true,
  certifications: true,
  projects: true,
  experience: true,
  portfolioVisibility: true,
} as const;

async function loadBaseProfile(studentProfileId: string) {
  try {
    return await prisma.studentProfile.findUnique({
      where: { id: studentProfileId },
      select: PROFILE_SELECT,
    }) as BaseProfile | null;
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    warnLegacyFallback("profile-optimizer-profile", error);
    return prisma.studentProfile.findUnique({
      where: { id: studentProfileId },
      select: PROFILE_SELECT_WITHOUT_PORTFOLIO_FIELDS,
    }) as Promise<BaseProfile | null>;
  }
}

async function loadStudentSkills(studentProfileId: string) {
  return prisma.studentSkill.findMany({
    where: { studentProfileId },
    orderBy: { createdAt: "asc" },
    select: {
      level: true,
      skill: {
        select: {
          id: true,
          name: true,
          category: true,
        },
      },
    },
  });
}

async function loadSkillPerformances(studentProfileId: string) {
  return prisma.skillPerformance.findMany({
    where: { studentProfileId },
    select: {
      accuracy: true,
      skill: { select: { id: true, name: true } },
    },
  });
}

async function loadPortfolioProfile(studentProfileId: string) {
  return withLegacySchemaFallback(
    () => prisma.studentProfile.findUnique({
      where: { id: studentProfileId },
      select: {
        professionalHeadline: true,
        professionalSummary: true,
      },
    }),
    null,
    "profile-optimizer-portfolio-fields",
  );
}

async function loadPortfolioProjects(studentProfileId: string) {
  return withLegacySchemaFallback(
    () => prisma.portfolioProject.findMany({
      where: { studentProfileId },
      orderBy: [{ featured: "desc" }, { position: "asc" }, { updatedAt: "desc" }],
      take: 20,
      select: {
        id: true,
        title: true,
        description: true,
        problemStatement: true,
        proposedSolution: true,
        technologies: true,
        skillsDemonstrated: true,
        contribution: true,
        status: true,
        featured: true,
        isPublic: true,
        repositoryUrl: true,
        demoUrl: true,
        outcomes: true,
        learningOutcomes: true,
        completedAt: true,
      },
    }),
    null,
    "profile-optimizer-portfolio-projects",
  );
}

async function loadPortfolioSkills(studentProfileId: string) {
  return withLegacySchemaFallback(
    () => prisma.portfolioSkill.findMany({
      where: { studentProfileId },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: {
        skillId: true,
        skill: { select: { id: true, name: true } },
      },
    }),
    null,
    "profile-optimizer-portfolio-skills",
  );
}

async function loadResumes(studentProfileId: string) {
  const resumes = await prisma.resume.findMany({
    where: { studentProfileId },
    orderBy: { createdAt: "desc" },
    take: 5,
    select: {
      id: true,
      fileName: true,
      status: true,
      createdAt: true,
      analysis: {
        select: {
          atsScore: true,
          sectionScore: true,
          detectedSkills: true,
          matchedSkills: true,
          missingSkills: true,
          createdAt: true,
        },
      },
    },
  });
  const analyzed = resumes.find((resume) => resume.analysis);
  const selected = analyzed ?? resumes[0] ?? null;
  if (!selected) return null;
  return {
    id: selected.id,
    fileName: selected.fileName,
    status: selected.status,
    analyzed: Boolean(selected.analysis),
    atsScore: selected.analysis?.atsScore ?? null,
    sectionScore: selected.analysis?.sectionScore ?? null,
    detectedSkills: selected.analysis?.detectedSkills ?? [],
    matchedSkills: selected.analysis?.matchedSkills ?? [],
    missingSkills: selected.analysis?.missingSkills ?? [],
    analyzedAt: selected.analysis?.createdAt?.toISOString() ?? null,
  };
}

async function loadLinkedIn(studentProfileId: string) {
  const profile = await prisma.linkedInProfile.findUnique({
    where: { studentProfileId },
    select: {
      headline: true,
      about: true,
      lastSyncedAt: true,
      skills: {
        select: { skill: { select: { name: true } } },
        take: 100,
      },
      experience: { select: { id: true }, take: 100 },
      education: { select: { id: true }, take: 100 },
    },
  });
  if (!profile) return null;
  return {
    headline: profile.headline,
    about: profile.about,
    skills: profile.skills.map((item) => item.skill.name),
    experienceCount: profile.experience.length,
    educationCount: profile.education.length,
    lastSyncedAt: profile.lastSyncedAt?.toISOString() ?? null,
  };
}

async function loadGitHub(studentProfileId: string) {
  const select = {
    username: true,
    lastSyncedAt: true,
    repositories: {
      where: { isPublic: true },
      select: { hasReadme: true },
      take: 200,
    },
    skillEvidence: {
      select: { skill: { select: { name: true } } },
      take: 100,
    },
  } as const;

  let connection: {
    username: string;
    lastSyncedAt: Date | null;
    repositories: { hasReadme: boolean }[];
    skillEvidence: { skill: { name: string } }[];
  } | null;
  try {
    connection = await prisma.gitHubConnection.findUnique({
      where: { studentProfileId },
      select: {
        ...select,
        repositories: {
          where: { isPublic: true, isArchived: false, isFork: false },
          select: { hasReadme: true },
          take: 200,
        },
      },
    });
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    warnLegacyFallback("profile-optimizer-github", error);
    connection = await prisma.gitHubConnection.findUnique({
      where: { studentProfileId },
      select,
    });
  }
  if (!connection) return null;
  return {
    username: connection.username,
    publicRepositoryCount: connection.repositories.length,
    repositoriesWithReadme: connection.repositories.filter((repo) => repo.hasReadme).length,
    skillEvidenceCount: connection.skillEvidence.length,
    skillNames: connection.skillEvidence.map((item) => item.skill.name),
    lastSyncedAt: connection.lastSyncedAt?.toISOString() ?? null,
  };
}

async function loadCompletedProjectRecommendations(studentProfileId: string) {
  const recommendations = await prisma.projectRecommendation.findMany({
    where: { studentProfileId, status: "COMPLETED" },
    orderBy: [{ completedAt: "desc" }, { createdAt: "desc" }],
    take: 20,
    select: {
      projectId: true,
      summary: true,
      skillsDemonstrated: true,
      completedAt: true,
    },
  });
  const projectIds = [...new Set(recommendations.map((item) => item.projectId))];
  const projects = projectIds.length
    ? await prisma.project.findMany({
        where: { id: { in: projectIds } },
        select: { id: true, title: true },
      })
    : [];
  const titles = new Map(projects.map((project) => [project.id, project.title]));
  return recommendations.map((item) => ({
    title: titles.get(item.projectId) ?? "Completed project",
    summary: item.summary,
    skillsDemonstrated: item.skillsDemonstrated,
    completedAt: item.completedAt?.toISOString() ?? null,
  }));
}

async function loadCareerAnalysis(studentProfileId: string, careerAnalysisId: string | null, targetCareerId: string | null) {
  if (careerAnalysisId) {
    const analysis = await prisma.careerAnalysis.findUnique({
      where: { id: careerAnalysisId },
      select: {
        matchPercentage: true,
        evidenceMatchScore: true,
        declaredSkillCoverage: true,
        scoringVersion: true,
        matchedSkills: true,
        missingSkills: true,
        createdAt: true,
      },
    });
    if (analysis) {
      return {
        matchPercentage: analysis.matchPercentage,
        evidenceMatchScore: analysis.evidenceMatchScore,
        declaredSkillCoverage: analysis.declaredSkillCoverage,
        scoringVersion: analysis.scoringVersion,
        matchedSkills: analysis.matchedSkills ?? [],
        missingSkills: analysis.missingSkills ?? [],
        analyzedAt: analysis.createdAt.toISOString(),
      };
    }
  }
  if (!targetCareerId) return null;
  const analysis = await prisma.careerAnalysis.findFirst({
    where: { studentProfileId, careerRoleId: targetCareerId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      matchPercentage: true,
      evidenceMatchScore: true,
      declaredSkillCoverage: true,
      scoringVersion: true,
      matchedSkills: true,
      missingSkills: true,
      createdAt: true,
    },
  });
  return analysis
    ? {
        matchPercentage: analysis.matchPercentage,
        evidenceMatchScore: analysis.evidenceMatchScore,
        declaredSkillCoverage: analysis.declaredSkillCoverage,
        scoringVersion: analysis.scoringVersion,
        matchedSkills: analysis.matchedSkills ?? [],
        missingSkills: analysis.missingSkills ?? [],
        analyzedAt: analysis.createdAt.toISOString(),
      }
    : null;
}

function toPortfolioProject(project: {
  id: string;
  title: string;
  description: string | null;
  problemStatement: string | null;
  proposedSolution: string | null;
  technologies: string[];
  skillsDemonstrated: string[];
  contribution: string | null;
  status: string;
  featured: boolean;
  isPublic: boolean;
  repositoryUrl: string | null;
  demoUrl: string | null;
  outcomes: string[];
  learningOutcomes: string[];
  completedAt: Date | null;
}): ProfileOptimizerProject {
  return {
    id: project.id,
    title: project.title,
    description: project.description,
    problemStatement: project.problemStatement,
    proposedSolution: project.proposedSolution,
    technologies: project.technologies,
    skillsDemonstrated: project.skillsDemonstrated,
    contribution: project.contribution,
    status: project.status,
    featured: project.featured,
    isPublic: project.isPublic,
    repositoryUrl: project.repositoryUrl,
    demoUrl: project.demoUrl,
    outcomes: project.outcomes,
    learningOutcomes: project.learningOutcomes,
    completedAt: project.completedAt?.toISOString() ?? null,
  };
}

export async function loadProfileOptimizerContext(studentProfileId: string): Promise<ProfileQualityInput | null> {
  const profile = await loadBaseProfile(studentProfileId);
  if (!profile) return null;

  const [
    studentSkills,
    skillPerformances,
    skillGap,
    portfolioProfile,
    portfolioProjects,
    portfolioSkills,
    resume,
    linkedin,
    github,
    completedRecommendations,
  ] = await Promise.all([
    loadStudentSkills(studentProfileId),
    loadSkillPerformances(studentProfileId),
    getCurrentSkillGapAnalysis(studentProfileId).catch((error) => {
      if (isMissingSchemaError(error)) {
        warnLegacyFallback("profile-optimizer-skill-gap", error);
        return null;
      }
      throw error;
    }),
    loadPortfolioProfile(studentProfileId),
    loadPortfolioProjects(studentProfileId),
    loadPortfolioSkills(studentProfileId),
    loadResumes(studentProfileId),
    loadLinkedIn(studentProfileId),
    loadGitHub(studentProfileId),
    loadCompletedProjectRecommendations(studentProfileId),
  ]);

  const careerAnalysisData = await loadCareerAnalysis(
    studentProfileId,
    skillGap?.careerAnalysisId ?? null,
    profile.targetCareerId,
  );

  const performanceBySkillId = new Map(skillPerformances.map((item) => [item.skill.id, item.accuracy]));
  const declaredSkills: ProfileOptimizerDeclaredSkill[] = studentSkills.map((item) => ({
    id: item.skill.id,
    name: item.skill.name,
    category: item.skill.category,
    declaredLevel: normalizeDeclaredSkillLevel(item.level),
    assessed: performanceBySkillId.has(item.skill.id),
    measuredScore: performanceBySkillId.get(item.skill.id) ?? null,
  }));
  const roleSkills: ProfileOptimizerRoleSkill[] = (skillGap?.result.skills ?? [])
    .filter((skill) => skill.required)
    .map((skill) => ({
      skillId: skill.skillId,
      name: skill.name,
      declared: skill.declared,
      assessed: skill.assessed,
      measuredScore: skill.measuredScore,
      required: true,
      importance: skill.importance,
      mandatory: skill.mandatory,
      severity: skill.severity,
      priority: skill.priority,
    }));
  const assessedSkillNames = [
    ...skillPerformances.map((item) => item.skill.name),
    ...(skillGap?.result.skills.filter((skill) => skill.assessed).map((skill) => skill.name) ?? []),
  ];
  const projectSkillNames = [
    ...(portfolioProjects ?? []).flatMap((project) => project.skillsDemonstrated),
    ...completedRecommendations.flatMap((project) => project.skillsDemonstrated),
  ];
  const githubSkillNames = github?.skillNames ?? [];
  const linkedinSkillNames = linkedin?.skills ?? [];
  const resumeSkillNames = resume?.detectedSkills ?? [];

  const input: ProfileQualityInput = {
    targetRole: profile.targetCareer?.title ?? profile.targetDomain ?? profile.preferredDomain ?? null,
    targetCareerId: profile.targetCareerId,
    profile: {
      headline: profile.professionalHeadline ?? null,
      summary: profile.professionalSummary ?? null,
      careerGoal: profile.careerGoal,
      degree: profile.degree,
      branch: profile.branch,
      graduationYear: profile.graduationYear,
      preferredDomain: profile.preferredDomain ?? profile.targetDomain,
      preferredJobType: profile.preferredJobType,
      programmingLanguages: profile.programmingLanguages,
      frameworks: profile.frameworks,
      databases: profile.databases,
      tools: profile.tools,
      certifications: profile.certifications,
      projectsText: profile.projects,
      experienceText: profile.experience,
    },
    declaredSkills,
    roleSkills,
    skillCoverage: skillGap?.result
      ? {
          requiredSkillCount: skillGap.result.requiredSkillCount,
          assessedRequiredSkillCount: skillGap.result.assessedRequiredSkillCount,
          coveragePercentage: skillGap.result.coveragePercentage,
          highPriorityCount: skillGap.result.highPriorityCount,
        }
      : null,
    evidenceSkills: {
      resume: resumeSkillNames,
      linkedin: linkedinSkillNames,
      github: githubSkillNames,
      projects: projectSkillNames,
      assessed: assessedSkillNames,
    },
    resume,
    linkedin,
    github: github
      ? {
          username: github.username,
          publicRepositoryCount: github.publicRepositoryCount,
          repositoriesWithReadme: github.repositoriesWithReadme,
          skillEvidenceCount: github.skillEvidenceCount,
          lastSyncedAt: github.lastSyncedAt,
        }
      : null,
    portfolio: portfolioProjects === null && portfolioProfile === null && portfolioSkills === null
      ? null
      : {
          available: true,
          headline: portfolioProfile?.professionalHeadline ?? profile.professionalHeadline ?? null,
          summary: portfolioProfile?.professionalSummary ?? profile.professionalSummary ?? null,
          showcasedSkillIds: (portfolioSkills ?? []).map((item) => item.skillId),
          projects: (portfolioProjects ?? []).map(toPortfolioProject),
        },
    portfolioCapabilities: {
      fields: portfolioProfile !== null,
      projects: portfolioProjects !== null,
      skills: portfolioSkills !== null,
    },
    completedProjects: completedRecommendations.map((item) => ({
      title: item.title,
      summary: item.summary,
      skillsDemonstrated: item.skillsDemonstrated,
    })),
    careerAnalysis: careerAnalysisData,
  };

  return input;
}

export async function getProfileOptimizerAnalysis(studentProfileId: string): Promise<{
  report: ProfileQualityReport;
  context: ProfileQualityInput;
} | null> {
  const context = await loadProfileOptimizerContext(studentProfileId);
  if (!context) return null;
  return {
    report: analyzeProfileQuality(context),
    context,
  };
}
