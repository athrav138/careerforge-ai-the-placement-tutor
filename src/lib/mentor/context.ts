import "server-only";

import { calculateReadiness } from "@/lib/readiness";
import { careerHeadlineScore } from "@/lib/career-analysis-compat";
import { prisma } from "@/lib/prisma";
import { getCurrentSkillGapAnalysis } from "@/lib/skill-gap-service";
import { getProfileOptimizerAnalysis } from "@/lib/profile-optimizer";
import type { MentorAction, MentorContext } from "@/lib/mentor/types";

const priorityOrder: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

async function optional<T>(label: string, work: () => Promise<T>): Promise<T | null> {
  try {
    return await work();
  } catch (error) {
    console.warn(`Mentor context skipped ${label}:`, error instanceof Error ? error.message : error);
    return null;
  }
}

const MODULE_ACTIONS: MentorAction[] = [
  { type: "SKILL_GAP", id: "skills", label: "Open Skill Gap Analysis", href: "/dashboard/skills" },
  { type: "PROFILE", id: "profile-optimization", label: "Open Profile & Placement Readiness", href: "/dashboard/profile-optimization" },
  { type: "APTITUDE", id: "aptitude", label: "Start Aptitude Practice", href: "/dashboard/aptitude" },
  { type: "INTERVIEW", id: "interview", label: "Open Mock Interview", href: "/dashboard/interview" },
  { type: "RESUME", id: "resume", label: "Review Resume Analysis", href: "/dashboard/resume" },
  { type: "PORTFOLIO", id: "portfolio", label: "Review Portfolio Projects", href: "/dashboard/portfolio" },
  { type: "CAREER_FIT", id: "career-fit", label: "Review Career Fit", href: "/dashboard/career" },
  { type: "ACTION_CENTER", id: "action-center", label: "Open Placement Action Center", href: "/dashboard/placement-preparation" },
];

export async function buildMentorContext(studentProfileId: string): Promise<MentorContext> {
  const [profile, readiness, skillGapAnalysis, profileQualityResult] = await Promise.all([
    prisma.studentProfile.findUnique({
      where: { id: studentProfileId },
      select: {
        mentorTone: true,
        careerGoal: true,
        targetDomain: true,
        targetCareer: { select: { title: true } },
        careerAnalyses: { orderBy: { createdAt: "desc" }, take: 1, select: { matchPercentage: true, evidenceMatchScore: true, declaredSkillCoverage: true, scoringVersion: true, missingSkills: true } },
        resumes: { where: { status: "ANALYZED" }, orderBy: { createdAt: "desc" }, take: 1, select: { analysis: { select: { atsScore: true, missingSkills: true, recommendations: true } } } },
        assessmentAttempts: { where: { status: "COMPLETED" }, orderBy: { completedAt: "desc" }, take: 1, select: { percentage: true } },
        aptitudeAttempts: { orderBy: { createdAt: "desc" }, take: 1, select: { accuracy: true, score: true } },
        skillPerformances: { orderBy: { accuracy: "asc" }, take: 5, select: { accuracy: true, classification: true, skill: { select: { name: true } } } },
        learningRoadmaps: { orderBy: { updatedAt: "desc" }, take: 1, select: { progress: true, tasks: { select: { id: true, title: true, priority: true, source: true, status: true } } } },
        projectRecommendations: { orderBy: { relevanceScore: "desc" }, take: 8, select: { id: true, status: true, project: { select: { title: true } } } },
        interviewSessions: { where: { status: "COMPLETED", score: { not: null } }, select: { score: true, answers: { select: { evaluation: { select: { relevance: true, technicalAccuracy: true, completeness: true, clarity: true, professionalism: true } } } } } },
      },
    }),
    calculateReadiness(studentProfileId),
    optional("skill-gap", () => getCurrentSkillGapAnalysis(studentProfileId)),
    optional("profile-quality", () => getProfileOptimizerAnalysis(studentProfileId)),
  ]);

  if (!profile) throw new Error("Student profile not found.");
  const analysis = profile.careerAnalyses[0];
  const resume = profile.resumes[0]?.analysis;
  const roadmap = profile.learningRoadmaps[0];
  const weakSkills = profile.skillPerformances
    .filter((item) => ["CRITICAL", "WEAK", "DEVELOPING"].includes(item.classification))
    .map((item) => ({ name: item.skill.name, accuracy: Math.round(item.accuracy), classification: item.classification }));
  const roadmapTasks = roadmap?.tasks ?? [];
  const priorityTasks = roadmapTasks
    .filter((task) => task.status !== "COMPLETED")
    .sort((left, right) => (priorityOrder[left.priority] ?? 9) - (priorityOrder[right.priority] ?? 9))
    .slice(0, 4);
  const completedInterviews = profile.interviewSessions;
  const averageScore = completedInterviews.length
    ? Math.round(completedInterviews.reduce((total, interview) => total + (interview.score ?? 0), 0) / completedInterviews.length)
    : null;
  const evaluations = completedInterviews.flatMap((interview) => interview.answers.map((answer) => answer.evaluation).filter(Boolean));
  const dimensions = ["relevance", "technicalAccuracy", "completeness", "clarity", "professionalism"] as const;
  const weakestDimension = evaluations.length
    ? dimensions.reduce((weakest, dimension) => {
        const average = evaluations.reduce((total, evaluation) => total + (evaluation?.[dimension] ?? 0), 0) / evaluations.length;
        const weakestAverage = evaluations.reduce((total, evaluation) => total + (evaluation?.[weakest] ?? 0), 0) / evaluations.length;
        return average < weakestAverage ? dimension : weakest;
      })
    : null;

  const gapResult = skillGapAnalysis?.result ?? null;
  const gapRows = gapResult?.skills ?? [];
  const skillGaps = gapResult
    ? {
        careerTitle: skillGapAnalysis?.careerTitle ?? profile.targetCareer?.title ?? null,
        requiredSkillCount: gapResult.requiredSkillCount,
        coveragePercentage: gapResult.coveragePercentage,
        highPriorityCount: gapResult.highPriorityCount,
        topGaps: gapRows
          .filter((skill) => skill.required && (skill.severity === "HIGH" || skill.severity === "MEDIUM" || skill.severity === "UNVERIFIED"))
          .slice(0, 8)
          .map((skill) => ({
            name: skill.name,
            severity: skill.severity,
            priority: skill.priority,
            measuredScore: skill.measuredScore,
            requiredScore: skill.requiredScore,
            declared: skill.declared,
            assessed: skill.assessed,
          })),
        skillsNeedingAssessment: gapRows
          .filter((skill) => skill.required && skill.priority === "ASSESSMENT_NEEDED")
          .slice(0, 5)
          .map((skill) => skill.name),
      }
    : null;

  const qualityReport = profileQualityResult?.report ?? null;
  const profileQuality = qualityReport
    ? {
        overallScore: qualityReport.score,
        categories: qualityReport.categories.map((category) => ({ key: category.key, label: category.label, score: category.score })),
        strengths: qualityReport.strengths.slice(0, 5),
        topRecommendations: qualityReport.recommendations.slice(0, 5).map((item) => ({ title: item.title, detail: item.detail.slice(0, 300), href: item.href })),
        missingEvidence: qualityReport.missingEvidence.slice(0, 8),
      }
    : null;

  const actionCandidates: MentorAction[] = [
    ...MODULE_ACTIONS,
    ...priorityTasks.map((task) => ({ type: "ROADMAP_TASK" as const, id: task.id, label: `Complete ${task.title}`, href: "/dashboard/roadmap" })),
    ...profile.projectRecommendations.filter((recommendation) => recommendation.status !== "COMPLETED").slice(0, 3).map((recommendation) => ({ type: "PROJECT" as const, id: recommendation.id, label: `Work on ${recommendation.project.title}`, href: "/dashboard/projects" })),
    ...readiness.recommendations.map((recommendation) => ({ type: "READINESS" as const, id: recommendation.id, label: recommendation.title, href: recommendation.href })),
  ];

  return {
    mentorTone: profile.mentorTone === "DIRECT" || profile.mentorTone === "DETAILED" ? profile.mentorTone : "SUPPORTIVE",
    career: {
      title: profile.targetCareer?.title ?? profile.targetDomain ?? null,
      goal: profile.careerGoal,
      matchPercentage: analysis ? careerHeadlineScore(analysis).score : null,
      matchScoreBasis: analysis ? careerHeadlineScore(analysis).basis : null,
      missingSkills: analysis?.missingSkills ?? [],
    },
    resume: { atsScore: resume?.atsScore ?? null, missingSkills: resume?.missingSkills ?? [], recommendations: resume?.recommendations.slice(0, 3) ?? [] },
    aptitude: { latestScore: profile.assessmentAttempts[0]?.percentage ?? profile.aptitudeAttempts[0]?.accuracy ?? profile.aptitudeAttempts[0]?.score ?? null, weakSkills },
    roadmap: {
      progress: roadmap?.progress ?? null,
      totalTasks: roadmapTasks.length,
      completedTasks: roadmapTasks.filter((task) => task.status === "COMPLETED").length,
      priorityTasks: priorityTasks.map(({ title, priority, source }) => ({ title, priority, source })),
    },
    projects: { recommended: profile.projectRecommendations.filter((recommendation) => recommendation.status !== "COMPLETED").map((recommendation) => recommendation.project.title), completed: profile.projectRecommendations.filter((recommendation) => recommendation.status === "COMPLETED").map((recommendation) => recommendation.project.title) },
    interview: { completedCount: completedInterviews.length, averageScore, weakestDimension },
    readiness: { overallScore: readiness.overallScore, weakSkillCount: readiness.weakSkillCount, recommendations: readiness.recommendations.map(({ title, detail }) => ({ title, detail })) },
    skillGaps,
    profileQuality,
    actionCandidates,
  };
}
