import { expect, test } from "@playwright/test";
import {
  computeJobMatch,
  isJobApplicationStage,
  JOB_APPLICATION_STAGES,
  normalizeSkillKey,
  type StudentJobEvidence,
} from "../../src/lib/job-matching";

const baseStudent: StudentJobEvidence = {
  declaredSkills: [
    { name: "React", assessed: true, measuredScore: 82 },
    { name: "Node.js", assessed: false, measuredScore: null },
    { name: "PostgreSQL", assessed: true, measuredScore: 70 },
  ],
  resumeSkills: ["TypeScript"],
  portfolioSkills: ["REST APIs"],
  targetRole: "Frontend Developer",
};

test("required and preferred skills are scored separately with documented weights", () => {
  const result = computeJobMatch(
    { requiredSkills: ["React", "Node.js", "GraphQL"], preferredSkills: ["TypeScript", "Docker"] },
    baseStudent,
  );

  // React + Node.js matched of 3 required -> 66.7% required coverage.
  // TypeScript matched of 2 preferred -> 50% preferred coverage.
  // Evidence share covers all matched skills (required + preferred):
  // only React is evidence-backed (assessed); TypeScript is a resume mention
  // and Node.js is declared-only -> 1 of 3 matched = 33.3%.
  // score = 0.6*66.7 + 0.15*50 + 0.25*33.3 = 40+7.5+8.3 = 55.8 -> 56
  expect(result.matchedRequired).toEqual(["React", "Node.js"]);
  expect(result.missingRequired).toEqual(["GraphQL"]);
  expect(result.matchedPreferred).toEqual(["TypeScript"]);
  expect(result.missingPreferred).toEqual(["Docker"]);
  expect(result.matchPercentage).toBe(56);
});

test("declared-only skills are distinguished from assessed, resume, and portfolio evidence", () => {
  const result = computeJobMatch(
    { requiredSkills: ["React", "Node.js", "TypeScript", "REST APIs"], preferredSkills: [] },
    baseStudent,
  );

  expect(result.evidenceBacked).toEqual(expect.arrayContaining(["React", "REST APIs"]));
  expect(result.evidenceBacked).not.toContain("TypeScript");
  expect(result.declaredUnverified).toEqual(expect.arrayContaining(["Node.js", "TypeScript"]));
});

test("portfolio skills count as evidence while resume skills stay unverified", () => {
  const result = computeJobMatch(
    { requiredSkills: ["TypeScript", "REST APIs"], preferredSkills: [] },
    { ...baseStudent, declaredSkills: [] },
  );
  expect(result.matchedRequired).toEqual(["TypeScript", "REST APIs"]);
  expect(result.evidenceBacked).toEqual(["REST APIs"]);
  expect(result.declaredUnverified).toEqual(["TypeScript"]);
  // Required coverage 100% (inherited by preferred) + evidence share 1/2:
  // 0.6*100 + 0.15*100 + 0.25*50 = 60+15+12.5 = 87.5 -> 88
  expect(result.matchPercentage).toBe(88);
});

test("skill matching is case and punctuation insensitive", () => {
  expect(normalizeSkillKey("Node.js")).toBe(normalizeSkillKey("node js"));
  const result = computeJobMatch(
    { requiredSkills: ["node.js", "REACT"], preferredSkills: [] },
    baseStudent,
  );
  expect(result.matchedRequired).toHaveLength(2);
  expect(result.missingRequired).toHaveLength(0);
});

test("missing student data produces a low but honest score with improvement guidance", () => {
  const result = computeJobMatch(
    { requiredSkills: ["Kubernetes", "Terraform"], preferredSkills: ["AWS"] },
    { declaredSkills: [], resumeSkills: [], portfolioSkills: [], targetRole: null },
  );
  expect(result.matchPercentage).toBe(0);
  expect(result.missingRequired).toEqual(["Kubernetes", "Terraform"]);
  expect(result.improvements.length).toBeGreaterThan(0);
  expect(result.improvements[0]).toContain("Kubernetes");
});

test("experience compatibility flags mid/senior roles without penalizing fresher-friendly ones", () => {
  const senior = computeJobMatch(
    { requiredSkills: [], preferredSkills: [] },
    baseStudent,
    { experienceLevel: "SENIOR", educationLevel: null, hasEducation: true },
  );
  expect(senior.experienceCompatible).toBe(false);
  expect(senior.eligibilityNotes[0]).toContain("senior");

  const fresher = computeJobMatch(
    { requiredSkills: [], preferredSkills: [] },
    baseStudent,
    { experienceLevel: "FRESHER", educationLevel: null, hasEducation: true },
  );
  expect(fresher.experienceCompatible).toBe(true);
  expect(fresher.eligibilityNotes).toHaveLength(0);
});

test("education requirements are unverified rather than failed when profile lacks degree data", () => {
  const result = computeJobMatch(
    { requiredSkills: [], preferredSkills: [] },
    baseStudent,
    { experienceLevel: "ANY", educationLevel: "BACHELORS", hasEducation: false },
  );
  expect(result.educationCompatible).toBeNull();
  expect(result.eligibilityNotes[0]).toContain("Education");

  const withDegree = computeJobMatch(
    { requiredSkills: [], preferredSkills: [] },
    baseStudent,
    { experienceLevel: "ANY", educationLevel: "BACHELORS", hasEducation: true },
  );
  expect(withDegree.educationCompatible).toBe(true);
});

test("a listing with no stated skills reports an honest null score", () => {
  const result = computeJobMatch(
    { requiredSkills: [], preferredSkills: [] },
    baseStudent,
  );
  expect(result.matchedRequired).toEqual([]);
  expect(result.matchPercentage).toBeNull();
  expect(result.improvements[0]).toContain("match score is unavailable");
});

test("preferred-only requirements still produce a score via inherited coverage", () => {
  const result = computeJobMatch(
    { requiredSkills: [], preferredSkills: ["React", "Docker"] },
    baseStudent,
  );
  // React matched of 2 preferred -> coverage 50% inherited by both components.
  // evidenceCoverage = 1/1 matched = 100% -> 0.6*50 + 0.15*50 + 0.25*100 = 30+7.5+25 = 62.5 -> 63
  expect(result.matchPercentage).toBe(63);
});

test("application stage list is the documented tracker vocabulary", () => {
  expect(JOB_APPLICATION_STAGES).toEqual([
    "SAVED",
    "INTERESTED",
    "PREPARING",
    "APPLIED",
    "ASSESSMENT",
    "INTERVIEW",
    "OFFER",
    "REJECTED",
    "WITHDRAWN",
  ]);
  expect(isJobApplicationStage("APPLIED")).toBe(true);
  expect(isJobApplicationStage("HIRE_ME")).toBe(false);
  expect(isJobApplicationStage(42)).toBe(false);
});
