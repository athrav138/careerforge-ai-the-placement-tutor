export type ReadinessRecommendation = { id: string; title: string; detail: string; href: string };

export type PreparationViewState = "loading" | "error" | "empty" | "populated";

export function getPreparationViewState(input: {
  loading: boolean;
  hasData: boolean;
  error: boolean;
  empty: boolean;
}): PreparationViewState {
  if (input.loading) return "loading";
  if (input.error && !input.hasData) return "error";
  if (!input.hasData || input.empty) return "empty";
  return "populated";
}

export type RoadmapTaskEvidence = {
  id: string;
  title: string;
  category: string | null;
  source: string | null;
  skillId: string | null;
  status: string;
  dueDate: Date | string | null;
};

export type RoadmapProgress = {
  tasks: RoadmapTaskEvidence[];
  totalTaskCount: number;
  completedTaskCount: number;
  openTaskCount: number;
  overdueTaskCount: number;
  progress: number | null;
};

export type RoadmapLike<TTask extends RoadmapTaskEvidence = RoadmapTaskEvidence> = {
  status: string;
  updatedAt: Date | string;
  tasks: TTask[];
};

/** Prefer the latest active roadmap; use a completed roadmap only if none are active. */
export function selectPreferredRoadmap<T extends RoadmapLike>(roadmaps: T[]): T | null {
  const latest = (items: T[]) => [...items].sort((a, b) => dateTime(b.updatedAt) - dateTime(a.updatedAt))[0] ?? null;
  return latest(roadmaps.filter((roadmap) => roadmap.status === "IN_PROGRESS"))
    ?? latest(roadmaps.filter((roadmap) => roadmap.status === "NOT_STARTED"))
    ?? latest(roadmaps);
}

const TASK_STATUS_RANK: Record<string, number> = {
  NOT_STARTED: 0,
  IN_PROGRESS: 1,
  COMPLETED: 2,
};

function normalized(value: string) {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

function roadmapTaskKey(task: RoadmapTaskEvidence) {
  return [normalized(task.title), normalized(task.category ?? ""), normalized(task.source ?? ""), task.skillId ?? ""]
    .join("|");
}

/** Count eligible, semantically unique roadmap tasks using their persisted status. */
export function summarizeRoadmapTasks(tasks: RoadmapTaskEvidence[], now = new Date()): RoadmapProgress {
  const byKey = new Map<string, RoadmapTaskEvidence>();
  for (const task of tasks) {
    if (!(task.status in TASK_STATUS_RANK)) continue;
    const key = roadmapTaskKey(task);
    const current = byKey.get(key);
    if (!current || TASK_STATUS_RANK[task.status] > TASK_STATUS_RANK[current.status]) {
      byKey.set(key, task);
    }
  }

  const uniqueTasks = [...byKey.values()];
  const completedTaskCount = uniqueTasks.filter((task) => task.status === "COMPLETED").length;
  const openTasks = uniqueTasks.filter((task) => task.status !== "COMPLETED");
  const overdueTaskCount = openTasks.filter((task) => task.dueDate !== null && new Date(task.dueDate).getTime() < now.getTime()).length;
  const totalTaskCount = uniqueTasks.length;

  return {
    tasks: uniqueTasks,
    totalTaskCount,
    completedTaskCount,
    openTaskCount: openTasks.length,
    overdueTaskCount,
    progress: totalTaskCount > 0 ? Math.round((completedTaskCount / totalTaskCount) * 100) : null,
  };
}

/** Return the newest analysis for the selected target role; analyses for other roles are ignored. */
export function selectCurrentCareerAnalysis<T extends { careerRoleId: string; createdAt: Date | string }>(
  analyses: T[],
  targetCareerId: string | null,
): T | null {
  if (!targetCareerId) return null;
  return analyses
    .filter((analysis) => analysis.careerRoleId === targetCareerId)
    .sort((a, b) => dateTime(b.createdAt) - dateTime(a.createdAt))[0] ?? null;
}

function dateTime(value: Date | string) {
  return value instanceof Date ? value.getTime() : Date.parse(value);
}

export type PreparationActionRecord = {
  id: string;
  title: string;
  description: string;
  reason: string;
  category: string;
  priority: string;
  actionUrl: string | null;
  estimatedMinutes: number | null;
  completed: boolean;
  source: string;
};

export type PreparationEvidenceMetric = { score: number; available: boolean; explanation: string };

export const PREPARATION_DIMENSIONS = [
  "career", "skills", "resume", "aptitude", "interview", "learning", "projects", "github", "linkedin",
] as const;

export function preparationEvidenceRows(metrics: Record<string, PreparationEvidenceMetric>) {
  return PREPARATION_DIMENSIONS.map((dimension) => {
    const metric = metrics[dimension];
    return {
      dimension,
      score: metric?.available ? metric.score : null,
      explanation: metric?.explanation ?? "No assessment evidence is available yet.",
    };
  });
}

export function summarizeCareerSkillGaps(
  analysis: { matchedSkills: string[]; missingSkills: string[] } | null,
  weakSkills: { skill: string; accuracy: number; classification: string }[],
  strongSkills: string[],
) {
  return {
    matched: analysis?.matchedSkills ?? [],
    missing: analysis?.missingSkills ?? [],
    weak: weakSkills,
    strong: strongSkills,
  };
}

export type PreparationActionItem = {
  id: string;
  title: string;
  description: string;
  reason: string;
  href: string;
  priority: "HIGH" | "MEDIUM" | "LOW";
  category: string;
  estimatedMinutes: number | null;
  source: "CAREER_ACTION" | "READINESS";
  completed: false;
};

const CATEGORY_DESTINATIONS: Record<string, string> = {
  SKILL: "/dashboard/skills",
  RESUME: "/dashboard/resume",
  APTITUDE: "/dashboard/aptitude",
  INTERVIEW: "/dashboard/interview",
  ROADMAP: "/dashboard/roadmap",
  PROJECT: "/dashboard/projects",
  GITHUB: "/dashboard/github",
  LINKEDIN: "/dashboard/linkedin",
  PROFILE: "/dashboard/profile",
  CAREER: "/dashboard/career",
  JOB: "/dashboard/jobs",
};

const CATEGORY_DURATIONS: Record<string, number> = {
  SKILL: 45,
  RESUME: 30,
  APTITUDE: 30,
  INTERVIEW: 60,
  ROADMAP: 30,
  PROJECT: 120,
  GITHUB: 30,
  LINKEDIN: 20,
  PROFILE: 20,
  CAREER: 45,
  JOB: 10,
};

const READINESS_DESTINATIONS: Record<string, string> = {
  resume: "/dashboard/resume",
  aptitude: "/dashboard/aptitude",
  skills: "/dashboard/skills",
  roadmap: "/dashboard/roadmap",
  interview: "/dashboard/interview",
  career: "/dashboard/career",
  github: "/dashboard/github",
  linkedin: "/dashboard/linkedin",
};

const READINESS_PRIORITIES: Record<string, PreparationActionItem["priority"]> = {
  resume: "HIGH",
  aptitude: "MEDIUM",
  skills: "HIGH",
  roadmap: "MEDIUM",
  interview: "HIGH",
  career: "MEDIUM",
  github: "MEDIUM",
  linkedin: "LOW",
};

const READINESS_DURATIONS: Record<string, number> = {
  resume: 30,
  aptitude: 30,
  skills: 45,
  roadmap: 30,
  interview: 60,
  career: 45,
  github: 30,
  linkedin: 20,
};

const PRIORITY_RANK = { HIGH: 0, MEDIUM: 1, LOW: 2 } as const;

export function roadmapActionPriority(priority: string): PreparationActionItem["priority"] {
  if (priority === "CRITICAL" || priority === "HIGH") return "HIGH";
  if (priority === "LOW") return "LOW";
  return "MEDIUM";
}

function normalizePriority(priority: string): PreparationActionItem["priority"] {
  if (priority === "HIGH" || priority === "LOW") return priority;
  return "MEDIUM";
}

function actionKey(title: string, href: string) {
  return `${normalized(title)}|${href.toLocaleLowerCase()}`;
}

const SAFE_INTERNAL_ACTION_HREF = /^\/dashboard(\/[\w\-/[\]]*)?$/;

function safeActionHref(action: PreparationActionRecord) {
  const fallback = CATEGORY_DESTINATIONS[action.category] ?? "/dashboard/placement-preparation";
  // Action URLs are server-generated; accept any internal dashboard path so
  // module-specific destinations (e.g. /dashboard/profile-optimization,
  // /dashboard/jobs) survive, while external or malformed URLs fall back.
  if (typeof action.actionUrl === "string" && SAFE_INTERNAL_ACTION_HREF.test(action.actionUrl)) {
    return action.actionUrl;
  }
  return fallback;
}

/**
 * Merge persisted actions with readiness recommendations. Dedupe only the same
 * normalized title and destination, so distinct useful actions in a category remain.
 */
export function buildPreparationActionItems(
  actions: PreparationActionRecord[],
  recommendations: ReadinessRecommendation[],
): PreparationActionItem[] {
  const byKey = new Map<string, PreparationActionItem>();

  for (const action of actions) {
    if (action.completed) continue;
    const href = safeActionHref(action);
    const item: PreparationActionItem = {
      id: action.id,
      title: action.title,
      description: action.description,
      reason: action.reason,
      href,
      priority: normalizePriority(action.priority),
      category: action.category,
      estimatedMinutes: action.estimatedMinutes && action.estimatedMinutes > 0
        ? action.estimatedMinutes
        : CATEGORY_DURATIONS[action.category] ?? 30,
      source: "CAREER_ACTION",
      completed: false,
    };
    const key = actionKey(item.title, item.href);
    const existing = byKey.get(key);
    if (!existing || PRIORITY_RANK[item.priority] < PRIORITY_RANK[existing.priority]) byKey.set(key, item);
  }

  for (const recommendation of recommendations) {
    const href = READINESS_DESTINATIONS[recommendation.id];
    if (!href) continue;
    const key = actionKey(recommendation.title, href);
    if (byKey.has(key)) continue;
    byKey.set(key, {
      id: `readiness:${recommendation.id}`,
      title: recommendation.title,
      description: recommendation.detail,
      reason: recommendation.detail,
      href,
      priority: READINESS_PRIORITIES[recommendation.id] ?? "MEDIUM",
      category: recommendation.id.toUpperCase(),
      estimatedMinutes: READINESS_DURATIONS[recommendation.id] ?? null,
      source: "READINESS",
      completed: false,
    });
  }

  return [...byKey.values()].sort(
    (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.title.localeCompare(b.title),
  );
}

export function readinessDisplayScore(readiness: { overallScore: number; overallScoreAvailable: boolean }): number | null {
  return readiness.overallScoreAvailable ? readiness.overallScore : null;
}
