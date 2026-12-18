// Client-safe analytics types and pure aggregation helpers for Phase 9.
// Everything here is deterministic and derived only from records the student
// already generated; missing data is reported as unavailable, never as zero.

export type AnalyticsRecommendation = {
  id: string;
  title: string;
  detail: string;
  href: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
};

export type TrendPoint = { label: string; value: number };

export type TrendSummary = {
  points: TrendPoint[];
  first: number | null;
  latest: number | null;
  delta: number | null;
  improving: boolean | null;
};

export function summarizeTrend(values: number[], labels: string[]): TrendSummary {
  const points = values.map((value, index) => ({ label: labels[index] ?? "", value }));
  if (values.length < 2) {
    return { points, first: values[0] ?? null, latest: values.at(-1) ?? null, delta: null, improving: null };
  }
  const first = values[0];
  const latest = values.at(-1)!;
  const delta = Math.round((latest - first) * 10) / 10;
  return { points, first, latest, delta, improving: delta > 0.5 ? true : delta < -0.5 ? false : null };
}

const APTITUDE_CATEGORY_LABELS: Record<string, string> = {
  QUANTITATIVE: "Quantitative",
  LOGICAL_REASONING: "Logical reasoning",
  VERBAL: "Verbal",
  VERBAL_ABILITY: "Verbal ability",
  DATA_INTERPRETATION: "Data interpretation",
  TECHNICAL: "Technical",
};

export function aptitudeCategoryLabel(category: string) {
  return APTITUDE_CATEGORY_LABELS[category] ?? category.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase());
}

export type AptitudeAttemptRecord = {
  category: string;
  accuracy: number;
  score: number;
  createdAt: string;
};

export type AptitudeCategorySummary = {
  category: string;
  label: string;
  attempts: number;
  averageAccuracy: number;
  latestAccuracy: number;
};

export type AptitudeAnalytics = {
  attemptCount: number;
  averageAccuracy: number | null;
  latestAccuracy: number | null;
  bestCategory: string | null;
  weakCategory: string | null;
  byCategory: AptitudeCategorySummary[];
  trend: TrendSummary;
};

export function summarizeAptitudeAttempts(attempts: AptitudeAttemptRecord[]): AptitudeAnalytics {
  const sorted = [...attempts].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const byCategory = new Map<string, AptitudeAttemptRecord[]>();
  for (const attempt of sorted) {
    const list = byCategory.get(attempt.category) ?? [];
    list.push(attempt);
    byCategory.set(attempt.category, list);
  }
  const categories = [...byCategory.entries()].map(([category, items]) => ({
    category,
    label: aptitudeCategoryLabel(category),
    attempts: items.length,
    averageAccuracy: Math.round((items.reduce((sum, item) => sum + item.accuracy, 0) / items.length) * 10) / 10,
    latestAccuracy: Math.round(items.at(-1)!.accuracy * 10) / 10,
  }));
  const ranked = [...categories].sort((a, b) => b.averageAccuracy - a.averageAccuracy);
  return {
    attemptCount: sorted.length,
    averageAccuracy: sorted.length ? Math.round((sorted.reduce((sum, item) => sum + item.accuracy, 0) / sorted.length) * 10) / 10 : null,
    latestAccuracy: sorted.length ? Math.round(sorted.at(-1)!.accuracy * 10) / 10 : null,
    bestCategory: ranked[0]?.label ?? null,
    weakCategory: ranked.at(-1)?.label ?? null,
    byCategory: categories,
    trend: summarizeTrend(
      sorted.map((item) => item.accuracy),
      sorted.map((item) => item.createdAt.slice(0, 10)),
    ),
  };
}

export const INTERVIEW_DIMENSIONS = [
  { key: "relevance", label: "Relevance" },
  { key: "technicalAccuracy", label: "Technical accuracy" },
  { key: "completeness", label: "Completeness" },
  { key: "clarity", label: "Clarity" },
  { key: "professionalism", label: "Professionalism" },
] as const;

export type InterviewDimensionKey = (typeof INTERVIEW_DIMENSIONS)[number]["key"];

export type InterviewEvaluationRecord = Partial<Record<InterviewDimensionKey, number>>;

export type InterviewSessionRecord = {
  score: number | null;
  completedAt: string | null;
  evaluations: InterviewEvaluationRecord[];
};

export type InterviewAnalytics = {
  sessionCount: number;
  averageScore: number | null;
  latestScore: number | null;
  trend: TrendSummary;
  dimensions: { key: InterviewDimensionKey; label: string; average: number }[];
  weakestDimension: string | null;
  strongestDimension: string | null;
};

export function summarizeInterviews(sessions: InterviewSessionRecord[]): InterviewAnalytics {
  const completed = sessions
    .filter((session) => session.score !== null)
    .sort((a, b) => (a.completedAt ?? "").localeCompare(b.completedAt ?? ""));
  const scores = completed.map((session) => session.score!);
  const dimensionTotals = new Map<InterviewDimensionKey, { sum: number; count: number }>();
  for (const session of completed) {
    for (const evaluation of session.evaluations) {
      for (const { key } of INTERVIEW_DIMENSIONS) {
        const value = evaluation[key];
        if (typeof value !== "number" || !Number.isFinite(value)) continue;
        const total = dimensionTotals.get(key) ?? { sum: 0, count: 0 };
        total.sum += value;
        total.count += 1;
        dimensionTotals.set(key, total);
      }
    }
  }
  const dimensions = INTERVIEW_DIMENSIONS.map(({ key, label }) => {
    const total = dimensionTotals.get(key);
    return { key, label, average: total && total.count ? Math.round((total.sum / total.count) * 10) / 10 : 0 };
  }).filter((dimension) => dimensionTotals.has(dimension.key));
  const ranked = [...dimensions].sort((a, b) => a.average - b.average);
  return {
    sessionCount: completed.length,
    averageScore: scores.length ? Math.round((scores.reduce((sum, score) => sum + score, 0) / scores.length) * 10) / 10 : null,
    latestScore: scores.at(-1) ?? null,
    trend: summarizeTrend(scores, completed.map((session) => (session.completedAt ?? "").slice(0, 10))),
    dimensions,
    weakestDimension: ranked[0]?.label ?? null,
    strongestDimension: ranked.at(-1)?.label ?? null,
  };
}

export type SkillTrendRecord = {
  skillId: string;
  name: string;
  firstAccuracy: number;
  latestAccuracy: number;
  delta: number;
  assessments: number;
};

export function summarizeSkillTrends(
  history: { skillId: string; skillName: string; assessedAt: string; accuracy: number }[],
): SkillTrendRecord[] {
  const bySkill = new Map<string, { name: string; points: { at: string; accuracy: number }[] }>();
  for (const entry of history) {
    const current = bySkill.get(entry.skillId) ?? { name: entry.skillName, points: [] };
    current.points.push({ at: entry.assessedAt, accuracy: entry.accuracy });
    bySkill.set(entry.skillId, current);
  }
  return [...bySkill.entries()]
    .map(([skillId, value]) => {
      const sorted = [...value.points].sort((a, b) => a.at.localeCompare(b.at));
      const firstAccuracy = Math.round(sorted[0].accuracy * 10) / 10;
      const latestAccuracy = Math.round(sorted.at(-1)!.accuracy * 10) / 10;
      return {
        skillId,
        name: value.name,
        firstAccuracy,
        latestAccuracy,
        delta: Math.round((latestAccuracy - firstAccuracy) * 10) / 10,
        assessments: sorted.length,
      };
    })
    .filter((skill) => skill.assessments >= 2)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 6);
}

export type AnalyticsRecommendationInput = {
  hasTargetRole: boolean;
  resumeAnalyzed: boolean;
  resumeAtsScore: number | null;
  aptitude: AptitudeAnalytics;
  interview: InterviewAnalytics;
  roadmap: { totalTasks: number; overdueTasks: number; completedTasks: number };
  skillGaps: { topGapNames: string[]; skillsNeedingAssessment: string[] } | null;
  profileQualityScore: number | null;
  openActions: number;
};

export function buildAnalyticsRecommendations(input: AnalyticsRecommendationInput): AnalyticsRecommendation[] {
  const recommendations: AnalyticsRecommendation[] = [];
  const push = (id: string, title: string, detail: string, href: string, severity: AnalyticsRecommendation["severity"]) => {
    recommendations.push({ id, title, detail, href, severity });
  };

  if (!input.hasTargetRole) {
    push("target-role", "Choose a target career role", "Career alignment, skill gaps, and readiness weighting need a selected role.", "/dashboard/career", "HIGH");
  }
  if (!input.resumeAnalyzed) {
    push("resume-missing", "Add a resume for ATS analysis", "Resume findings currently rely on profile evidence only.", "/dashboard/resume", "MEDIUM");
  } else if (input.resumeAtsScore !== null && input.resumeAtsScore < 70) {
    push("resume-ats", "Improve resume ATS coverage", `Latest ATS score is ${Math.round(input.resumeAtsScore)}%; the readiness target is 70% or higher.`, "/dashboard/resume", input.resumeAtsScore < 50 ? "HIGH" : "MEDIUM");
  }
  if (input.aptitude.attemptCount === 0) {
    push("aptitude-none", "Take your first aptitude assessment", "Aptitude accuracy is unmeasured until at least one attempt is completed.", "/dashboard/aptitude", "MEDIUM");
  } else if (input.aptitude.weakCategory && (input.aptitude.byCategory.find((item) => item.label === input.aptitude.weakCategory)?.averageAccuracy ?? 100) < 60) {
    push("aptitude-weak", `Practice ${input.aptitude.weakCategory.toLowerCase()} questions`, `Average accuracy in ${input.aptitude.weakCategory} is below 60%. Targeted practice will raise the weakest category fastest.`, "/dashboard/aptitude", "HIGH");
  } else if (input.aptitude.trend.delta !== null && input.aptitude.trend.delta < -5) {
    push("aptitude-trend", "Review your recent aptitude attempts", "Your latest aptitude accuracy is lower than your earliest recorded attempt.", "/dashboard/aptitude", "MEDIUM");
  }
  if (input.skillGaps && input.skillGaps.topGapNames.length > 0) {
    push("skill-gaps", "Close your highest-priority skill gaps", `${input.skillGaps.topGapNames.slice(0, 3).join(", ")} ${input.skillGaps.topGapNames.length > 3 ? "and others " : ""}are required for your target role with measured or missing evidence.`, "/dashboard/skills", "HIGH");
  }
  if (input.skillGaps && input.skillGaps.skillsNeedingAssessment.length > 0) {
    push("skill-assess", "Assess skills that still need verification", `${input.skillGaps.skillsNeedingAssessment.slice(0, 3).join(", ")} are required for your role but have no measured evidence yet.`, "/dashboard/skills", "MEDIUM");
  }
  if (input.roadmap.totalTasks > 0 && input.roadmap.overdueTasks > 0) {
    push("roadmap-overdue", "Clear overdue roadmap tasks", `${input.roadmap.overdueTasks} roadmap task${input.roadmap.overdueTasks === 1 ? " is" : "s are"} past their due date.`, "/dashboard/roadmap", "HIGH");
  } else if (input.roadmap.totalTasks > 0 && input.roadmap.completedTasks < input.roadmap.totalTasks) {
    push("roadmap-continue", "Continue your learning roadmap", `${input.roadmap.completedTasks} of ${input.roadmap.totalTasks} tasks are complete; the next priority task keeps your preparation moving.`, "/dashboard/roadmap", "MEDIUM");
  }
  if (input.interview.sessionCount === 0) {
    push("interview-none", "Complete a mock interview", "Interview performance is unmeasured; a first session establishes your baseline.", "/dashboard/interview", "MEDIUM");
  } else if (input.interview.weakestDimension && input.interview.dimensions.find((item) => item.label === input.interview.weakestDimension)?.average !== undefined && (input.interview.dimensions.find((item) => item.label === input.interview.weakestDimension)?.average ?? 10) < 6) {
    push("interview-weak", `Strengthen ${input.interview.weakestDimension!.toLowerCase()} in interviews`, `Your weakest evaluated dimension averages below 6/10 across completed sessions.`, "/dashboard/interview", "MEDIUM");
  }
  if (input.profileQualityScore !== null && input.profileQualityScore < 60) {
    push("profile-quality", "Improve your profile presentation", `Your profile quality score is ${Math.round(input.profileQualityScore)}%; Profile & Placement Readiness can draft specific improvements for your approval.`, "/dashboard/profile-optimization", "MEDIUM");
  }
  if (input.openActions > 0) {
    push("action-center", "Work through open Career Actions", `${input.openActions} recommended action${input.openActions === 1 ? " is" : "s are"} still open in the Placement Action Center.`, "/dashboard/placement-preparation", "LOW");
  }

  const order = { HIGH: 0, MEDIUM: 1, LOW: 2 } as const;
  return recommendations.sort((a, b) => order[a.severity] - order[b.severity]).slice(0, 8);
}
