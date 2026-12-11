import "server-only";

import { formatScore } from "@/lib/format-score";
import { prisma } from "@/lib/prisma";
import { calculateReadiness } from "@/lib/readiness";
import { buildCareerActionTransaction, type ActionDraft } from "@/lib/action-center-transaction";
import { refreshProjectRecommendations } from "@/lib/projects";
import { roadmapActionPriority, selectPreferredRoadmap, summarizeRoadmapTasks } from "@/lib/placement-preparation-logic";
import { getCurrentSkillGapAnalysis } from "@/lib/skill-gap-service";
import { getProfileOptimizerAnalysis } from "@/lib/profile-optimizer";
import { isMissingSchemaError, warnLegacyFallback } from "@/lib/schema-compat";

export const ACTION_CATEGORIES = ["SKILL", "RESUME", "APTITUDE", "INTERVIEW", "ROADMAP", "PROJECT", "GITHUB", "LINKEDIN", "PROFILE", "JOB"] as const;
export const ACTION_PRIORITIES = ["HIGH", "MEDIUM", "LOW"] as const;

async function readOptionalActionSource<T>(
  studentProfileId: string,
  category: string,
  read: () => Promise<T>,
  fallback: T,
): Promise<{ value: T; retained: ActionDraft[] }> {
  try {
    return { value: await read(), retained: [] };
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    warnLegacyFallback(`action-center/${category.toLowerCase()}`, error);
    const saved = await prisma.careerAction.findMany({
      where: { studentProfileId, category, completed: false },
      select: {
        source: true,
        sourceId: true,
        title: true,
        description: true,
        category: true,
        priority: true,
        reason: true,
        actionUrl: true,
        estimatedMinutes: true,
      },
    });
    return { value: fallback, retained: saved };
  }
}

export async function buildActionDrafts(studentProfileId: string): Promise<ActionDraft[]> {
  const profile = await prisma.studentProfile.findUnique({
    where: { id: studentProfileId },
    select: {
      targetDomain: true,
      targetCareerId: true,
      targetCareer: { select: { title: true } },
    },
  });

  try {
    await refreshProjectRecommendations(studentProfileId);
  } catch {
    console.warn("Action generation is using saved project recommendations after a refresh failure.");
  }

  const [skillAnalysis, projectRecommendations, inProgressRoadmap, notStartedRoadmap, latestRoadmap, resume, interviews, github, linkedin, readiness, profileQuality, jobFollowUps] = await Promise.all([
    readOptionalActionSource(studentProfileId, "SKILL", () => getCurrentSkillGapAnalysis(studentProfileId), null),
    readOptionalActionSource(studentProfileId, "PROJECT", () => prisma.projectRecommendation.findMany({ where: { studentProfileId, status: { not: "COMPLETED" }, project: { is: { OR: [{ careerRoleId: profile?.targetCareerId ?? "" }, { careerRoleId: null }] } } }, include: { project: { select: { title: true, description: true, estimatedDuration: true } } }, orderBy: { relevanceScore: "desc" }, take: 3 }), []),
    prisma.learningRoadmap.findFirst({ where: { studentProfileId, careerRoleId: profile?.targetCareerId ?? "", status: "IN_PROGRESS" }, orderBy: { updatedAt: "desc" }, select: { status: true, updatedAt: true, tasks: { select: { id: true, title: true, description: true, category: true, source: true, skillId: true, status: true, dueDate: true, estimatedMinutes: true, priority: true } } } }),
    prisma.learningRoadmap.findFirst({ where: { studentProfileId, careerRoleId: profile?.targetCareerId ?? "", status: "NOT_STARTED" }, orderBy: { updatedAt: "desc" }, select: { status: true, updatedAt: true, tasks: { select: { id: true, title: true, description: true, category: true, source: true, skillId: true, status: true, dueDate: true, estimatedMinutes: true, priority: true } } } }),
    prisma.learningRoadmap.findFirst({ where: { studentProfileId, careerRoleId: profile?.targetCareerId ?? "" }, orderBy: { updatedAt: "desc" }, select: { status: true, updatedAt: true, tasks: { select: { id: true, title: true, description: true, category: true, source: true, skillId: true, status: true, dueDate: true, estimatedMinutes: true, priority: true } } } }),
    prisma.resume.findFirst({ where: { studentProfileId, targetCareerId: profile?.targetCareerId ?? "" }, orderBy: { createdAt: "desc" }, select: { id: true, analysis: { select: { atsScore: true } } } }),
    prisma.interviewSession.findMany({ where: { studentProfileId, status: "COMPLETED", score: { not: null } }, select: { score: true, technicalScore: true } }),
    prisma.gitHubConnection.findUnique({ where: { studentProfileId }, select: { repositories: { select: { id: true, name: true, hasReadme: true } } } }),
    prisma.linkedInProfile.findUnique({ where: { studentProfileId }, select: { id: true, skills: { select: { id: true } }, experience: { select: { id: true } }, education: { select: { id: true } } } }),
    calculateReadiness(studentProfileId),
    readOptionalActionSource(studentProfileId, "PROFILE", async () => (await getProfileOptimizerAnalysis(studentProfileId))?.report ?? null, null),
    readOptionalActionSource(
      studentProfileId,
      "JOB",
      () =>
        prisma.opportunityApplication.findMany({
          where: { studentProfileId, stage: { in: ["APPLIED", "ASSESSMENT", "INTERVIEW"] } },
          include: { jobListing: { select: { title: true } } },
          orderBy: { updatedAt: "desc" },
          take: 10,
        }),
      [] as { id: string; stage: string; appliedAt: Date | null; createdAt: Date; deadline: Date | null; jobListing: { title: string } }[],
    ),
  ]);

  const roadmap = selectPreferredRoadmap(
    [inProgressRoadmap, notStartedRoadmap, latestRoadmap].filter((item) => item !== null),
  );
  const uniqueRoadmapTasks = roadmap ? summarizeRoadmapTasks(roadmap.tasks).tasks : [];

  const drafts: ActionDraft[] = [];
  for (const gap of skillAnalysis.value?.result.skills.filter((skill) => skill.required && skill.severity !== "NONE") ?? []) {
    const priority = gap.priority === "ASSESSMENT_NEEDED" ? "HIGH" : gap.priority;
    drafts.push({
      source: `SKILL_GAP:${gap.skillId}`,
      sourceId: gap.skillId,
      title: gap.assessed ? `Improve ${gap.name} for your target career` : `Assess ${gap.name} for your target career`,
      description: gap.assessed
        ? `Your measured score is ${Math.round(gap.measuredScore ?? 0)}%; the role requirement is ${gap.requiredScore ?? "not specified"}%.`
        : `Your role analysis requires ${gap.name}, but there is no assessment evidence yet. Measure your current proficiency first.`,
      category: "SKILL",
      priority: priority as ActionDraft["priority"],
      reason: gap.assessed
        ? `${gap.name} is ${gap.severity.toLowerCase()} by the shared proficiency-gap rules.`
        : `${gap.name} is unverified, so an assessment is needed before the system can confirm a proficiency gap.`,
      actionUrl: "/dashboard/skills",
      estimatedMinutes: 45,
    });
  }

  for (const task of uniqueRoadmapTasks.filter((item) => item.status !== "COMPLETED")) {
    const details = roadmap?.tasks.find((candidate) => candidate.id === task.id);
    drafts.push({ source: `ROADMAP:${task.id}`, sourceId: task.id, title: `Complete ${task.title}`, description: details?.description ?? "Continue the next task in your learning roadmap.", category: "ROADMAP", priority: roadmapActionPriority(details?.priority ?? "MEDIUM"), reason: "This task is unfinished in your active learning roadmap.", actionUrl: "/dashboard/roadmap", estimatedMinutes: details?.estimatedMinutes ?? 30 });
  }

  for (const project of projectRecommendations.value) {
    drafts.push({ source: `PROJECT:${project.id}`, sourceId: project.id, title: `Build ${project.project.title}`, description: project.project.description ?? "Complete this project to strengthen your portfolio evidence.", category: "PROJECT", priority: "MEDIUM", reason: "This project is recommended for your career profile and is not yet completed.", actionUrl: "/dashboard/projects", estimatedMinutes: (project.project.estimatedDuration ?? 4) * 60 });
  }

  const atsScore = resume?.analysis?.atsScore;
  if (!resume || typeof atsScore !== "number" || atsScore < 70) drafts.push({ source: `RESUME:${resume?.id ?? "MISSING"}`, sourceId: resume?.id, title: "Improve resume ATS coverage", description: typeof atsScore === "number" ? `Your latest ATS score is ${formatScore(atsScore)}%. Improve the resume before applying broadly.` : "Upload and analyze a resume to understand your ATS readiness.", category: "RESUME", priority: "HIGH", reason: typeof atsScore === "number" ? "Your latest ATS score is below the 70% readiness target." : "No analyzed resume is available yet.", actionUrl: "/dashboard/resume", estimatedMinutes: 30 });

  const interviewScores = interviews.map((item) => item.score).filter((score): score is number => score !== null);
  if (!interviewScores.length || Math.round(interviewScores.reduce((sum, score) => sum + score, 0) / interviewScores.length) < 70) drafts.push({ source: "INTERVIEW:TECHNICAL", title: "Practice a technical mock interview", description: "Complete two focused mock interviews and review the feedback after each attempt.", category: "INTERVIEW", priority: "HIGH", reason: interviewScores.length ? "Your completed interview average is below the 70% readiness target." : "No completed mock interview is available yet.", actionUrl: "/dashboard/interview", estimatedMinutes: 60 });

  if (!readiness.metrics.aptitude.available || readiness.metrics.aptitude.score < 65) drafts.push({ source: "APTITUDE:PRACTICE", title: "Practice aptitude questions", description: "Complete a focused aptitude assessment to improve problem-solving readiness.", category: "APTITUDE", priority: "MEDIUM", reason: readiness.metrics.aptitude.explanation, actionUrl: "/dashboard/aptitude", estimatedMinutes: 30 });

  if (!github || github.repositories.some((repo) => !repo.hasReadme)) drafts.push({ source: "GITHUB:README", title: "Improve documentation for your repositories", description: "Add clear README documentation to your top repositories so your technical evidence is easier to evaluate.", category: "GITHUB", priority: "MEDIUM", reason: github ? "At least one connected repository is missing a README." : "GitHub is not connected yet.", actionUrl: "/dashboard/github", estimatedMinutes: 30 });

  const linkedinComplete = linkedin && linkedin.skills.length > 0 && linkedin.experience.length > 0 && linkedin.education.length > 0;
  if (!linkedinComplete) drafts.push({ source: "LINKEDIN:PROFILE_COMPLETION", sourceId: linkedin?.id, title: "Complete your LinkedIn profile", description: "Add the missing profile evidence that helps recruiters understand your skills and experience.", category: "LINKEDIN", priority: "LOW", reason: linkedin ? "Your LinkedIn profile is missing skills, experience, or education evidence." : "No LinkedIn profile has been imported yet.", actionUrl: "/dashboard/linkedin", estimatedMinutes: 20 });

  const quality = profileQuality.value;
  const presentation = quality?.categories.find((category) => category.key === "presentation");
  const projectEvidence = quality?.categories.find((category) => category.key === "projects");
  if (presentation && presentation.score < 70) {
    drafts.push({
      source: "PROFILE:PRESENTATION",
      title: "Improve your professional headline and summary",
      description: "Use the Profile Optimizer to draft a more specific headline and summary, then review before saving.",
      category: "PROFILE",
      priority: presentation.score < 45 ? "HIGH" : "MEDIUM",
      reason: presentation.issues[0]?.detail ?? "Your professional presentation score is below the profile-quality target.",
      actionUrl: "/dashboard/profile-optimization",
      estimatedMinutes: 20,
    });
  }
  if (projectEvidence && projectEvidence.score < 60 && (quality.editable.projects.length > 0 || quality.missingEvidence.includes("Project evidence"))) {
    drafts.push({
      source: "PROFILE:PROJECT_EVIDENCE",
      title: "Strengthen portfolio project evidence",
      description: "Add or expand project problem, solution, technology, and outcome details in the Profile Optimizer.",
      category: "PROFILE",
      priority: "MEDIUM",
      reason: projectEvidence.issues[0]?.detail ?? "Project evidence is a major missing signal for your target role.",
      actionUrl: "/dashboard/profile-optimization",
      estimatedMinutes: 30,
    });
  }

  const followUpCutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  for (const application of jobFollowUps.value) {
    const appliedAt = application.appliedAt ?? application.createdAt;
    const deadlinePassed = application.deadline !== null && application.deadline.getTime() < Date.now();
    const awaitingReply = appliedAt.getTime() < followUpCutoff && !deadlinePassed;
    if (!deadlinePassed && !awaitingReply) continue;
    drafts.push({
      source: `JOB:${application.id}`,
      sourceId: application.id,
      title: `Follow up on your ${application.jobListing.title} application`,
      description: deadlinePassed
        ? "The deadline recorded for this application has passed — confirm the outcome and update the stage."
        : "It has been over a week since you applied. Check the employer portal for updates and record the outcome.",
      category: "JOB",
      priority: deadlinePassed ? "HIGH" : "MEDIUM",
      reason: "Your tracked application is awaiting a recorded outcome.",
      actionUrl: "/dashboard/jobs",
      estimatedMinutes: 10,
    });
  }

  drafts.push(...skillAnalysis.retained, ...projectRecommendations.retained, ...profileQuality.retained, ...jobFollowUps.retained);

  return drafts;
}

export async function generateActions(studentProfileId: string) {
  const drafts = await buildActionDrafts(studentProfileId);
  const operations = buildCareerActionTransaction(prisma.careerAction, studentProfileId, drafts);

  // Keep stale-action deletion, regeneration, and the returned snapshot in one commit.
  const results = await prisma.$transaction(operations);
  return results[results.length - 1] as Awaited<ReturnType<typeof prisma.careerAction.findMany>>;
}

export async function getActionCenter(studentProfileId: string) {
  const [actions, readiness] = await Promise.all([prisma.careerAction.findMany({ where: { studentProfileId, category: { notIn: ["JOB", "APPLICATION"] } }, orderBy: [{ completed: "asc" }, { priority: "asc" }, { updatedAt: "desc" }] }), calculateReadiness(studentProfileId)]);
  return { actions, readiness };
}
