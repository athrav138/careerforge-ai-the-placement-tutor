import { expect, test } from "@playwright/test";
import {
  buildPreparationActionItems,
  getPreparationViewState,
  preparationEvidenceRows,
  readinessDisplayScore,
  roadmapActionPriority,
  selectCurrentCareerAnalysis,
  selectPreferredRoadmap,
  summarizeCareerSkillGaps,
  summarizeRoadmapTasks,
} from "@/lib/placement-preparation-logic";
import { calculateCareerSkillCoverage, calculateReadinessCoverage, calculateWeightedReadiness, getReadinessCategory, READINESS_WEIGHTS } from "@/lib/readiness-calculation";
import { buildCareerActionTransaction, type ActionDraft } from "@/lib/action-center-transaction";

const metricKeys = Object.keys(READINESS_WEIGHTS) as (keyof typeof READINESS_WEIGHTS)[];

test("Preparation Center resolves loading, empty, error, and populated UI states", () => {
  expect(getPreparationViewState({ loading: true, hasData: false, error: false, empty: false })).toBe("loading");
  expect(getPreparationViewState({ loading: false, hasData: false, error: true, empty: false })).toBe("error");
  expect(getPreparationViewState({ loading: false, hasData: true, error: false, empty: true })).toBe("empty");
  expect(getPreparationViewState({ loading: false, hasData: true, error: false, empty: false })).toBe("populated");
});

function metrics(availableKeys: string[], score = 60) {
  return Object.fromEntries(metricKeys.map((key) => [key, { score, available: availableKeys.includes(key) }])) as Parameters<typeof calculateWeightedReadiness>[0];
}

test("readiness handles no evidence, partial weighted coverage, and complete coverage", () => {
  const none = metrics([]);
  expect(calculateReadinessCoverage(none)).toBe(0);
  expect(readinessDisplayScore({ overallScore: calculateWeightedReadiness(none), overallScoreAvailable: false })).toBeNull();
  expect(getReadinessCategory(0, 0)).toBe("Not measured");

  const partial = metrics(["career", "skills"]);
  expect(calculateReadinessCoverage(partial)).toBe(30);
  expect(calculateWeightedReadiness(partial)).toBe(60);
  expect(getReadinessCategory(60, 30)).toBe("Early estimate");
  expect(readinessDisplayScore({ overallScore: 60, overallScoreAvailable: true })).toBe(60);

  const full = metrics(metricKeys);
  expect(calculateReadinessCoverage(full)).toBe(100);
  expect(calculateWeightedReadiness(full)).toBe(60);
  expect(getReadinessCategory(60, 100)).toBe("Intermediate");
});

test("career skill dimension is unmeasured when the analysis has no skill evidence", () => {
  expect(calculateCareerSkillCoverage(0, 0)).toBeNull();
  expect(calculateCareerSkillCoverage(2, 3)).toBe(40);
});

test("preparation evidence always returns all nine dimensions and marks unavailable scores honestly", () => {
  const rows = preparationEvidenceRows({
    career: { score: 43, available: true, explanation: "Career match." },
    skills: { score: 54, available: true, explanation: "Assessed skills." },
    resume: { score: 0, available: false, explanation: "Analyze a resume first." },
    aptitude: { score: 67, available: true, explanation: "Latest attempt." },
    interview: { score: 50, available: true, explanation: "Completed interviews." },
    learning: { score: 0, available: false, explanation: "No roadmap." },
    projects: { score: 0, available: true, explanation: "No recommendations completed." },
    github: { score: 61, available: true, explanation: "Repository evidence." },
    linkedin: { score: 0, available: true, explanation: "Profile evidence." },
  });
  expect(rows.map((row) => row.dimension)).toEqual(metricKeys);
  expect(rows.find((row) => row.dimension === "resume")).toMatchObject({ score: null, explanation: "Analyze a resume first." });
  expect(rows.find((row) => row.dimension === "projects")?.score).toBe(0);

  const emptyRows = preparationEvidenceRows({});
  expect(emptyRows).toHaveLength(9);
  expect(emptyRows.every((row) => row.score === null)).toBe(true);
});

test("roadmap handles absent/empty tasks and computes partial and complete progress from status", () => {
  expect(selectPreferredRoadmap([])).toBeNull();
  expect(summarizeRoadmapTasks([])).toMatchObject({ totalTaskCount: 0, completedTaskCount: 0, progress: null });
  expect(summarizeRoadmapTasks([{ id: "x", title: "Empty", category: "SKILL", source: "CAREER_GAP", skillId: null, status: "NOT_STARTED", dueDate: null }])).toMatchObject({ progress: 0, openTaskCount: 1 });
  expect(summarizeRoadmapTasks([{ id: "x", title: "Done", category: "SKILL", source: "CAREER_GAP", skillId: null, status: "COMPLETED", dueDate: null }])).toMatchObject({ progress: 100, completedTaskCount: 1 });
});

test("roadmap selects most recently updated in-progress roadmap before other statuses", () => {
  const roadmaps = [
    { id: "complete", status: "COMPLETED", updatedAt: "2026-10-09", tasks: [] },
    { id: "active-old", status: "IN_PROGRESS", updatedAt: "2026-10-01", tasks: [] },
    { id: "active-new", status: "IN_PROGRESS", updatedAt: "2026-10-05", tasks: [] },
    { id: "not-started", status: "NOT_STARTED", updatedAt: "2026-10-10", tasks: [] },
  ];
  expect(selectPreferredRoadmap(roadmaps)?.id).toBe("active-new");
});

test("roadmap ignores invalid statuses and counts duplicate task evidence once", () => {
  const result = summarizeRoadmapTasks([
    { id: "dup-open", title: "  Learn Python ", category: "SKILL", source: "CAREER_GAP", skillId: "python", status: "NOT_STARTED", dueDate: "2026-01-01" },
    { id: "dup-done", title: "learn   python", category: "SKILL", source: "CAREER_GAP", skillId: "python", status: "COMPLETED", dueDate: null },
    { id: "other", title: "Practice SQL", category: "PRACTICE", source: "CAREER_GAP", skillId: "sql", status: "IN_PROGRESS", dueDate: "2026-01-01" },
    { id: "invalid", title: "Archived", category: "SKILL", source: "CAREER_GAP", skillId: null, status: "SKIPPED", dueDate: null },
  ], new Date("2026-02-01"));
  expect(result).toMatchObject({ totalTaskCount: 2, completedTaskCount: 1, openTaskCount: 1, overdueTaskCount: 1, progress: 50 });
});

test("career analysis only selects the newest record for the currently selected role", () => {
  const analyses = [
    { careerRoleId: "role-a", createdAt: "2026-01-01", matchPercentage: 30, matchedSkills: ["Python"], missingSkills: ["SQL"] },
    { careerRoleId: "role-b", createdAt: "2026-03-01", matchPercentage: 90 },
    { careerRoleId: "role-a", createdAt: "2026-02-01", matchPercentage: 55, matchedSkills: ["Python", "Pandas"], missingSkills: ["SQL"] },
  ];
  expect(selectCurrentCareerAnalysis(analyses, null)).toBeNull();
  expect(selectCurrentCareerAnalysis(analyses, "role-a")).toMatchObject({ matchPercentage: 55, matchedSkills: ["Python", "Pandas"], missingSkills: ["SQL"] });
  expect(selectCurrentCareerAnalysis(analyses, "role-c")).toBeNull();
});

test("career missing evidence stays separate from assessed weak and strong skills", () => {
  const withoutAnalysis = summarizeCareerSkillGaps(null, [{ skill: "SQL", accuracy: 42, classification: "WEAK" }], ["Python"]);
  expect(withoutAnalysis).toMatchObject({ matched: [], missing: [], weak: [{ skill: "SQL", accuracy: 42 }], strong: ["Python"] });

  const withAnalysis = summarizeCareerSkillGaps({ matchedSkills: ["Python"], missingSkills: ["Machine Learning"] }, [], []);
  expect(withAnalysis).toMatchObject({ matched: ["Python"], missing: ["Machine Learning"], weak: [], strong: [] });
});

test("all readiness action categories receive deterministic priorities, durations, and internal destinations", () => {
  const recommendations = [
    ["resume", "HIGH", 30, "/dashboard/resume"],
    ["aptitude", "MEDIUM", 30, "/dashboard/aptitude"],
    ["skills", "HIGH", 45, "/dashboard/skills"],
    ["roadmap", "MEDIUM", 30, "/dashboard/roadmap"],
    ["interview", "HIGH", 60, "/dashboard/interview"],
    ["career", "MEDIUM", 45, "/dashboard/career"],
    ["github", "MEDIUM", 30, "/dashboard/github"],
    ["linkedin", "LOW", 20, "/dashboard/linkedin"],
  ] as const;
  const items = buildPreparationActionItems([], recommendations.map(([id]) => ({
    id,
    title: `${id} recommendation`,
    detail: `Evidence-backed reason for ${id}.`,
    href: "ignored stored href",
  })));
  expect(items).toHaveLength(recommendations.length);
  for (const [id, priority, minutes, href] of recommendations) {
    expect(items.find((item) => item.id === `readiness:${id}`)).toMatchObject({ priority, estimatedMinutes: minutes, href });
  }
  expect(roadmapActionPriority("CRITICAL")).toBe("HIGH");
  expect(roadmapActionPriority("HIGH")).toBe("HIGH");
  expect(roadmapActionPriority("MEDIUM")).toBe("MEDIUM");
  expect(roadmapActionPriority("LOW")).toBe("LOW");
});

test("recommendations deduplicate exact actions, keep distinct actions in a category, omit completed actions, and validate destinations", () => {
  const actions = [
    { id: "resume", title: "Improve resume ATS coverage", description: "Upload a resume.", reason: "No analysis.", category: "RESUME", priority: "HIGH", actionUrl: "/dashboard/resume", estimatedMinutes: 30, completed: false, source: "RESUME:MISSING" },
    { id: "skill-one", title: "Learn SQL", description: "Practice SQL.", reason: "SQL gap.", category: "SKILL", priority: "MEDIUM", actionUrl: "/dashboard/skills", estimatedMinutes: 45, completed: false, source: "SKILL_GAP:sql" },
    { id: "skill-two", title: "Build a SQL project", description: "Show SQL evidence.", reason: "Project gap.", category: "SKILL", priority: "HIGH", actionUrl: "/dashboard/skills", estimatedMinutes: 60, completed: false, source: "SKILL_GAP:sql-project" },
    { id: "done", title: "Old action", description: "Done.", reason: "Complete.", category: "SKILL", priority: "HIGH", actionUrl: "/dashboard/skills", estimatedMinutes: 20, completed: true, source: "OLD" },
    { id: "unsafe", title: "Update profile", description: "Update it.", reason: "Profile incomplete.", category: "PROFILE", priority: "LOW", actionUrl: "https://example.com", estimatedMinutes: null, completed: false, source: "PROFILE" },
  ];
  const result = buildPreparationActionItems(actions, [
    { id: "resume", title: "Improve resume ATS coverage", detail: "No analyzed resume is available.", href: "/dashboard/resume" },
    { id: "aptitude", title: "Practice aptitude questions", detail: "No aptitude assessment.", href: "/dashboard/aptitude" },
    { id: "unknown", title: "Invalid recommendation", detail: "Unknown ID.", href: "https://example.com" },
  ]);

  expect(result.map((item) => item.id)).not.toContain("done");
  expect(result.filter((item) => item.category === "SKILL")).toHaveLength(2);
  expect(result.filter((item) => item.title === "Improve resume ATS coverage")).toHaveLength(1);
  expect(result.find((item) => item.title === "Update profile")).toMatchObject({ href: "/dashboard/profile", estimatedMinutes: 20 });
  expect(result.find((item) => item.id === "readiness:aptitude")).toMatchObject({ priority: "MEDIUM", estimatedMinutes: 30, href: "/dashboard/aptitude", reason: "No aptitude assessment." });
  expect(result.some((item) => item.title === "Invalid recommendation")).toBe(false);
});

test("internal module destinations are preserved while external URLs still fall back", () => {
  const actions = [
    { id: "profile", title: "Improve your headline", description: "Draft in optimizer.", reason: "Presentation score low.", category: "PROFILE", priority: "HIGH", actionUrl: "/dashboard/profile-optimization", estimatedMinutes: 20, completed: false, source: "PROFILE:PRESENTATION" },
    { id: "job", title: "Follow up on application", description: "Check for updates.", reason: "Applied over a week ago.", category: "JOB", priority: "MEDIUM", actionUrl: "/dashboard/jobs", estimatedMinutes: 10, completed: false, source: "JOB:abc" },
    { id: "external", title: "Bad link", description: "x", reason: "x", category: "JOB", priority: "LOW", actionUrl: "https://evil.example", estimatedMinutes: null, completed: false, source: "JOB:bad" },
    { id: "proto", title: "Proto", description: "x", reason: "x", category: "JOB", priority: "LOW", actionUrl: "javascript:alert(1)", estimatedMinutes: null, completed: false, source: "JOB:proto" },
  ];
  const result = buildPreparationActionItems(actions, []);

  expect(result.find((item) => item.id === "profile")).toMatchObject({ href: "/dashboard/profile-optimization" });
  expect(result.find((item) => item.id === "job")).toMatchObject({ href: "/dashboard/jobs", estimatedMinutes: 10 });
  expect(result.find((item) => item.id === "external")).toMatchObject({ href: "/dashboard/jobs" });
  expect(result.find((item) => item.id === "proto")).toMatchObject({ href: "/dashboard/jobs" });
});

test("action regeneration deletes obsolete open sources while preserving completed actions", () => {
  const calls: { method: string; args: unknown }[] = [];
  const delegate = {
    deleteMany: (args: unknown) => { calls.push({ method: "deleteMany", args }); return Promise.resolve({ count: 1 }); },
    upsert: (args: unknown) => { calls.push({ method: "upsert", args }); return Promise.resolve({}); },
    findMany: (args: unknown) => { calls.push({ method: "findMany", args }); return Promise.resolve([]); },
  } as unknown as Parameters<typeof buildCareerActionTransaction>[0];
  const drafts: ActionDraft[] = [{ source: "CURRENT", title: "Current", description: "Now", category: "SKILL", priority: "HIGH", reason: "Current evidence." }];

  buildCareerActionTransaction(delegate, "student-profile", drafts);

  expect(calls[0]).toMatchObject({
    method: "deleteMany",
    args: { where: { studentProfileId: "student-profile", completed: false, source: { notIn: ["CURRENT"] } } },
  });
});
