import "server-only";

import { prisma } from "@/lib/prisma";
import { calculateReadiness } from "@/lib/readiness";
import { getCurrentSkillGapAnalysis } from "@/lib/skill-gap-service";
import { getProfileOptimizerAnalysis } from "@/lib/profile-optimizer";
import { canonicalizeSkillKey } from "@/lib/skill-normalization";
import { computeJobMatch } from "@/lib/job-matching";
import { loadStudentJobContext } from "@/lib/jobs";
import { getCareerRoleMatch } from "@/lib/career-role-recommendations";
import {
  buildAnalyticsRecommendations,
  summarizeAptitudeAttempts,
  summarizeInterviews,
  summarizeSkillTrends,
  summarizeTrend,
  type AnalyticsRecommendation,
  type AptitudeAnalytics,
  type InterviewAnalytics,
  type SkillTrendRecord,
  type TrendSummary,
} from "@/lib/placement-analytics-logic";

async function optional<T>(label: string, work: () => Promise<T>): Promise<T | null> {
  try {
    return await work();
  } catch (error) {
    console.warn(`Placement analytics skipped ${label}:`, error instanceof Error ? error.message : error);
    return null;
  }
}

export type PlacementAnalyticsPayload = {
  generatedAt: string;
  readiness: {
    overallScore: number;
    coverage: number;
    category: string;
    computedAt: string;
    history: { date: string; readiness: number }[];
    trend: TrendSummary;
  };
  career: {
    targetRole: string | null;
    matchPercentage: number | null;
    matchedSkillCount: number;
    missingSkillCount: number;
    topMissingSkills: string[];
    requiredSkillCount: number | null;
    assessedRequiredSkillCount: number | null;
    coveragePercentage: number | null;
    skillsNeedingAssessment: string[];
    evidenceCounts: { declared: number; assessed: number; portfolioSelected: number; portfolioBacked: number; resumeBacked: number };
    githubBackedCount: number;
    linkedinBackedCount: number;
    professionalEvidenceCount: number;
    evidenceCoveragePercentage: number | null;
    criticalSkillGaps: string[];
    projectEvidenceNeeded: string[];
    jobRequirementCoveragePercentage: number | null;
    matchedJobListingCount: number;
  };
  learning: {
    roadmapTitle: string | null;
    progress: number | null;
    totalTasks: number;
    completedTasks: number;
    inProgressTasks: number;
    overdueTasks: number;
    nextTasks: { title: string; priority: string; dueDate: string | null }[];
    skillTrends: SkillTrendRecord[];
  };
  aptitude: AptitudeAnalytics;
  interview: InterviewAnalytics & { recentSessions: { date: string; score: number; type: string | null }[] };
  resume: {
    analyzed: boolean;
    atsScore: number | null;
    missingSkillCount: number;
    topRecommendations: string[];
    analyzedAt: string | null;
  };
  profileQuality: {
    overallScore: number;
    categories: { key: string; label: string; score: number }[];
    missingEvidence: string[];
    topRecommendations: { title: string; detail: string; href: string }[];
  } | null;
  actions: { open: number; completed: number };
  recommendations: AnalyticsRecommendation[];
};

export async function getPlacementAnalytics(studentProfileId: string): Promise<PlacementAnalyticsPayload> {
  const [
    profile,
    readiness,
    readinessHistory,
    skillGapAnalysis,
    profileQualityResult,
    aptitudeAttempts,
    interviewSessions,
    actionCounts,
  ] = await Promise.all([
    prisma.studentProfile.findUnique({
      where: { id: studentProfileId },
      select: {
        targetCareer: { select: { id: true, title: true } },
        studentSkills: { select: { skill: { select: { name: true } } } },
        skillPerformances: { select: { skill: { select: { name: true } } } },
        portfolioSkills: { select: { skill: { select: { name: true } } } },
        portfolioProjects: { select: { status: true, skillsDemonstrated: true, technologies: true } },
        careerAnalyses: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            matchPercentage: true,
            matchedSkills: true,
            missingSkills: true,
            careerRole: { select: { title: true } },
          },
        },
        resumes: {
          where: { status: "ANALYZED" },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            createdAt: true,
            analysis: { select: { atsScore: true, missingSkills: true, matchedSkills: true, detectedSkills: true, recommendations: true, createdAt: true } },
          },
        },
        learningRoadmaps: {
          orderBy: { updatedAt: "desc" },
          take: 1,
          select: {
            title: true,
            progress: true,
            tasks: { select: { title: true, status: true, priority: true, dueDate: true, completedAt: true, category: true } },
          },
        },
      },
    }),
    calculateReadiness(studentProfileId),
    prisma.readinessScore.findMany({
      where: { studentProfileId },
      orderBy: { createdAt: "asc" },
      select: { overallScore: true, createdAt: true },
    }),
    optional("skill-gap", () => getCurrentSkillGapAnalysis(studentProfileId)),
    optional("profile-quality", () => getProfileOptimizerAnalysis(studentProfileId)),
    prisma.aptitudeAttempt.findMany({
      where: { studentProfileId },
      orderBy: { createdAt: "asc" },
      select: { category: true, accuracy: true, score: true, createdAt: true },
    }),
    prisma.interviewSession.findMany({
      where: { studentProfileId, status: "COMPLETED", score: { not: null } },
      orderBy: { completedAt: "asc" },
      select: {
        score: true,
        completedAt: true,
        interviewType: true,
        answers: {
          select: {
            evaluation: {
              select: { relevance: true, technicalAccuracy: true, completeness: true, clarity: true, professionalism: true },
            },
          },
        },
      },
    }),
    prisma.careerAction.groupBy({
      by: ["completed"],
      where: { studentProfileId },
      _count: { _all: true },
    }),
  ]);

  if (!profile) throw new Error("Student profile not found.");

  const jobCoverage = await optional("job-requirement-coverage", async () => {
    const [context, listings] = await Promise.all([
      loadStudentJobContext(studentProfileId),
      prisma.jobListing.findMany({
        where: { status: "ACTIVE" },
        select: { requiredSkills: true, preferredSkills: true, experienceLevel: true, educationLevel: true },
        orderBy: { publishedAt: "desc" },
        take: 100,
      }),
    ]);
    let matchedRequired = 0;
    let totalRequired = 0;
    let listingsWithRequirements = 0;
    for (const listing of listings) {
      const match = computeJobMatch(listing, context, {
        experienceLevel: listing.experienceLevel,
        educationLevel: listing.educationLevel,
        hasEducation: context.hasEducation,
      });
      const requiredCount = match.matchedRequired.length + match.missingRequired.length;
      if (!requiredCount) continue;
      listingsWithRequirements += 1;
      matchedRequired += match.matchedRequired.length;
      totalRequired += requiredCount;
    }
    return {
      percentage: totalRequired ? Math.round((matchedRequired / totalRequired) * 100) : null,
      count: listingsWithRequirements,
    };
  });

  const history = readinessHistory.map((snapshot) => ({
    date: snapshot.createdAt.toISOString(),
    readiness: snapshot.overallScore,
  }));
  const readinessTrend = summarizeTrend(
    history.map((item) => item.readiness),
    history.map((item) => item.date.slice(0, 10)),
  );

  const careerAnalysis = profile.careerAnalyses[0] ?? null;
  const gapResult = skillGapAnalysis?.result ?? null;
  const gapRows = gapResult?.skills ?? [];
  const topGapRows = gapRows.filter((skill) => skill.required && (skill.severity === "HIGH" || skill.severity === "MEDIUM" || skill.severity === "UNVERIFIED"));
  const assessmentNeeded = gapRows.filter((skill) => skill.required && skill.priority === "ASSESSMENT_NEEDED");
  const roleMatch = profile?.targetCareer?.id
    ? await optional("career-evidence-match", () => getCareerRoleMatch(studentProfileId, profile.targetCareer!.id))
    : null;
  const observedRoleSkills = roleMatch?.supportedSkills ?? gapRows.filter((skill) => skill.required && skill.evidenceStatus !== "MISSING").map((skill) => skill.name);
  const unknownRoleSkills = roleMatch?.unknownSkills ?? gapRows.filter((skill) => skill.required && skill.evidenceStatus === "MISSING").map((skill) => skill.name);
  const skillTrends = summarizeSkillTrends(
    (skillGapAnalysis?.assessmentHistory ?? []).map((entry) => ({
      skillId: entry.skillId,
      skillName: entry.skillName,
      assessedAt: entry.assessedAt.toISOString(),
      accuracy: entry.accuracy,
    })),
  );

  const roadmap = profile.learningRoadmaps[0] ?? null;
  const now = Date.now();
  const tasks = roadmap?.tasks ?? [];
  const completedTasks = tasks.filter((task) => task.status === "COMPLETED");
  const openTasks = tasks.filter((task) => task.status !== "COMPLETED");
  const overdueTasks = openTasks.filter((task) => task.dueDate && task.dueDate.getTime() < now);
  const priorityRank: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
  const nextTasks = [...openTasks]
    .sort((a, b) => (priorityRank[a.priority] ?? 9) - (priorityRank[b.priority] ?? 9) || (a.dueDate?.getTime() ?? Number.MAX_SAFE_INTEGER) - (b.dueDate?.getTime() ?? Number.MAX_SAFE_INTEGER))
    .slice(0, 3)
    .map((task) => ({ title: task.title, priority: task.priority, dueDate: task.dueDate?.toISOString() ?? null }));

  const aptitude = summarizeAptitudeAttempts(
    aptitudeAttempts.map((attempt) => ({
      category: attempt.category,
      accuracy: attempt.accuracy,
      score: attempt.score,
      createdAt: attempt.createdAt.toISOString(),
    })),
  );

  const interviewSessionsSorted = interviewSessions.map((session) => ({
    score: session.score,
    completedAt: session.completedAt?.toISOString() ?? null,
    evaluations: session.answers
      .map((answer) => answer.evaluation)
      .filter((evaluation): evaluation is NonNullable<typeof evaluation> => Boolean(evaluation)),
  }));
  const interviewBase = summarizeInterviews(interviewSessionsSorted);
  const interview = {
    ...interviewBase,
    recentSessions: interviewSessions
      .slice(-8)
      .reverse()
      .map((session) => ({
        date: (session.completedAt ?? new Date(0)).toISOString(),
        score: session.score ?? 0,
        type: session.interviewType,
      })),
  };

  const resumeRecord = profile.resumes[0] ?? null;
  const resumeAnalysis = resumeRecord?.analysis ?? null;
  const uniqueSkillCount = (names: string[]) => new Set(names.map(canonicalizeSkillKey).filter(Boolean)).size;
  const declaredSkillNames = profile.studentSkills.map(({ skill }) => skill.name);
  const assessedSkillNames = profile.skillPerformances.map(({ skill }) => skill.name);
  const portfolioSelectedSkillNames = profile.portfolioSkills.map(({ skill }) => skill.name);
  const portfolioSkillNames = profile.portfolioProjects
    .filter((project) => project.status.toUpperCase() === "COMPLETED")
    .flatMap((project) => [...project.skillsDemonstrated, ...project.technologies]);
  const resumeSkillNames = [...(resumeAnalysis?.matchedSkills ?? []), ...(resumeAnalysis?.detectedSkills ?? [])];
  const qualityReport = profileQualityResult?.report ?? null;

  const openActionCount = actionCounts.find((row) => !row.completed)?._count._all ?? 0;
  const completedActionCount = actionCounts.find((row) => row.completed)?._count._all ?? 0;

  const recommendations = buildAnalyticsRecommendations({
    hasTargetRole: Boolean(profile.targetCareer || careerAnalysis?.careerRole?.title),
    resumeAnalyzed: Boolean(resumeAnalysis),
    resumeAtsScore: resumeAnalysis?.atsScore ?? null,
    aptitude,
    interview: interviewBase,
    roadmap: { totalTasks: tasks.length, overdueTasks: overdueTasks.length, completedTasks: completedTasks.length },
    skillGaps: gapResult
      ? { topGapNames: topGapRows.slice(0, 3).map((skill) => skill.name), skillsNeedingAssessment: assessmentNeeded.slice(0, 3).map((skill) => skill.name) }
      : null,
    profileQualityScore: qualityReport?.score ?? null,
    openActions: openActionCount,
  });

  return {
    generatedAt: new Date().toISOString(),
    readiness: {
      overallScore: readiness.overallScore,
      coverage: readiness.coverage,
      category: readiness.category,
      computedAt: readiness.computedAt,
      history,
      trend: readinessTrend,
    },
    career: {
      targetRole: careerAnalysis?.careerRole?.title ?? profile.targetCareer?.title ?? null,
      matchPercentage: roleMatch?.evidenceMatchScore ?? null,
      matchedSkillCount: observedRoleSkills.length,
      missingSkillCount: unknownRoleSkills.length,
      topMissingSkills: unknownRoleSkills.slice(0, 8),
      requiredSkillCount: gapResult?.requiredSkillCount ?? null,
      assessedRequiredSkillCount: gapResult?.assessedRequiredSkillCount ?? null,
      coveragePercentage: gapResult?.coveragePercentage ?? null,
      skillsNeedingAssessment: assessmentNeeded.slice(0, 5).map((skill) => skill.name),
      evidenceCounts: {
        declared: uniqueSkillCount(declaredSkillNames),
        assessed: uniqueSkillCount(assessedSkillNames),
        portfolioSelected: uniqueSkillCount(portfolioSelectedSkillNames),
        portfolioBacked: uniqueSkillCount(portfolioSkillNames),
        resumeBacked: uniqueSkillCount(resumeSkillNames),
      },
      githubBackedCount: uniqueSkillCount(roleMatch?.evidenceSources.filter((item) => item.source === "GITHUB").map((item) => item.skill) ?? []),
      linkedinBackedCount: uniqueSkillCount(roleMatch?.evidenceSources.filter((item) => item.source === "LINKEDIN").map((item) => item.skill) ?? []),
      professionalEvidenceCount: uniqueSkillCount(roleMatch?.evidenceSources.filter((item) => item.source === "PROFESSIONAL").map((item) => item.skill) ?? []),
      evidenceCoveragePercentage: roleMatch?.evidenceCoverage ?? (gapResult?.requiredSkillCount ? 0 : null),
      criticalSkillGaps: gapRows.filter((skill) => skill.required && skill.severity === "HIGH").map((skill) => skill.name).slice(0, 8),
      projectEvidenceNeeded: gapRows.filter((skill) => skill.required && skill.assessed && !skill.demonstrated).map((skill) => skill.name).slice(0, 8),
      jobRequirementCoveragePercentage: jobCoverage?.percentage ?? null,
      matchedJobListingCount: jobCoverage?.count ?? 0,
    },
    learning: {
      roadmapTitle: roadmap?.title ?? null,
      progress: roadmap?.progress ?? null,
      totalTasks: tasks.length,
      completedTasks: completedTasks.length,
      inProgressTasks: openTasks.filter((task) => task.status === "IN_PROGRESS").length,
      overdueTasks: overdueTasks.length,
      nextTasks,
      skillTrends,
    },
    aptitude,
    interview,
    resume: {
      analyzed: Boolean(resumeAnalysis),
      atsScore: resumeAnalysis?.atsScore ?? null,
      missingSkillCount: resumeAnalysis?.missingSkills.length ?? 0,
      topRecommendations: (resumeAnalysis?.recommendations ?? []).slice(0, 3),
      analyzedAt: resumeAnalysis?.createdAt.toISOString() ?? resumeRecord?.createdAt.toISOString() ?? null,
    },
    profileQuality: qualityReport
      ? {
          overallScore: qualityReport.score,
          categories: qualityReport.categories.map((category) => ({ key: category.key, label: category.label, score: category.score })),
          missingEvidence: qualityReport.missingEvidence.slice(0, 6),
          topRecommendations: qualityReport.recommendations.slice(0, 3).map((item) => ({ title: item.title, detail: item.detail.slice(0, 240), href: item.href })),
        }
      : null,
    actions: { open: openActionCount, completed: completedActionCount },
    recommendations,
  };
}
