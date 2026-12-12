import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  aptitudeCategoryLabel,
  buildAnalyticsRecommendations,
  summarizeAptitudeAttempts,
  summarizeInterviews,
  summarizeSkillTrends,
  summarizeTrend,
} from "@/lib/placement-analytics-logic";

const root = join(__dirname, "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

test("trend summary requires two points before reporting a delta", () => {
  expect(summarizeTrend([50], ["2026-01-01"])).toMatchObject({ first: 50, latest: 50, delta: null, improving: null });
  expect(summarizeTrend([], [])).toMatchObject({ first: null, latest: null, delta: null });
  expect(summarizeTrend([40, 55, 62], ["a", "b", "c"])).toMatchObject({ first: 40, latest: 62, delta: 22, improving: true });
  expect(summarizeTrend([80, 70], ["a", "b"])).toMatchObject({ delta: -10, improving: false });
  expect(summarizeTrend([50, 50.4], ["a", "b"])).toMatchObject({ delta: 0.4, improving: null });
});

test("aptitude summary groups by category, ranks best and weak, and orders the trend chronologically", () => {
  const analytics = summarizeAptitudeAttempts([
    { category: "QUANTITATIVE", accuracy: 80, score: 80, createdAt: "2026-01-02T00:00:00Z" },
    { category: "VERBAL", accuracy: 40, score: 40, createdAt: "2026-01-01T00:00:00Z" },
    { category: "QUANTITATIVE", accuracy: 90, score: 90, createdAt: "2026-01-03T00:00:00Z" },
  ]);
  expect(analytics.attemptCount).toBe(3);
  expect(analytics.averageAccuracy).toBe(70);
  expect(analytics.latestAccuracy).toBe(90);
  expect(analytics.bestCategory).toBe("Quantitative");
  expect(analytics.weakCategory).toBe("Verbal");
  expect(analytics.byCategory.find((item) => item.category === "QUANTITATIVE")).toMatchObject({ attempts: 2, averageAccuracy: 85, latestAccuracy: 90 });
  expect(analytics.trend.points.map((point) => point.value)).toEqual([40, 80, 90]);
  expect(aptitudeCategoryLabel("LOGICAL_REASONING")).toBe("Logical reasoning");
});

test("aptitude summary stays honest with no attempts", () => {
  const analytics = summarizeAptitudeAttempts([]);
  expect(analytics.attemptCount).toBe(0);
  expect(analytics.averageAccuracy).toBeNull();
  expect(analytics.bestCategory).toBeNull();
  expect(analytics.trend.delta).toBeNull();
});

test("interview summary averages only recorded evaluation dimensions", () => {
  const analytics = summarizeInterviews([
    {
      score: 60,
      completedAt: "2026-01-01T00:00:00Z",
      evaluations: [
        { relevance: 6, technicalAccuracy: 4, completeness: 5 },
        { relevance: 8, clarity: 7 },
      ],
    },
    {
      score: 80,
      completedAt: "2026-01-05T00:00:00Z",
      evaluations: [{ relevance: 9, technicalAccuracy: 8, completeness: 7, clarity: 9, professionalism: 8 }],
    },
    { score: null, completedAt: null, evaluations: [] },
  ]);
  expect(analytics.sessionCount).toBe(2);
  expect(analytics.averageScore).toBe(70);
  expect(analytics.trend.delta).toBe(20);
  const relevance = analytics.dimensions.find((item) => item.key === "relevance");
  expect(relevance?.average).toBe(7.7);
  expect(analytics.weakestDimension).toBe("Technical accuracy");
  expect(analytics.strongestDimension).toBe("Professionalism");
});

test("skill trends only report skills assessed at least twice", () => {
  const trends = summarizeSkillTrends([
    { skillId: "sql", skillName: "SQL", assessedAt: "2026-01-01T00:00:00Z", accuracy: 40 },
    { skillId: "sql", skillName: "SQL", assessedAt: "2026-01-10T00:00:00Z", accuracy: 65 },
    { skillId: "git", skillName: "Git", assessedAt: "2026-01-02T00:00:00Z", accuracy: 70 },
    { skillId: "python", skillName: "Python", assessedAt: "2026-01-01T00:00:00Z", accuracy: 90 },
    { skillId: "python", skillName: "Python", assessedAt: "2026-01-09T00:00:00Z", accuracy: 80 },
  ]);
  expect(trends.map((item) => item.name)).toEqual(["SQL", "Python"]);
  expect(trends[0]).toMatchObject({ firstAccuracy: 40, latestAccuracy: 65, delta: 25, assessments: 2 });
  expect(trends[1].delta).toBe(-10);
});

test("recommendations are deterministic, explained, and route to real modules", () => {
  const recs = buildAnalyticsRecommendations({
    hasTargetRole: false,
    resumeAnalyzed: false,
    resumeAtsScore: null,
    aptitude: summarizeAptitudeAttempts([]),
    interview: summarizeInterviews([]),
    roadmap: { totalTasks: 0, overdueTasks: 0, completedTasks: 0 },
    skillGaps: null,
    profileQualityScore: null,
    openActions: 0,
  });
  expect(recs.map((item) => item.id)).toEqual(["target-role", "resume-missing", "aptitude-none", "interview-none"]);
  for (const rec of recs) expect(rec.href.startsWith("/dashboard/")).toBe(true);

  const rich = buildAnalyticsRecommendations({
    hasTargetRole: true,
    resumeAnalyzed: true,
    resumeAtsScore: 55,
    aptitude: summarizeAptitudeAttempts([
      { category: "QUANTITATIVE", accuracy: 45, score: 45, createdAt: "2026-01-01T00:00:00Z" },
      { category: "QUANTITATIVE", accuracy: 50, score: 50, createdAt: "2026-01-02T00:00:00Z" },
    ]),
    interview: summarizeInterviews([
      { score: 50, completedAt: "2026-01-01T00:00:00Z", evaluations: [{ technicalAccuracy: 4, clarity: 7 }] },
      { score: 55, completedAt: "2026-01-02T00:00:00Z", evaluations: [{ technicalAccuracy: 4, clarity: 7 }] },
    ]),
    roadmap: { totalTasks: 10, overdueTasks: 3, completedTasks: 4 },
    skillGaps: { topGapNames: ["SQL", "Docker"], skillsNeedingAssessment: ["Kubernetes"] },
    profileQualityScore: 45,
    openActions: 2,
  });
  const ids = rich.map((item) => item.id);
  expect(ids).toContain("resume-ats");
  expect(ids).toContain("aptitude-weak");
  expect(ids).toContain("roadmap-overdue");
  expect(ids).toContain("interview-weak");
  expect(ids).toContain("profile-quality");
  expect(ids).toContain("action-center");
  expect(ids.indexOf("roadmap-overdue")).toBeLessThan(ids.indexOf("action-center"));
});

test("analytics API and loader reuse existing authenticated services", () => {
  const route = read("src/app/api/placement-analytics/route.ts");
  const loader = read("src/lib/placement-analytics.ts");
  const page = read("src/app/dashboard/analytics/page.tsx");
  const view = read("src/components/dashboard/placement-analytics-view.tsx");

  expect(route).toContain("getCurrentUser()");
  expect(route).toContain("user.studentProfileId");
  expect(route).toContain("Cache-Control");
  expect(loader).toContain("calculateReadiness");
  expect(loader).toContain("getCurrentSkillGapAnalysis");
  expect(loader).toContain("computeJobMatch(listing, context");
  expect(loader).toContain("jobRequirementCoveragePercentage");
  expect(loader).toContain("portfolioBacked: uniqueSkillCount(portfolioSkillNames)");
  expect(loader).toContain("resumeBacked: uniqueSkillCount(resumeSkillNames)");
  expect(loader).toContain("getProfileOptimizerAnalysis");
  expect(loader).toContain("prisma.readinessScore.findMany");
  expect(loader).toContain("prisma.aptitudeAttempt.findMany");
  expect(loader).toContain("prisma.interviewSession.findMany");
  expect(loader).toContain("studentProfileId");
  expect(page).toContain("/api/placement-analytics");
  expect(page).toContain("PlacementAnalyticsView");
  expect(view).toContain("/dashboard/");
  expect(view).toContain("Job requirement coverage:");
  expect(view).toContain("Completed project");
  expect(view).toContain("Resume-backed");
});
