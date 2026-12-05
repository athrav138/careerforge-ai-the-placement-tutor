import { expect, test } from "@playwright/test";
import {
  nextRoadmapTask,
  roadmapPhases,
  roadmapTaskPriorityRank,
  summarizeAptitude,
  summarizeInterviews,
  summarizeProjects,
  summarizeSkills,
} from "@/lib/dashboard-overview-types";

test("summarizeSkills counts classifications and orders weakest first", () => {
  const data = summarizeSkills([
    { skill: { name: "JavaScript" }, accuracy: 90, classification: "STRONG", priority: "LOW" },
    { skill: { name: "Docker" }, accuracy: 20, classification: "CRITICAL", priority: "CRITICAL" },
    { skill: "SQL", accuracy: 55, classification: "AVERAGE", priority: "MEDIUM" },
    { skill: "AWS", accuracy: 40, classification: "WEAK", priority: "HIGH" },
  ]);
  expect(data.strongCount).toBe(1);
  expect(data.averageCount).toBe(1);
  expect(data.weakCount).toBe(2);
  expect(data.performances[0].skill).toBe("Docker");
  expect(data.performances.at(-1)?.skill).toBe("JavaScript");
});

test("summarizeSkills handles empty input", () => {
  const data = summarizeSkills([]);
  expect(data.performances).toEqual([]);
  expect(data.strongCount + data.averageCount + data.weakCount).toBe(0);
});

test("summarizeAptitude returns empty state with no completed attempts", () => {
  const data = summarizeAptitude([
    { percentage: null, correctAnswers: null, incorrectAnswers: null, completedAt: null, assessment: { title: "Quiz", category: "LOGICAL" } },
  ]);
  expect(data.attemptsCompleted).toBe(0);
  expect(data.averageScore).toBeNull();
  expect(data.latestScore).toBeNull();
});

test("summarizeAptitude averages completed attempts and picks category extremes", () => {
  const data = summarizeAptitude([
    { percentage: 80, correctAnswers: 8, incorrectAnswers: 2, completedAt: "2026-09-10T00:00:00Z", assessment: { title: "A", category: "QUANT" } },
    { percentage: 60, correctAnswers: 6, incorrectAnswers: 4, completedAt: "2026-09-12T00:00:00Z", assessment: { title: "B", category: "QUANT" } },
    { percentage: 40, correctAnswers: 4, incorrectAnswers: 6, completedAt: "2026-09-14T00:00:00Z", assessment: { title: "C", category: "VERBAL" } },
  ]);
  expect(data.attemptsCompleted).toBe(3);
  expect(data.latestScore).toBe(80);
  expect(data.averageScore).toBe(60);
  expect(data.accuracy).toBe(60);
  expect(data.strongestCategory).toBe("QUANT");
  expect(data.weakestCategory).toBe("VERBAL");
  expect(data.recent).toHaveLength(3);
});

test("summarizeInterviews excludes sessions without a score", () => {
  const data = summarizeInterviews([
    { interviewType: "TECHNICAL", score: 70, technicalScore: 75, communicationScore: 60, completedAt: "2026-09-01T00:00:00Z" },
    { interviewType: "HR", score: null, technicalScore: null, communicationScore: null, completedAt: null },
  ]);
  expect(data.completedCount).toBe(1);
  expect(data.averageScore).toBe(70);
  expect(data.averageTechnical).toBe(75);
});

test("summarizeInterviews returns null averages for empty input", () => {
  const data = summarizeInterviews([]);
  expect(data.completedCount).toBe(0);
  expect(data.averageScore).toBeNull();
  expect(data.latest).toBeNull();
});

test("summarizeProjects counts by status and sorts recent by completion", () => {
  const data = summarizeProjects([
    { status: "RECOMMENDED", relevanceScore: 80, completedAt: null, project: { title: "A" } },
    { status: "IN_PROGRESS", relevanceScore: 70, completedAt: null, project: { title: "B" } },
    { status: "COMPLETED", relevanceScore: 90, completedAt: "2026-09-01T00:00:00Z", project: { title: "C" } },
    { status: "COMPLETED", relevanceScore: 60, completedAt: "2026-09-10T00:00:00Z", project: { title: "D" } },
  ]);
  expect(data).toMatchObject({ recommended: 1, inProgress: 1, completed: 2 });
  expect(data.recent[0].title).toBe("D");
});

test("nextRoadmapTask picks highest priority then oldest", () => {
  const tasks = [
    { title: "Low", status: "NOT_STARTED", priority: "LOW", estimatedMinutes: null, createdAt: "2026-01-01" },
    { title: "High old", status: "NOT_STARTED", priority: "HIGH", estimatedMinutes: null, createdAt: "2026-01-02" },
    { title: "High new", status: "IN_PROGRESS", priority: "HIGH", estimatedMinutes: null, createdAt: "2026-01-03" },
    { title: "Done", status: "COMPLETED", priority: "CRITICAL", estimatedMinutes: null, createdAt: "2026-01-01" },
  ];
  expect(nextRoadmapTask(tasks)?.title).toBe("High old");
  expect(roadmapTaskPriorityRank("CRITICAL")).toBeLessThan(roadmapTaskPriorityRank("LOW"));
});

test("roadmapPhases aggregates categories and completion", () => {
  const phases = roadmapPhases([
    { category: "BASICS", status: "COMPLETED" },
    { category: "BASICS", status: "NOT_STARTED" },
    { category: null, status: "IN_PROGRESS" },
  ]);
  const basics = phases.find((p) => p.category === "BASICS");
  expect(basics).toMatchObject({ total: 2, completed: 1 });
  expect(phases.find((p) => p.category === "GENERAL")).toMatchObject({ total: 1, completed: 0 });
});
