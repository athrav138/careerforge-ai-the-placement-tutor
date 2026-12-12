import { expect, test } from "@playwright/test";
import {
  buildLearningPriorities,
  type LearningPrioritySkillInput,
} from "../../src/lib/adaptive-learning-core";

const skill = (
  overrides: Partial<LearningPrioritySkillInput> & { skillId: string; name: string },
): LearningPrioritySkillInput => ({
  required: true,
  evidenceStatus: "MISSING",
  priority: "HIGH",
  ...overrides,
});

test("missing evidence produces HIGH priority with assessment-first activities", () => {
  const [priority] = buildLearningPriorities({
    skills: [skill({ skillId: "s1", name: "React" })],
    careerRoleTitle: "Frontend Engineer",
  });
  expect(priority.priority).toBe("HIGH");
  expect(priority.evidenceState).toBe("MISSING");
  expect(priority.activities[0].type).toBe("ASSESSMENT");
  expect(priority.reason).toContain("no verified evidence");
});

test("declared-only evidence is treated like missing, never as proof", () => {
  const [priority] = buildLearningPriorities({
    skills: [skill({ skillId: "s1", name: "SQL", evidenceStatus: "DECLARED" })],
  });
  expect(priority.priority).toBe("HIGH");
  expect(priority.activities.some((a) => a.type === "ASSESSMENT")).toBe(true);
});

test("assessed evidence prioritizes demonstration over re-learning", () => {
  const [priority] = buildLearningPriorities({
    skills: [skill({ skillId: "s1", name: "Node.js", evidenceStatus: "ASSESSED" })],
  });
  expect(priority.priority).toBe("MEDIUM");
  expect(priority.activities[0].type).toBe("PROJECT");
});

test("demonstrated evidence is LOW priority maintenance", () => {
  const [priority] = buildLearningPriorities({
    skills: [
      skill({ skillId: "s1", name: "Git", evidenceStatus: "ASSESSED_AND_DEMONSTRATED" }),
      skill({ skillId: "s2", name: "Docker", evidenceStatus: "DEMONSTRATED" }),
    ],
  });
  expect(priority.priority).toBe("LOW");
  expect(priority.activities[0].type).toBe("PRACTICE");
});

test("non-required skills are excluded from priorities", () => {
  const priorities = buildLearningPriorities({
    skills: [skill({ skillId: "s1", name: "Go", required: false })],
  });
  expect(priorities).toHaveLength(0);
});

test("requiredProficiency is only surfaced for verified requirements", () => {
  const [verified, unverified] = buildLearningPriorities({
    skills: [
      skill({ skillId: "s1", name: "Java", requiredProficiency: "ADVANCED", requirementVerified: true }),
      skill({ skillId: "s2", name: "Python", requiredProficiency: "INTERMEDIATE" }),
    ],
  });
  expect(verified.requiredProficiency).toBe("ADVANCED");
  expect(unverified.requiredProficiency).toBeNull();
});

test("stale evidence sorts ahead within the same priority band", () => {
  const priorities = buildLearningPriorities({
    skills: [
      skill({ skillId: "s1", name: "Alpha", evidenceStatus: "ASSESSED" }),
      skill({ skillId: "s2", name: "Beta", evidenceStatus: "ASSESSED" }),
    ],
    staleSkillNames: new Set(["beta"]),
  });
  expect(priorities[0].skillName).toBe("Beta");
  expect(priorities[0].evidenceStale).toBe(true);
  expect(priorities[1].evidenceStale).toBe(false);
});

test("priorities are ordered HIGH, then MEDIUM, then LOW", () => {
  const priorities = buildLearningPriorities({
    skills: [
      skill({ skillId: "s1", name: "Low", evidenceStatus: "DEMONSTRATED" }),
      skill({ skillId: "s2", name: "High", evidenceStatus: "MISSING" }),
      skill({ skillId: "s3", name: "Mid", evidenceStatus: "ASSESSED" }),
    ],
  });
  expect(priorities.map((p) => p.priority)).toEqual(["HIGH", "MEDIUM", "LOW"]);
});
