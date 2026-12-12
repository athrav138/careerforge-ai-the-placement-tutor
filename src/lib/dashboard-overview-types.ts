// Shared types and pure aggregation helpers for the dashboard overview.
// This module must stay free of server-only imports and Prisma so it can be
// used by the API service, UI components, and unit tests.

import type { ReadinessProfile } from "@/lib/readiness";

export type OverviewSectionStatus = "ready" | "empty" | "error";

export interface OverviewSection<T> {
  status: OverviewSectionStatus;
  data: T | null;
}

export interface DashboardStudent {
  name: string;
  email: string;
  onboardingComplete: boolean;
}

export interface DashboardProfileData {
  college: string;
  degree: string;
  branch: string;
  year: string;
  cgpa: string;
  targetRole: string;
  targetCareerTitle: string | null;
  profileCompletion: number;
  updatedAt: string | null;
}

export interface DashboardCareerData {
  analysis: {
    role: string;
    matchPercentage: number | null;
    matchedSkills: string[];
    missingSkills: string[];
    recommendations: string[];
    analyzedAt: string;
  } | null;
  topGaps: { skill: string; gapLevel: string; priority: string }[];
  roleRecommendations: {
    roleId: string;
    role: string;
    matchScore: number;
    evidenceMatchScore?: number | null;
    evidenceCoverage?: number | null;
    explanation: string;
    supportedSkills: string[];
    declaredUnverifiedSkills: string[];
    missingSkills: string[];
    assessmentEvidence: { skill: string; score: number }[];
    portfolioEvidence: string[];
    resumeEvidence: string[];
    assessedSkills?: string[];
    demonstratedSkills?: string[];
    evidenceSources?: { skill: string; source: string; observedAt: string | null; detail?: string }[];
    nextActions: { skill: string; action: string; href: string }[];
  }[];
}

export interface DashboardSkillData {
  performances: {
    skill: string;
    accuracy: number;
    classification: string;
    priority: string;
    lastAssessedAt: string | null;
  }[];
  strongCount: number;
  averageCount: number;
  weakCount: number;
}

export interface DashboardRoadmapData {
  title: string;
  status: string;
  progress: number;
  targetDate: string | null;
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  notStartedTasks: number;
  phases: { category: string; total: number; completed: number }[];
  nextTask: { title: string; status: string; priority: string; estimatedMinutes: number | null } | null;
}

export interface DashboardResumeData {
  fileName: string;
  status: string;
  uploadedAt: string;
  analysis: {
    atsScore: number;
    sectionScore: number | null;
    matchedSkills: string[];
    missingSkills: string[];
    recommendations: string[];
    analyzedAt: string;
  } | null;
}

export interface DashboardAptitudeData {
  attemptsCompleted: number;
  latestScore: number | null;
  latestAt: string | null;
  averageScore: number | null;
  accuracy: number | null;
  strongestCategory: string | null;
  weakestCategory: string | null;
  recent: { title: string; percentage: number; completedAt: string | null }[];
}

export interface DashboardInterviewData {
  completedCount: number;
  averageScore: number | null;
  averageTechnical: number | null;
  averageCommunication: number | null;
  latest: { type: string; score: number; completedAt: string | null } | null;
  improvements: string[];
}

export interface DashboardProjectsData {
  recommended: number;
  inProgress: number;
  completed: number;
  recent: { title: string; status: string; relevanceScore: number; completedAt: string | null }[];
}

export interface DashboardActionsData {
  items: {
    id: string;
    title: string;
    description: string;
    category: string;
    priority: string;
    actionUrl: string | null;
    estimatedMinutes: number | null;
    completed: boolean;
  }[];
  pendingCount: number;
  completedCount: number;
}

export interface DashboardMentorData {
  conversationCount: number;
  lastInteractionAt: string | null;
  suggestedTopics: string[];
}

export interface DashboardIntegrationsData {
  github: {
    connected: boolean;
    username: string | null;
    isActive: boolean;
    repositoryCount: number;
    skillEvidenceCount: number;
    lastSyncedAt: string | null;
  } | null;
  linkedin: {
    connected: boolean;
    name: string | null;
    headline: string | null;
    skillCount: number;
    experienceCount: number;
    educationCount: number;
    lastSyncedAt: string | null;
  } | null;
}

export interface DashboardStats {
  skillsAssessed: number;
  skillsStrong: number;
  skillsAverage: number;
  skillsWeak: number;
  aptitudeAttempts: number;
  aptitudeAverage: number | null;
  aptitudeAccuracy: number | null;
  interviewsCompleted: number;
  interviewAverage: number | null;
  projectsRecommended: number;
  projectsInProgress: number;
  projectsCompleted: number;
  resumeAtsScore: number | null;
  roadmapProgress: number | null;
  roadmapTasksTotal: number;
  roadmapTasksCompleted: number;
  readinessScore: number | null;
  readinessCoverage: number;
  readinessCategory: string;
}

export interface DashboardOverview {
  generatedAt: string;
  student: DashboardStudent;
  profile: OverviewSection<DashboardProfileData>;
  readiness: OverviewSection<ReadinessProfile>;
  stats: OverviewSection<DashboardStats>;
  career: OverviewSection<DashboardCareerData>;
  skills: OverviewSection<DashboardSkillData>;
  roadmap: OverviewSection<DashboardRoadmapData>;
  resume: OverviewSection<DashboardResumeData>;
  aptitude: OverviewSection<DashboardAptitudeData>;
  interview: OverviewSection<DashboardInterviewData>;
  projects: OverviewSection<DashboardProjectsData>;
  actions: OverviewSection<DashboardActionsData>;
  mentor: OverviewSection<DashboardMentorData>;
  integrations: OverviewSection<DashboardIntegrationsData>;
}

// ─── Pure aggregation helpers (unit-tested) ─────────────────────────────────

const TASK_PRIORITY_RANK: Record<string, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

export interface RoadmapTaskLike {
  title: string;
  status: string;
  priority: string;
  estimatedMinutes: number | null;
  category?: string | null;
  createdAt?: string | Date;
}

export function roadmapTaskPriorityRank(priority: string): number {
  return TASK_PRIORITY_RANK[priority] ?? 4;
}

export function nextRoadmapTask<T extends RoadmapTaskLike>(tasks: T[]): T | null {
  const open = tasks
    .filter((task) => task.status !== "COMPLETED")
    .sort((a, b) => {
      const rank = roadmapTaskPriorityRank(a.priority) - roadmapTaskPriorityRank(b.priority);
      if (rank !== 0) return rank;
      return new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime();
    });
  return open[0] ?? null;
}

export function roadmapPhases(tasks: { category: string | null | undefined; status: string }[]) {
  const map = new Map<string, { category: string; total: number; completed: number }>();
  for (const task of tasks) {
    const category = task.category?.trim() || "GENERAL";
    const phase = map.get(category) ?? { category, total: 0, completed: 0 };
    phase.total += 1;
    if (task.status === "COMPLETED") phase.completed += 1;
    map.set(category, phase);
  }
  return [...map.values()];
}

export interface SkillPerformanceLike {
  skill: { name: string } | string;
  accuracy: number;
  classification: string;
  priority: string;
  lastAssessedAt?: string | Date;
}

function skillNameOf(performance: SkillPerformanceLike): string {
  return typeof performance.skill === "string" ? performance.skill : performance.skill.name;
}

export function summarizeSkills(perfs: SkillPerformanceLike[], limit = 8): DashboardSkillData {
  const performances = perfs
    .map((perf) => ({
      skill: skillNameOf(perf),
      accuracy: perf.accuracy,
      classification: perf.classification,
      priority: perf.priority,
      lastAssessedAt: perf.lastAssessedAt ? new Date(perf.lastAssessedAt).toISOString() : null,
    }))
    .sort((a, b) => {
      const rank = { CRITICAL: 0, HIGH: 1, WEAK: 2, DEVELOPING: 3, AVERAGE: 4, STRONG: 5 } as Record<string, number>;
      const ar = rank[a.classification] ?? 6;
      const br = rank[b.classification] ?? 6;
      if (ar !== br) return ar - br;
      return a.accuracy - b.accuracy;
    })
    .slice(0, limit);
  return {
    performances,
    strongCount: perfs.filter((p) => p.classification === "STRONG").length,
    averageCount: perfs.filter((p) => p.classification === "AVERAGE").length,
    weakCount: perfs.filter((p) => ["CRITICAL", "WEAK", "DEVELOPING"].includes(p.classification)).length,
  };
}

export interface AptitudeAttemptLike {
  percentage: number | null;
  correctAnswers: number | null;
  incorrectAnswers: number | null;
  completedAt: string | Date | null;
  assessment: { title: string; category: string };
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value * 100) / 100));
}

export function summarizeAptitude(attempts: AptitudeAttemptLike[]): DashboardAptitudeData {
  const completed = attempts.filter((a) => typeof a.percentage === "number");
  if (completed.length === 0) {
    return {
      attemptsCompleted: 0,
      latestScore: null,
      latestAt: null,
      averageScore: null,
      accuracy: null,
      strongestCategory: null,
      weakestCategory: null,
      recent: [],
    };
  }
  const scores = completed.map((a) => a.percentage as number);
  const latest = completed[0];
  const totalCorrect = completed.reduce((sum, a) => sum + (a.correctAnswers ?? 0), 0);
  const totalAttempted = completed.reduce((sum, a) => sum + (a.correctAnswers ?? 0) + (a.incorrectAnswers ?? 0), 0);
  const byCategory = new Map<string, { total: number; count: number }>();
  for (const attempt of completed) {
    const cat = attempt.assessment.category;
    const entry = byCategory.get(cat) ?? { total: 0, count: 0 };
    entry.total += attempt.percentage as number;
    entry.count += 1;
    byCategory.set(cat, entry);
  }
  const categories = [...byCategory.entries()]
    .map(([category, v]) => ({ category, average: v.total / v.count, count: v.count }))
    .filter((c) => c.count >= 1);
  const sorted = [...categories].sort((a, b) => b.average - a.average);
  return {
    attemptsCompleted: completed.length,
    latestScore: clampScore(latest.percentage as number),
    latestAt: latest.completedAt ? new Date(latest.completedAt).toISOString() : null,
    averageScore: clampScore(scores.reduce((s, v) => s + v, 0) / scores.length),
    accuracy: totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : null,
    strongestCategory: sorted.length > 1 ? sorted[0].category : sorted[0]?.category ?? null,
    weakestCategory: sorted.length > 1 ? sorted[sorted.length - 1].category : null,
    recent: completed.slice(0, 5).map((a) => ({
      title: a.assessment.title,
      percentage: clampScore(a.percentage as number),
      completedAt: a.completedAt ? new Date(a.completedAt).toISOString() : null,
    })),
  };
}

export interface InterviewSessionLike {
  interviewType: string;
  score: number | null;
  technicalScore: number | null;
  communicationScore: number | null;
  completedAt: string | Date | null;
  answers?: { evaluation?: { improvements?: string[] | null } | null }[];
}

export function summarizeInterviews(sessions: InterviewSessionLike[]): DashboardInterviewData {
  const completed = sessions.filter((s) => typeof s.score === "number");
  if (completed.length === 0) {
    return { completedCount: 0, averageScore: null, averageTechnical: null, averageCommunication: null, latest: null, improvements: [] };
  }
  const avg = (values: (number | null)[]) => {
    const nums = values.filter((v): v is number => typeof v === "number");
    return nums.length ? Math.round((nums.reduce((s, v) => s + v, 0) / nums.length) * 100) / 100 : null;
  };
  const latest = completed[0];
  const improvements = (latest.answers ?? [])
    .flatMap((a) => a.evaluation?.improvements ?? [])
    .filter((item, index, arr) => arr.indexOf(item) === index)
    .slice(0, 3);
  return {
    completedCount: completed.length,
    averageScore: avg(completed.map((s) => s.score)),
    averageTechnical: avg(completed.map((s) => s.technicalScore)),
    averageCommunication: avg(completed.map((s) => s.communicationScore)),
    latest: { type: latest.interviewType, score: latest.score as number, completedAt: latest.completedAt ? new Date(latest.completedAt).toISOString() : null },
    improvements,
  };
}

export interface ProjectRecommendationLike {
  status: string;
  relevanceScore: number;
  completedAt: string | Date | null;
  project: { title: string };
}

export function summarizeProjects(recs: ProjectRecommendationLike[]): DashboardProjectsData {
  const byStatus = (status: string) => recs.filter((r) => r.status === status).length;
  return {
    recommended: byStatus("RECOMMENDED"),
    inProgress: byStatus("IN_PROGRESS"),
    completed: byStatus("COMPLETED"),
    recent: [...recs]
      .sort((a, b) => new Date(b.completedAt ?? 0).getTime() - new Date(a.completedAt ?? 0).getTime())
      .slice(0, 5)
      .map((r) => ({
        title: r.project.title,
        status: r.status,
        relevanceScore: r.relevanceScore,
        completedAt: r.completedAt ? new Date(r.completedAt).toISOString() : null,
      })),
  };
}

