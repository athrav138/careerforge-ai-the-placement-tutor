import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { selectMentorHistory, MENTOR_HISTORY_WINDOW } from "@/lib/mentor/history";
import { buildMentorPrompt } from "@/lib/mentor/prompt";
import { parseMentorResponse, MentorResponseParseError } from "@/lib/mentor/parse";
import { buildSuggestedQuestions } from "@/lib/mentor/suggestions";
import type { MentorAction, MentorContext } from "@/lib/mentor/types";

const root = join(__dirname, "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

function baseContext(overrides: Partial<MentorContext> = {}): MentorContext {
  return {
    mentorTone: "SUPPORTIVE",
    career: { title: "Software Engineer", goal: "Placement in product companies", matchPercentage: 62, missingSkills: ["Kubernetes"] },
    resume: { atsScore: 68, missingSkills: ["SQL"], recommendations: ["Add measurable outcomes"] },
    aptitude: { latestScore: 54, weakSkills: [{ name: "Ratio and Proportion", accuracy: 41, classification: "WEAK" }] },
    roadmap: { progress: 35, totalTasks: 12, completedTasks: 4, priorityTasks: [{ title: "Learn SQL joins", priority: "HIGH", source: "SKILL_GAP" }] },
    projects: { recommended: ["URL shortener"], completed: [] },
    interview: { completedCount: 2, averageScore: 61, weakestDimension: "technicalAccuracy" },
    readiness: { overallScore: 58, weakSkillCount: 3, recommendations: [{ title: "Improve resume ATS coverage", detail: "ATS score is 68%." }] },
    skillGaps: {
      careerTitle: "Software Engineer",
      requiredSkillCount: 10,
      coveragePercentage: 40,
      highPriorityCount: 2,
      topGaps: [{ name: "SQL", severity: "HIGH", priority: "HIGH", measuredScore: 45, requiredScore: 75, declared: true, assessed: true }],
      skillsNeedingAssessment: ["Docker"],
    },
    profileQuality: {
      overallScore: 55,
      categories: [{ key: "skills", label: "Technical skill coverage", score: 48 }],
      strengths: ["Your core profile has broad evidence coverage."],
      topRecommendations: [{ title: "Add your skills", detail: "No declared skills are available.", href: "/dashboard/profile" }],
      missingEvidence: ["Declared skills"],
    },
    actionCandidates: [
      { type: "SKILL_GAP", id: "skills", label: "Open Skill Gap Analysis", href: "/dashboard/skills" },
      { type: "PROFILE", id: "profile-optimization", label: "Open Profile Optimizer", href: "/dashboard/profile-optimization" },
      { type: "ROADMAP_TASK", id: "task-1", label: "Complete Learn SQL joins", href: "/dashboard/roadmap" },
    ],
    ...overrides,
  };
}

test("mentor history window keeps the topic anchor and recent messages only", () => {
  const messages = Array.from({ length: 30 }, (_, index) => ({
    role: index % 2 === 0 ? ("USER" as const) : ("ASSISTANT" as const),
    content: `message-${index}`,
  }));
  const { topic, items } = selectMentorHistory(messages, "  Aptitude doubt  ");
  expect(items).toHaveLength(MENTOR_HISTORY_WINDOW);
  expect(items[0].content).toBe(`message-${30 - MENTOR_HISTORY_WINDOW}`);
  expect(items.at(-1)?.content).toBe("message-29");
  expect(topic).toBe("Aptitude doubt");
});

test("mentor history falls back to the first user message and truncates long content", () => {
  const long = "x".repeat(5_000);
  const { topic, items } = selectMentorHistory(
    [
      { role: "USER", content: long },
      { role: "ASSISTANT", content: "short reply" },
    ],
    null,
  );
  expect(topic).toBe(`${"x".repeat(140)}…`);
  expect(items[0].content.length).toBeLessThanOrEqual(1_501);
  expect(items[1].content).toBe("short reply");
});

test("suggested questions are evidence-driven and bounded", () => {
  const questions = buildSuggestedQuestions(baseContext());
  expect(questions.length).toBeLessThanOrEqual(4);
  expect(questions[0]).toContain("Software Engineer");
  expect(questions.some((item) => item.includes("roadmap task"))).toBe(true);
  expect(questions.some((item) => item.includes("Ratio and Proportion"))).toBe(true);
});

test("suggested questions fall back honestly when evidence is missing", () => {
  const empty = baseContext({
    career: { title: null, goal: null, matchPercentage: null, missingSkills: [] },
    resume: { atsScore: null, missingSkills: [], recommendations: [] },
    aptitude: { latestScore: null, weakSkills: [] },
    roadmap: { progress: null, totalTasks: 0, completedTasks: 0, priorityTasks: [] },
    projects: { recommended: [], completed: [] },
    interview: { completedCount: 0, averageScore: null, weakestDimension: null },
    readiness: { overallScore: 0, weakSkillCount: 0, recommendations: [] },
    skillGaps: null,
    profileQuality: null,
  });
  const questions = buildSuggestedQuestions(empty);
  expect(questions).toEqual([
    "What should I focus on today?",
    "What are my biggest skill gaps for my target role?",
    "How can I improve my resume?",
  ]);
});

test("mentor prompt enforces untrusted-input and action-whitelist rules without PII", () => {
  const prompt = buildMentorPrompt(baseContext(), [{ role: "USER", content: "earlier question" }], "What next?", "SQL help");
  expect(prompt).toContain("untrusted content");
  expect(prompt).toContain("Missing or unavailable data is not evidence of a weakness");
  expect(prompt).toContain("actionCandidates");
  expect(prompt).toContain("Conversation topic: SQL help");
  expect(prompt).toContain("cannot evaluate spoken audio");
  expect(prompt).not.toContain("studentProfileId");
  expect(prompt).not.toContain("@example.com");
});

test("mentor response parser whitelists actions and rejects malformed output", () => {
  const candidates = baseContext().actionCandidates;
  const parsed = parseMentorResponse(
    {
      message: "Try this roadmap task first.",
      actions: [
        { type: "ROADMAP_TASK", id: "task-1" },
        { type: "PROFILE", id: "profile-optimization" },
        { type: "ROADMAP_TASK", id: "invented-id" },
      ],
    },
    candidates,
  );
  expect(parsed.message).toBe("Try this roadmap task first.");
  expect(parsed.actions.map((action) => `${action.type}:${action.id}`)).toEqual([
    "ROADMAP_TASK:task-1",
    "PROFILE:profile-optimization",
  ]);

  const unknownType = parseMentorResponse(
    { message: "ok", actions: [{ type: "HACK", id: "skills" }, { type: "PROFILE", id: "profile-optimization" }] },
    candidates,
  );
  expect(unknownType.actions.map((action) => action.id)).toEqual(["profile-optimization"]);

  expect(() => parseMentorResponse({ message: "", actions: [] }, candidates)).toThrow(MentorResponseParseError);
  expect(() => parseMentorResponse({ message: "x".repeat(9_000), actions: [] }, candidates)).toThrow(MentorResponseParseError);
  expect(() =>
    parseMentorResponse(
      { message: "ok", actions: [{ type: "PROFILE", id: "a" }, { type: "PROFILE", id: "b" }, { type: "PROFILE", id: "c" }, { type: "PROFILE", id: "d" }] },
      candidates,
    ),
  ).toThrow(MentorResponseParseError);
});

test("mentor routes enforce auth, ownership, rate limits, and privacy boundaries", () => {
  const messagesRoute = read("src/app/api/mentor/conversations/[id]/messages/route.ts");
  const conversationRoute = read("src/app/api/mentor/conversations/[id]/route.ts");
  const suggestionsRoute = read("src/app/api/mentor/suggestions/route.ts");
  const gemini = read("src/lib/mentor/gemini.ts");
  const context = read("src/lib/mentor/context.ts");

  expect(messagesRoute).toContain("getCurrentUser()");
  expect(messagesRoute).toContain("studentProfileId !== user.studentProfileId");
  expect(messagesRoute).toContain("MENTOR_MESSAGE_INTERVAL_MS");
  expect(messagesRoute).toContain("429");
  expect(messagesRoute).toContain("selectMentorHistory");
  expect(conversationRoute).toContain("conversation.studentProfileId !== studentProfileId");
  expect(suggestionsRoute).toContain("getCurrentUser()");
  expect(suggestionsRoute).toContain("buildSuggestedQuestions");
  expect(suggestionsRoute).toContain("Cache-Control");
  expect(gemini).toContain("GEMINI_API_KEY");
  expect(gemini).not.toContain("studentProfileId");
  expect(context).toContain("getCurrentSkillGapAnalysis");
  expect(context).toContain("getProfileOptimizerAnalysis");
});
