import "server-only";

import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getSettingsPreferences } from "@/lib/settings-preferences";

/**
 * Personal data export collector.
 *
 * Every section is fetched independently so a single missing table/column
 * (the production database is still catching up on migrations) degrades to
 * "section unavailable" instead of failing the whole export. All queries are
 * scoped through the authenticated user's StudentProfile id; no caller-supplied
 * identifiers are accepted.
 */

export type ExportSection<T> =
  | { status: "ok"; data: T }
  | { status: "unavailable"; reason: string };

export type UserExportData = {
  exportId: string;
  generatedAt: string;
  account: ExportSection<{
    name: string;
    email: string;
    createdAt: string | null;
    emailVerified: boolean | null;
  }>;
  profile: ExportSection<Record<string, unknown>>;
  preferences: { mentorTone: string; recommendationFrequency: string; portfolioVisibility: string; writable: boolean };
  studentSkills: ExportSection<unknown[]>;
  skillPerformance: ExportSection<unknown[]>;
  careerAnalyses: ExportSection<unknown[]>;
  careerRecommendations: ExportSection<unknown[]>;
  skillGaps: ExportSection<unknown[]>;
  learningRoadmaps: ExportSection<unknown[]>;
  resumes: ExportSection<unknown[]>;
  aptitudeAttempts: ExportSection<unknown[]>;
  assessmentAttempts: ExportSection<unknown[]>;
  interviewSessions: ExportSection<unknown[]>;
  projectRecommendations: ExportSection<unknown[]>;
  readinessScores: ExportSection<unknown[]>;
  mentorConversations: ExportSection<unknown[]>;
  careerActions: ExportSection<unknown[]>;
  portfolioProjects: ExportSection<unknown[]>;
  opportunityApplications: ExportSection<unknown[]>;
  github: ExportSection<unknown>;
  linkedin: ExportSection<unknown>;
  professionalEvidence: ExportSection<unknown[]>;
  unavailableSections: string[];
};

async function section<T>(name: string, unavailable: string[], work: () => Promise<T>): Promise<ExportSection<T>> {
  try {
    return { status: "ok", data: await work() };
  } catch (error) {
    console.error(JSON.stringify({ event: "export_section_failed", section: name, code: (error as { code?: string })?.code ?? "UNKNOWN" }));
    unavailable.push(name);
    return { status: "unavailable", reason: "This section could not be read from the database." };
  }
}

const UNAVAILABLE: ExportSection<never> = { status: "unavailable", reason: "No student profile exists for this account." };

export async function collectUserExportData(userId: string, emailVerified: boolean | null): Promise<UserExportData> {
  const unavailableSections: string[] = [];
  const exportId = `EXP-${randomUUID().slice(0, 8).toUpperCase()}`;

  const account = await section("account", unavailableSections, async () => {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, email: true, createdAt: true },
    });
    if (!user) throw new Error("User record not found");
    return {
      name: user.name,
      email: user.email,
      createdAt: user.createdAt ? user.createdAt.toISOString() : null,
      emailVerified,
    };
  });

  const profileRecord = await section("profile", unavailableSections, () =>
    prisma.studentProfile.findUnique({
      where: { userId },
      select: {
        id: true,
        phone: true,
        location: true,
        college: true,
        degree: true,
        branch: true,
        graduationYear: true,
        cgpa: true,
        careerGoal: true,
        targetDomain: true,
        preferredDomain: true,
        preferredJobType: true,
        programmingLanguages: true,
        frameworks: true,
        databases: true,
        tools: true,
        certifications: true,
        projects: true,
        experience: true,
        github: true,
        linkedin: true,
        portfolio: true,
        profileCompletion: true,
        createdAt: true,
        updatedAt: true,
        targetCareer: { select: { title: true, domain: true } },
      },
    }),
  );

  const studentProfileId =
    profileRecord.status === "ok" && profileRecord.data
      ? (profileRecord.data as { id?: string }).id ?? null
      : null;

  const scoped = <T>(name: string, work: (id: string) => Promise<T>) =>
    studentProfileId
      ? section(name, unavailableSections, () => work(studentProfileId))
      : Promise.resolve(UNAVAILABLE as ExportSection<T>);

  const preferences = await getSettingsPreferences(userId).catch(() => ({
    preferences: { mentorTone: "SUPPORTIVE", recommendationFrequency: "WEEKLY", portfolioVisibility: "PRIVATE" },
    writable: false,
  }));

  const [
    studentSkills,
    skillPerformance,
    careerAnalyses,
    careerRecommendations,
    skillGaps,
    learningRoadmaps,
    resumes,
    aptitudeAttempts,
    assessmentAttempts,
    interviewSessions,
    projectRecommendations,
    readinessScores,
    mentorConversations,
    careerActions,
    portfolioProjects,
    opportunityApplications,
    github,
    linkedin,
    professionalEvidence,
  ] = await Promise.all([
    scoped("studentSkills", (id) =>
      prisma.studentSkill.findMany({
        where: { studentProfileId: id },
        orderBy: { createdAt: "asc" },
        select: {
          level: true,
          yearsOfExperience: true,
          createdAt: true,
          skill: { select: { name: true, category: true, isTechnical: true } },
        },
      }),
    ),
    scoped("skillPerformance", (id) =>
      prisma.skillPerformance.findMany({
        where: { studentProfileId: id },
        select: {
          totalQuestions: true,
          attemptedQuestions: true,
          correctAnswers: true,
          incorrectAnswers: true,
          accuracy: true,
          classification: true,
          priority: true,
          assessmentCount: true,
          lastAssessedAt: true,
          skill: { select: { name: true, category: true } },
        },
      }),
    ),
    scoped("careerAnalyses", (id) =>
      prisma.careerAnalysis.findMany({
        where: { studentProfileId: id },
        orderBy: { createdAt: "desc" },
        select: {
          matchPercentage: true,
          evidenceMatchScore: true,
          evidenceCoverage: true,
          declaredSkillCoverage: true,
          scoringVersion: true,
          matchedSkills: true,
          missingSkills: true,
          recommendations: true,
          createdAt: true,
          careerRole: { select: { title: true, domain: true } },
        },
      }),
    ),
    scoped("careerRecommendations", (id) =>
      prisma.careerRecommendation.findMany({
        where: { studentProfileId: id },
        orderBy: { createdAt: "desc" },
        select: {
          matchScore: true,
          explanation: true,
          createdAt: true,
          careerRole: { select: { title: true, domain: true } },
        },
      }),
    ),
    scoped("skillGaps", (id) =>
      prisma.skillGap.findMany({
        where: { studentProfileId: id },
        orderBy: { createdAt: "desc" },
        select: {
          currentLevel: true,
          requiredLevel: true,
          gapLevel: true,
          priority: true,
          currentScore: true,
          requiredScore: true,
          gapPoints: true,
          createdAt: true,
          skill: { select: { name: true, category: true } },
          careerRole: { select: { title: true } },
        },
      }),
    ),
    scoped("learningRoadmaps", (id) =>
      prisma.learningRoadmap.findMany({
        where: { studentProfileId: id },
        orderBy: { createdAt: "desc" },
        select: {
          title: true,
          description: true,
          status: true,
          progress: true,
          startDate: true,
          targetDate: true,
          createdAt: true,
          careerRole: { select: { title: true } },
          tasks: {
            orderBy: { createdAt: "asc" },
            select: {
              title: true,
              description: true,
              category: true,
              difficulty: true,
              status: true,
              priority: true,
              dueDate: true,
              completedAt: true,
            },
          },
        },
      }),
    ),
    scoped("resumes", (id) =>
      prisma.resume.findMany({
        where: { studentProfileId: id },
        orderBy: { createdAt: "desc" },
        select: {
          fileName: true,
          fileType: true,
          fileSize: true,
          status: true,
          createdAt: true,
          targetCareer: { select: { title: true } },
          analysis: {
            select: {
              atsScore: true,
              matchedSkills: true,
              missingSkills: true,
              detectedSkills: true,
              keywords: true,
              recommendations: true,
              educationSummary: true,
              experienceSummary: true,
              projectSummary: true,
              sectionScore: true,
              createdAt: true,
            },
          },
        },
      }),
    ),
    scoped("aptitudeAttempts", (id) =>
      prisma.aptitudeAttempt.findMany({
        where: { studentProfileId: id },
        orderBy: { createdAt: "desc" },
        select: {
          category: true,
          difficulty: true,
          totalQuestions: true,
          correctAnswers: true,
          score: true,
          accuracy: true,
          timeTaken: true,
          createdAt: true,
        },
      }),
    ),
    scoped("assessmentAttempts", (id) =>
      prisma.assessmentAttempt.findMany({
        where: { studentProfileId: id },
        orderBy: { createdAt: "desc" },
        select: {
          status: true,
          score: true,
          percentage: true,
          correctAnswers: true,
          incorrectAnswers: true,
          unanswered: true,
          startedAt: true,
          completedAt: true,
          createdAt: true,
          assessment: { select: { title: true, category: true, difficulty: true } },
          answers: { select: { selectedAnswer: true, isCorrect: true, answeredAt: true } },
        },
      }),
    ),
    scoped("interviewSessions", (id) =>
      prisma.interviewSession.findMany({
        where: { studentProfileId: id },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          interviewType: true,
          difficulty: true,
          targetRole: true,
          score: true,
          technicalScore: true,
          hrScore: true,
          communicationScore: true,
          resumeScore: true,
          status: true,
          startedAt: true,
          completedAt: true,
          answers: {
            take: 100,
            orderBy: { createdAt: "asc" },
            select: {
              questionText: true,
              answerText: true,
              createdAt: true,
              evaluation: { select: { score: true, feedback: true, improvements: true } },
            },
          },
        },
      }),
    ),
    scoped("projectRecommendations", (id) =>
      prisma.projectRecommendation.findMany({
        where: { studentProfileId: id },
        orderBy: { createdAt: "desc" },
        select: {
          relevanceScore: true,
          reason: true,
          status: true,
          repositoryUrl: true,
          demoUrl: true,
          summary: true,
          skillsDemonstrated: true,
          startedAt: true,
          completedAt: true,
          createdAt: true,
          project: { select: { title: true, description: true, domain: true, difficulty: true } },
        },
      }),
    ),
    scoped("readinessScores", (id) =>
      prisma.readinessScore.findMany({
        where: { studentProfileId: id },
        orderBy: { createdAt: "desc" },
        take: 26,
        select: {
          overallScore: true,
          careerScore: true,
          skillScore: true,
          resumeScore: true,
          aptitudeScore: true,
          interviewScore: true,
          projectScore: true,
          roadmapProgress: true,
          githubScore: true,
          linkedinScore: true,
          weakSkillCount: true,
          createdAt: true,
        },
      }),
    ),
    scoped("mentorConversations", (id) =>
      prisma.mentorConversation.findMany({
        where: { studentProfileId: id },
        orderBy: { updatedAt: "desc" },
        take: 25,
        select: {
          title: true,
          createdAt: true,
          updatedAt: true,
          messages: {
            orderBy: { createdAt: "asc" },
            take: 200,
            select: { role: true, content: true, createdAt: true },
          },
        },
      }),
    ),
    scoped("careerActions", (id) =>
      prisma.careerAction.findMany({
        where: { studentProfileId: id },
        orderBy: { createdAt: "desc" },
        select: {
          title: true,
          description: true,
          category: true,
          priority: true,
          reason: true,
          source: true,
          actionUrl: true,
          estimatedMinutes: true,
          completed: true,
          completedAt: true,
          createdAt: true,
        },
      }),
    ),
    scoped("portfolioProjects", (id) =>
      prisma.portfolioProject.findMany({
        where: { studentProfileId: id },
        orderBy: [{ featured: "desc" }, { position: "asc" }],
        take: 100,
        select: {
          title: true,
          description: true,
          problemStatement: true,
          proposedSolution: true,
          technologies: true,
          skillsDemonstrated: true,
          category: true,
          contribution: true,
          status: true,
          repositoryUrl: true,
          demoUrl: true,
          outcomes: true,
          learningOutcomes: true,
          featured: true,
          isPublic: true,
          createdAt: true,
          completedAt: true,
        },
      }),
    ),
    scoped("opportunityApplications", (id) =>
      prisma.opportunityApplication.findMany({
        where: { studentProfileId: id },
        orderBy: { updatedAt: "desc" },
        take: 200,
        select: {
          stage: true,
          appliedAt: true,
          deadline: true,
          notes: true,
          createdAt: true,
          updatedAt: true,
          jobListing: {
            select: { title: true, company: true, source: true, applicationUrl: true },
          },
        },
      }),
    ),
    scoped("github", async (id) => {
      const connection = await prisma.gitHubConnection.findUnique({
        where: { studentProfileId: id },
        select: {
          username: true,
          scope: true,
          lastSyncedAt: true,
          isActive: true,
          createdAt: true,
          // accessToken is intentionally never selected or exported.
          repositories: {
            select: {
              name: true,
              fullName: true,
              description: true,
              url: true,
              primaryLanguage: true,
              stars: true,
              forks: true,
              topics: true,
              isPublic: true,
              createdAt: true,
              pushedAt: true,
            },
          },
          skillEvidence: {
            select: {
              repositoryIds: true,
              confidence: true,
              evidenceCount: true,
              lastAnalyzedAt: true,
              skill: { select: { name: true } },
            },
          },
        },
      });
      return connection;
    }),
    scoped("linkedin", (id) =>
      prisma.linkedInProfile.findUnique({
        where: { studentProfileId: id },
        select: {
          profileUrl: true,
          name: true,
          headline: true,
          about: true,
          location: true,
          lastSyncedAt: true,
          createdAt: true,
          skills: { select: { proficiency: true, endorsements: true, skill: { select: { name: true } } } },
          experience: {
            select: { company: true, title: true, description: true, location: true, startDate: true, endDate: true, isCurrent: true },
          },
          education: { select: { institution: true, degree: true, field: true, startDate: true, endDate: true } },
        },
      }),
    ),
    scoped("professionalEvidence", (id) =>
      prisma.professionalEvidence.findMany({
        where: { studentProfileId: id },
        orderBy: { createdAt: "desc" },
        select: {
          source: true,
          evidenceType: true,
          confidence: true,
          createdAt: true,
          skill: { select: { name: true } },
        },
      }),
    ),
  ]);

  return {
    exportId,
    generatedAt: new Date().toISOString(),
    account,
    profile: profileRecord,
    preferences: {
      mentorTone: preferences.preferences.mentorTone,
      recommendationFrequency: preferences.preferences.recommendationFrequency,
      portfolioVisibility: preferences.preferences.portfolioVisibility,
      writable: preferences.writable,
    },
    studentSkills,
    skillPerformance,
    careerAnalyses,
    careerRecommendations,
    skillGaps,
    learningRoadmaps,
    resumes,
    aptitudeAttempts,
    assessmentAttempts,
    interviewSessions,
    projectRecommendations,
    readinessScores,
    mentorConversations,
    careerActions,
    portfolioProjects,
    opportunityApplications,
    github,
    linkedin,
    professionalEvidence,
    unavailableSections,
  };
}

export function exportSectionData<T>(section: ExportSection<T>): T | null {
  return section.status === "ok" ? section.data : null;
}
