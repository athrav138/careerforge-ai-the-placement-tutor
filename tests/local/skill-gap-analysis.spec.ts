import { expect, test } from "@playwright/test";
import {
  analyzeSkillGap,
  buildSkillGapAnalysis,
  getSkillLearningPriorities,
  proficiencyForScore,
  type RoleSkillRequirement,
} from "@/lib/skill-gap-analysis";
import { aggregateCompletedSkillAttempts, getAttemptAnalysisAccess } from "@/lib/skill-performance-aggregation";
import { buildDeclaredSkillCreateData, normalizeDeclaredSkillLevel, resolveProfileSkillIds } from "@/lib/profile-skills";
import { getSkillGapViewState } from "@/lib/skill-gap-view";
import { buildLegacySkillGapRows, isLatestSkillGapAnalysis, persistOnlyLatestSkillGapAnalysis } from "@/lib/skill-gap-persistence";
import { normalizeCareerAnalysisArrays } from "@/lib/career-analysis-compat";

function requirement(overrides: Partial<RoleSkillRequirement> = {}): RoleSkillRequirement {
  return {
    skillId: "python",
    name: "Python",
    importance: "ESSENTIAL",
    requiredProficiency: "ADVANCED",
    requiredScore: 75,
    mandatory: false,
    source: "VERIFIED_REQUIREMENT_FIXTURE",
    verifiedAt: new Date("2026-12-01"),
    ...overrides,
  };
}

test("proficiency bands cover every boundary and leave absent or invalid evidence unmeasured", () => {
  expect([0, 39, 40, 59, 60, 79, 80, 100].map(proficiencyForScore)).toEqual([
    "BEGINNER", "BEGINNER", "BASIC", "BASIC", "INTERMEDIATE", "INTERMEDIATE", "ADVANCED", "ADVANCED",
  ]);
  expect(proficiencyForScore(null)).toBeNull();
  expect(proficiencyForScore(undefined)).toBeNull();
  expect(proficiencyForScore(-1)).toBeNull();
  expect(proficiencyForScore(101)).toBeNull();
});

test("gap thresholds classify 0, 1, 15, 16, 30, and 31 point differences", () => {
  const gap = (score: number | null) => analyzeSkillGap({ declared: true, measuredScore: score, requirement: requirement() });
  expect(gap(75)).toMatchObject({ gapPoints: 0, severity: "NONE", priority: "LOW" });
  expect(gap(74)).toMatchObject({ gapPoints: 1, severity: "LOW", priority: "MEDIUM" });
  expect(gap(60)).toMatchObject({ gapPoints: 15, severity: "LOW" });
  expect(gap(59)).toMatchObject({ gapPoints: 16, severity: "MEDIUM", priority: "HIGH" });
  expect(gap(45)).toMatchObject({ gapPoints: 30, severity: "MEDIUM" });
  expect(gap(44)).toMatchObject({ gapPoints: 31, severity: "HIGH", priority: "HIGH" });
  expect(gap(null)).toMatchObject({ gapPoints: null, severity: "UNVERIFIED", priority: "ASSESSMENT_NEEDED" });
});

test("unverified or legacy requirement metadata never creates a proficiency threshold", () => {
  const result = analyzeSkillGap({
    declared: true,
    measuredScore: 100,
    requirement: requirement({
      requiredProficiency: "BASIC",
      requiredScore: 40,
      source: "LEGACY_ROLE_MAPPING_UNVERIFIED",
      verifiedAt: null,
    }),
  });
  expect(result).toMatchObject({
    requiredProficiency: null,
    requiredScore: null,
    gapPoints: null,
    severity: "UNVERIFIED",
    priority: "ASSESSMENT_NEEDED",
  });
});

test("declared, assessed, and required evidence stay separate; measured zero is not unassessed", () => {
  const result = buildSkillGapAnalysis({
    declaredSkills: [
      { skillId: "python", name: "Python" },
      { skillId: "ml", name: "Machine Learning" },
    ],
    assessedSkills: [
      { skillId: "python", name: "Python", accuracy: 82, assessmentCount: 2, lastAssessedAt: new Date("2026-12-01") },
      { skillId: "sql", name: "SQL", accuracy: 0, assessmentCount: 1, lastAssessedAt: new Date("2026-12-02") },
    ],
    requirements: [
      requirement(),
      requirement({ skillId: "ml", name: "Machine Learning", requiredProficiency: "BASIC", requiredScore: 40, importance: "IMPORTANT" }),
      requirement({ skillId: "stats", name: "Statistics", requiredProficiency: "INTERMEDIATE", requiredScore: 60, importance: "IMPORTANT" }),
    ],
  });
  expect(result.skills.find((skill) => skill.skillId === "python")).toMatchObject({ declared: true, assessed: true, required: true, measuredScore: 82, severity: "NONE" });
  expect(result.skills.find((skill) => skill.skillId === "ml")).toMatchObject({ declared: true, assessed: false, required: true, measuredScore: null, severity: "UNVERIFIED", priority: "ASSESSMENT_NEEDED" });
  expect(result.skills.find((skill) => skill.skillId === "stats")).toMatchObject({ declared: false, assessed: false, required: true, measuredScore: null, severity: "UNVERIFIED" });
  expect(result.skills.find((skill) => skill.skillId === "sql")).toMatchObject({ declared: false, assessed: true, required: false, measuredScore: 0, proficiency: "BEGINNER", severity: "NOT_REQUIRED" });
  expect(result).toMatchObject({ requiredSkillCount: 3, assessedRequiredSkillCount: 1, unassessedRequiredSkillCount: 2, coveragePercentage: 33 });
});

test("requirements from different role analyses do not mix and priorities use importance", () => {
  const evidence = [{ skillId: "python", name: "Python", accuracy: 50, assessmentCount: 1, lastAssessedAt: null }];
  const roleA = buildSkillGapAnalysis({ declaredSkills: [], assessedSkills: evidence, requirements: [requirement()] });
  const roleB = buildSkillGapAnalysis({
    declaredSkills: [],
    assessedSkills: evidence,
    requirements: [requirement({ skillId: "sql", name: "SQL", importance: "OPTIONAL", requiredProficiency: "BASIC", requiredScore: 40 })],
  });
  expect(roleA.skills.find((skill) => skill.skillId === "python")).toMatchObject({ required: true, severity: "MEDIUM", priority: "HIGH" });
  expect(roleB.skills.find((skill) => skill.skillId === "python")).toMatchObject({ required: false, severity: "NOT_REQUIRED" });
  expect(roleB.skills.find((skill) => skill.skillId === "sql")).toMatchObject({ required: true, assessed: false, severity: "UNVERIFIED" });
  expect(analyzeSkillGap({ declared: false, measuredScore: 50, requirement: requirement({ importance: "OPTIONAL", requiredScore: 75 }) }).priority).toBe("LOW");
});

test("roadmap priorities reuse calculated gaps and surface unverified skills as assessment actions", () => {
  const result = buildSkillGapAnalysis({
    declaredSkills: [],
    assessedSkills: [{ skillId: "sql", name: "SQL", accuracy: 40, assessmentCount: 1, lastAssessedAt: null }],
    requirements: [
      requirement({ skillId: "python", name: "Python" }),
      requirement({ skillId: "sql", name: "SQL", requiredProficiency: "ADVANCED", requiredScore: 75, importance: "ESSENTIAL" }),
    ],
  });
  expect(getSkillLearningPriorities(result)).toEqual([
    expect.objectContaining({ skillId: "sql", assessmentNeeded: false, severity: "HIGH" }),
    expect.objectContaining({ skillId: "python", assessmentNeeded: true, priority: "ASSESSMENT_NEEDED" }),
  ]);
});

test("rebuilding performance from completed attempts is repeatable and counts distinct attempts", () => {
  const attempts = [
    {
      id: "attempt-a", completedAt: new Date("2026-12-01"), createdAt: new Date("2026-12-01"),
      questions: [{ id: "q1", skillId: "python" }, { id: "q2", skillId: "python" }, { id: "q3", skillId: "python" }],
      answers: [{ questionId: "q1", skillId: "python", isCorrect: true }, { questionId: "q2", skillId: "python", isCorrect: false }],
    },
    {
      id: "attempt-b", completedAt: new Date("2026-12-03"), createdAt: new Date("2026-12-03"),
      questions: [{ id: "q1", skillId: "python" }, { id: "q2", skillId: "python" }, { id: "q3", skillId: "sql" }],
      answers: [{ questionId: "q1", skillId: "python", isCorrect: true }],
    },
  ];
  const first = aggregateCompletedSkillAttempts(attempts);
  const repeated = aggregateCompletedSkillAttempts(attempts);
  expect(repeated).toEqual(first);
  expect(first.find((summary) => summary.skillId === "python")).toMatchObject({ totalQuestions: 5, attemptedQuestions: 3, correctAnswers: 2, incorrectAnswers: 1, assessmentCount: 2, lastAssessedAt: new Date("2026-12-03") });
  expect(first.find((summary) => summary.skillId === "python")?.accuracy).toBeCloseTo(200 / 3, 10);
  expect(first.some((summary) => summary.skillId === "sql")).toBe(false);
});

test("attempt ownership prevents cross-student analysis", () => {
  expect(getAttemptAnalysisAccess(null, "student-a")).toBe("NOT_FOUND");
  expect(getAttemptAnalysisAccess({ studentProfileId: "student-b", status: "COMPLETED" }, "student-a")).toBe("FORBIDDEN");
  expect(getAttemptAnalysisAccess({ studentProfileId: "student-a", status: "IN_PROGRESS" }, "student-a")).toBe("INCOMPLETE");
  expect(getAttemptAnalysisAccess({ studentProfileId: "student-a", status: "COMPLETED" }, "student-a")).toBeNull();
});

test("profile skill saves create declarations without assigning an unearned level", () => {
  expect(buildDeclaredSkillCreateData("student-a", "python")).toEqual({ studentProfileId: "student-a", skillId: "python", level: null });
  expect(normalizeDeclaredSkillLevel("UNASSESSED")).toBeNull();
  expect(normalizeDeclaredSkillLevel("INTERMEDIATE")).toBe("INTERMEDIATE");
  expect(resolveProfileSkillIds(["python", "SQL"], [
    { id: "canonical-python", name: "Python" },
    { id: "canonical-sql", name: "Sql" },
  ])).toEqual({ skillIds: ["canonical-python", "canonical-sql"], missingNames: [], ambiguousNames: [] });
  expect(resolveProfileSkillIds(["Rust"], [{ id: "canonical-python", name: "Python" }])).toMatchObject({
    skillIds: [undefined],
    missingNames: ["Rust"],
    ambiguousNames: [],
  });
  expect(resolveProfileSkillIds(["Python"], [
    { id: "python-a", name: "Python" },
    { id: "python-b", name: " python " },
  ])).toMatchObject({ missingNames: [], ambiguousNames: ["python"] });
});

test("Skills page view model covers loading, empty, error, and populated states", () => {
  expect(getSkillGapViewState({ loading: true, error: false, hasData: false })).toBe("loading");
  expect(getSkillGapViewState({ loading: false, error: true, hasData: false })).toBe("error");
  expect(getSkillGapViewState({ loading: false, error: false, hasData: false })).toBe("empty");
  expect(getSkillGapViewState({ loading: false, error: false, hasData: true })).toBe("populated");
});

test("legacy SkillGap rows use only current-state strings and deduplicate retry input", () => {
  const result = buildSkillGapAnalysis({
    declaredSkills: [],
    assessedSkills: [],
    requirements: [requirement(), requirement()],
  });
  const rows = buildLegacySkillGapRows(result.skills);
  expect(rows).toEqual([{
    skillId: "python",
    currentLevel: "UNASSESSED",
    requiredLevel: "ADVANCED",
    gapLevel: "UNVERIFIED",
    priority: "ASSESSMENT_NEEDED",
  }]);
  expect(isLatestSkillGapAnalysis("analysis-new", "analysis-new")).toBe(true);
  expect(isLatestSkillGapAnalysis("analysis-old", "analysis-new")).toBe(false);
});

test("nullable legacy career analysis arrays normalize to empty lists", () => {
  expect(normalizeCareerAnalysisArrays({ matchedSkills: null, missingSkills: null, recommendations: null })).toEqual({
    matchedSkills: [], missingSkills: [], recommendations: [],
  });
});

test("concurrent SkillGap refreshes serialize with analysis creation and leave the newest result", async () => {
  let latestAnalysisId = "analysis-old";
  let savedResult = "";
  let queue = Promise.resolve();
  const withProfileLock = async <T>(work: () => Promise<T>): Promise<T | null> => {
    let release!: () => void;
    const currentTurn = new Promise<void>((resolve) => { release = resolve; });
    const previousTurn = queue;
    queue = previousTurn.then(() => currentTurn);
    await previousTurn;
    try { return await work(); } finally { release(); }
  };
  let markOldWriteStarted!: () => void;
  const oldWriteStarted = new Promise<void>((resolve) => { markOldWriteStarted = resolve; });
  let releaseOldWrite!: () => void;
  const oldWriteGate = new Promise<void>((resolve) => { releaseOldWrite = resolve; });

  const oldRefresh = persistOnlyLatestSkillGapAnalysis({
    requestedAnalysisId: "analysis-old",
    withProfileLock,
    getLatestAnalysisId: async () => latestAnalysisId,
    persist: async () => { markOldWriteStarted(); await oldWriteGate; savedResult = "old"; },
  });
  await oldWriteStarted;

  const createNewAnalysis = withProfileLock(async () => { latestAnalysisId = "analysis-new"; });
  const newRefresh = persistOnlyLatestSkillGapAnalysis({
    requestedAnalysisId: "analysis-new",
    withProfileLock,
    getLatestAnalysisId: async () => latestAnalysisId,
    persist: async () => { savedResult = "new"; },
  });
  releaseOldWrite();

  await Promise.all([oldRefresh, createNewAnalysis, newRefresh]);
  expect(savedResult).toBe("new");
});

test("an older SkillGap refresh skips its write after a newer analysis exists", async () => {
  let writes = 0;
  const status = await persistOnlyLatestSkillGapAnalysis({
    requestedAnalysisId: "analysis-old",
    withProfileLock: async (work) => work(),
    getLatestAnalysisId: async () => "analysis-new",
    persist: async () => { writes += 1; },
  });
  expect(status).toBe("STALE_ANALYSIS");
  expect(writes).toBe(0);
});
