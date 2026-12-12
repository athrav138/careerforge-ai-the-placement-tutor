import "server-only";

import { prisma } from "@/lib/prisma";
import { normalizeCareerAnalysisArrays } from "@/lib/career-analysis-compat";
import { calculateReadiness } from "@/lib/readiness";
import { withLegacySchemaFallback } from "@/lib/schema-compat";
import { getCareerRoleMatch, getCareerRoleRecommendations } from "@/lib/career-role-recommendations";
import {
  nextRoadmapTask,
  roadmapPhases,
  summarizeAptitude,
  summarizeInterviews,
  summarizeProjects,
  summarizeSkills,
  type DashboardOverview,
  type DashboardProfileData,
  type DashboardStudent,
  type OverviewSection,
} from "@/lib/dashboard-overview-types";

function ready<T>(data: T): OverviewSection<T> {
  return { status: "ready", data };
}

function empty<T>(): OverviewSection<T> {
  return { status: "empty", data: null };
}

function failed<T>(): OverviewSection<T> {
  return { status: "error", data: null };
}

async function section<T>(work: () => Promise<T>, isEmpty: (value: T) => boolean): Promise<OverviewSection<T>> {
  try {
    const value = await work();
    return isEmpty(value) ? empty<T>() : ready(value);
  } catch (error) {
    console.error("Dashboard overview section failed:", error);
    return failed<T>();
  }
}

export async function getDashboardOverview(student: DashboardStudent, studentProfileId: string): Promise<DashboardOverview> {
  const [
    profileSection,
    readinessSection,
    careerSection,
    skillsSection,
    roadmapSection,
    resumeSection,
    aptitudeSection,
    interviewSection,
    projectsSection,
    actionsSection,
    mentorSection,
    integrationsSection,
  ] = await Promise.all([
    section(async () => {
      const profile = await prisma.studentProfile.findUnique({
        where: { id: studentProfileId },
        select: {
          college: true,
          degree: true,
          branch: true,
          graduationYear: true,
          cgpa: true,
          targetDomain: true,
          careerGoal: true,
          profileCompletion: true,
          updatedAt: true,
          targetCareer: { select: { title: true } },
        },
      });
      if (!profile) return null;
      return {
        college: profile.college ?? "",
        degree: profile.degree ?? "",
        branch: profile.branch ?? "",
        year: profile.graduationYear?.toString() ?? "",
        cgpa: profile.cgpa?.toString() ?? "",
        targetRole: profile.targetDomain ?? profile.careerGoal ?? "",
        targetCareerTitle: profile.targetCareer?.title ?? null,
        profileCompletion: profile.profileCompletion,
        updatedAt: profile.updatedAt?.toISOString() ?? null,
      };
    }, (v) => v === null),

    section(() => calculateReadiness(studentProfileId), () => false),

    section(async () => {
      const profile = await prisma.studentProfile.findUnique({
        where: { id: studentProfileId },
        select: { targetCareerId: true },
      });
      const targetCareerId = profile?.targetCareerId ?? null;
      const [analysis, gaps, computedRoleRecs, savedRoleRecs, targetMatch] = await Promise.all([
        prisma.careerAnalysis.findFirst({
          where: { studentProfileId, ...(targetCareerId ? { careerRoleId: targetCareerId } : {}) },
          orderBy: { createdAt: "desc" },
          select: {
            matchPercentage: true,
            matchedSkills: true,
            missingSkills: true,
            recommendations: true,
            createdAt: true,
            careerRole: { select: { title: true } },
          },
        }),
        withLegacySchemaFallback(() => prisma.skillGap.findMany({
          where: { studentProfileId, ...(targetCareerId ? { careerRoleId: targetCareerId } : {}) },
          include: { skill: { select: { name: true } } },
          orderBy: [{ priority: "desc" }, { gapLevel: "desc" }],
          take: 6,
        }), [], "dashboard/overview skill gaps"),
        getCareerRoleRecommendations(studentProfileId, targetCareerId),
        withLegacySchemaFallback(() => prisma.careerRecommendation.findMany({
          where: { studentProfileId },
          orderBy: { matchScore: "desc" },
          take: 3,
          select: { matchScore: true, explanation: true, careerRole: { select: { id: true, title: true } } },
        }), [], "dashboard/overview career recommendations"),
        targetCareerId ? getCareerRoleMatch(studentProfileId, targetCareerId).catch(() => null) : Promise.resolve(null),
      ]);
      const normalizedAnalysis = analysis ? normalizeCareerAnalysisArrays(analysis) : null;
      return {
        analysis: normalizedAnalysis
          ? {
              role: normalizedAnalysis.careerRole.title,
              matchPercentage: targetMatch?.evidenceMatchScore ?? null,
              matchedSkills: targetMatch?.supportedSkills ?? [],
              missingSkills: targetMatch?.unknownSkills ?? normalizedAnalysis.missingSkills,
              recommendations: targetMatch?.nextActions.map(({ action }) => action) ?? [],
              analyzedAt: normalizedAnalysis.createdAt.toISOString(),
            }
          : null,
        topGaps: gaps.map((gap) => ({ skill: gap.skill.name, gapLevel: gap.gapLevel, priority: gap.priority })),
        roleRecommendations: (computedRoleRecs.length ? computedRoleRecs : savedRoleRecs.map((rec) => ({
          roleId: rec.careerRole.id,
          role: rec.careerRole.title,
          matchScore: rec.matchScore,
          evidenceMatchScore: null,
          evidenceCoverage: null,
          explanation: rec.explanation ?? "",
          supportedSkills: [],
          declaredUnverifiedSkills: [],
          missingSkills: [],
          assessmentEvidence: [],
          portfolioEvidence: [],
          resumeEvidence: [],
          nextActions: [],
        }))),
      };
    }, (v) => !v.analysis && v.topGaps.length === 0 && v.roleRecommendations.length === 0),

    section(async () => summarizeSkills(
      await prisma.skillPerformance.findMany({
        where: { studentProfileId },
        select: {
          accuracy: true,
          classification: true,
          priority: true,
          lastAssessedAt: true,
          skill: { select: { name: true } },
        },
      }),
    ), (v) => v.performances.length === 0),

    section(async () => {
      const profile = await prisma.studentProfile.findUnique({
        where: { id: studentProfileId },
        select: { targetCareerId: true },
      });
      const roadmap = profile?.targetCareerId
        ? await prisma.learningRoadmap.findFirst({
            where: { studentProfileId, careerRoleId: profile.targetCareerId },
            orderBy: { updatedAt: "desc" },
            select: {
              title: true,
              status: true,
              progress: true,
              targetDate: true,
              tasks: {
                orderBy: [{ createdAt: "asc" }],
                select: { title: true, status: true, priority: true, estimatedMinutes: true, category: true, createdAt: true },
              },
            },
          })
        : null;
      if (!roadmap) return null;
      const tasks = roadmap.tasks;
      const next = nextRoadmapTask(tasks);
      return {
        title: roadmap.title,
        status: roadmap.status,
        progress: roadmap.progress,
        targetDate: roadmap.targetDate?.toISOString() ?? null,
        totalTasks: tasks.length,
        completedTasks: tasks.filter((t) => t.status === "COMPLETED").length,
        inProgressTasks: tasks.filter((t) => t.status === "IN_PROGRESS").length,
        notStartedTasks: tasks.filter((t) => t.status === "NOT_STARTED").length,
        phases: roadmapPhases(tasks),
        nextTask: next
          ? { title: next.title, status: next.status, priority: next.priority, estimatedMinutes: next.estimatedMinutes }
          : null,
      };
    }, (v) => v === null),

    section(async () => {
      const resume = await prisma.resume.findFirst({
        where: { studentProfileId },
        orderBy: { createdAt: "desc" },
        select: {
          fileName: true,
          status: true,
          createdAt: true,
          analysis: {
            select: {
              atsScore: true,
              sectionScore: true,
              matchedSkills: true,
              missingSkills: true,
              recommendations: true,
              createdAt: true,
            },
          },
        },
      });
      if (!resume) return null;
      return {
        fileName: resume.fileName,
        status: resume.status,
        uploadedAt: resume.createdAt.toISOString(),
        analysis: resume.analysis
          ? {
              atsScore: resume.analysis.atsScore,
              sectionScore: resume.analysis.sectionScore,
              matchedSkills: resume.analysis.matchedSkills,
              missingSkills: resume.analysis.missingSkills,
              recommendations: resume.analysis.recommendations,
              analyzedAt: resume.analysis.createdAt.toISOString(),
            }
          : null,
      };
    }, (v) => v === null),

    section(async () =>
      summarizeAptitude(
        await prisma.assessmentAttempt.findMany({
          where: { studentProfileId, status: "COMPLETED" },
          orderBy: { completedAt: "desc" },
          take: 50,
          select: {
            percentage: true,
            correctAnswers: true,
            incorrectAnswers: true,
            completedAt: true,
            assessment: { select: { title: true, category: true } },
          },
        }),
      ),
    (v) => v.attemptsCompleted === 0),

    section(async () => {
      const sessions = await prisma.interviewSession.findMany({
        where: { studentProfileId, status: "COMPLETED", score: { not: null } },
        orderBy: { completedAt: "desc" },
        take: 20,
        select: {
          interviewType: true,
          score: true,
          technicalScore: true,
          communicationScore: true,
          completedAt: true,
          answers: {
            take: 10,
            select: { evaluation: { select: { improvements: true } } },
          },
        },
      });
      return summarizeInterviews(sessions);
    }, (v) => v.completedCount === 0),

    section(async () => {
      const recs = await prisma.projectRecommendation.findMany({
        where: { studentProfileId },
        orderBy: { createdAt: "desc" },
        take: 30,
        select: {
          status: true,
          relevanceScore: true,
          completedAt: true,
          project: { select: { title: true } },
        },
      });
      return summarizeProjects(recs);
    }, (v) => v.recommended + v.inProgress + v.completed === 0),

    section(async () => {
      const actions = await prisma.careerAction.findMany({
        where: { studentProfileId },
        orderBy: [{ completed: "asc" }, { priority: "asc" }, { updatedAt: "desc" }],
        take: 30,
        select: {
          id: true,
          title: true,
          description: true,
          category: true,
          priority: true,
          actionUrl: true,
          estimatedMinutes: true,
          completed: true,
        },
      });
      return {
        items: actions,
        pendingCount: actions.filter((a) => !a.completed).length,
        completedCount: actions.filter((a) => a.completed).length,
      };
    }, (v) => v.items.length === 0),

    section(async () => {
      const [conversationCount, latest] = await Promise.all([
        prisma.mentorConversation.count({ where: { studentProfileId } }),
        prisma.mentorConversation.findFirst({
          where: { studentProfileId },
          orderBy: { updatedAt: "desc" },
          select: { updatedAt: true },
        }),
      ]);
      return {
        conversationCount,
        lastInteractionAt: latest?.updatedAt.toISOString() ?? null,
        suggestedTopics: [],
      };
    }, (v) => v.conversationCount === 0),

    section(async () => {
      const [github, linkedin] = await Promise.all([
        prisma.gitHubConnection.findUnique({
          where: { studentProfileId },
          select: {
            username: true,
            isActive: true,
            lastSyncedAt: true,
            _count: { select: { repositories: true, skillEvidence: true } },
          },
        }),
        prisma.linkedInProfile.findUnique({
          where: { studentProfileId },
          select: {
            name: true,
            headline: true,
            lastSyncedAt: true,
            _count: { select: { skills: true, experience: true, education: true } },
          },
        }),
      ]);
      return {
        github: github
          ? {
              connected: github.isActive,
              username: github.username,
              isActive: github.isActive,
              repositoryCount: github._count.repositories,
              skillEvidenceCount: github._count.skillEvidence,
              lastSyncedAt: github.lastSyncedAt?.toISOString() ?? null,
            }
          : null,
        linkedin: linkedin
          ? {
              connected: true,
              name: linkedin.name,
              headline: linkedin.headline,
              skillCount: linkedin._count.skills,
              experienceCount: linkedin._count.experience,
              educationCount: linkedin._count.education,
              lastSyncedAt: linkedin.lastSyncedAt?.toISOString() ?? null,
            }
          : null,
      };
    }, (v) => v.github === null && v.linkedin === null),

  ]);

  // Stats are derived from the already-fetched sections so numbers cannot diverge.
  const statsSection = section(async () => {
    const skills = skillsSection.data;
    const aptitude = aptitudeSection.data;
    const interview = interviewSection.data;
    const projects = projectsSection.data;
    const roadmap = roadmapSection.data;
    const resume = resumeSection.data;
    const readiness = readinessSection.data;
    return {
      skillsAssessed: skills?.performances.length ?? 0,
      skillsStrong: skills?.strongCount ?? 0,
      skillsAverage: skills?.averageCount ?? 0,
      skillsWeak: skills?.weakCount ?? 0,
      aptitudeAttempts: aptitude?.attemptsCompleted ?? 0,
      aptitudeAverage: aptitude?.averageScore ?? null,
      aptitudeAccuracy: aptitude?.accuracy ?? null,
      interviewsCompleted: interview?.completedCount ?? 0,
      interviewAverage: interview?.averageScore ?? null,
      projectsRecommended: projects ? projects.recommended + projects.inProgress + projects.completed : 0,
      projectsInProgress: projects?.inProgress ?? 0,
      projectsCompleted: projects?.completed ?? 0,
      resumeAtsScore: resume?.analysis?.atsScore ?? null,
      roadmapProgress: roadmap?.progress ?? null,
      roadmapTasksTotal: roadmap?.totalTasks ?? 0,
      roadmapTasksCompleted: roadmap?.completedTasks ?? 0,
      readinessScore: readiness?.overallScoreAvailable ? readiness.overallScore : null,
      readinessCoverage: readiness?.coverage ?? 0,
      readinessCategory: readiness?.category ?? "Not measured",
    };
  }, () => false);

  const statsValue = await statsSection;

  // Mentor topics depend on readiness, which resolves inside the same batch.
  if (mentorSection.status === "ready" && mentorSection.data) {
    const readiness = readinessSection.data;
    const topics: string[] = [];
    if (readiness && !readiness.metrics.resume.available) {
      topics.push("How to strengthen my resume for my target role");
    }
    topics.push("Which skills should I prioritize next?");
    topics.push("How should I structure my weekly preparation plan?");
    topics.push("How do I prepare for technical interviews?");
    mentorSection.data.suggestedTopics = topics.slice(0, 4);
  }

  const profile = profileSection.data;
  const hasAnyProfileData = profile !== null && Boolean(profile.college || profile.degree || profile.targetRole || profile.profileCompletion > 0);

  return {
    generatedAt: new Date().toISOString(),
    student,
    profile: profileSection.status === "error"
      ? failed<DashboardProfileData>()
      : hasAnyProfileData && profile
        ? ready(profile)
        : empty<DashboardProfileData>(),
    readiness: readinessSection,
    stats: statsValue,
    career: careerSection,
    skills: skillsSection,
    roadmap: roadmapSection,
    resume: resumeSection,
    aptitude: aptitudeSection,
    interview: interviewSection,
    projects: projectsSection,
    actions: actionsSection,
    mentor: mentorSection,
    integrations: integrationsSection,
  };
}
