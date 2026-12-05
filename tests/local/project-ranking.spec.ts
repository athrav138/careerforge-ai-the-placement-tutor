import { expect, test } from "@playwright/test";
import {
  careerRelevanceScore,
  difficultyScore,
  idealDifficulty,
  normalizeDifficulty,
} from "../../src/lib/project-ranking";

test("canonical difficulty values pass through unchanged", () => {
  for (const value of ["BEGINNER", "INTERMEDIATE", "ADVANCED", "EXPERT"]) {
    expect(normalizeDifficulty(value)).toBe(value);
  }
});

test("legacy EASY/MEDIUM/HARD map to canonical vocabulary", () => {
  expect(normalizeDifficulty("EASY")).toBe("BEGINNER");
  expect(normalizeDifficulty("medium")).toBe("INTERMEDIATE");
  expect(normalizeDifficulty(" Hard ")).toBe("ADVANCED");
});

test("unknown difficulty values are not silently classified", () => {
  expect(normalizeDifficulty("INSANE")).toBeNull();
  expect(normalizeDifficulty("")).toBeNull();
  expect(normalizeDifficulty(null)).toBeNull();
  expect(normalizeDifficulty(undefined)).toBeNull();
});

test("difficulty score is neutral for unknown values, not bucketed", () => {
  // A known-bad value must not accidentally score like a matching band.
  expect(difficultyScore("EASY", 0.2)).toBe(5); // BEGINNER ideal at low knownRatio
  expect(difficultyScore("WHAT", 0.2)).toBe(0);
  expect(difficultyScore(null, 0.9)).toBe(0);
});

test("ideal difficulty bands match known-skill ratio", () => {
  expect(idealDifficulty(0.1)).toBe("BEGINNER");
  expect(idealDifficulty(0.5)).toBe("INTERMEDIATE");
  expect(idealDifficulty(0.9)).toBe("ADVANCED");
});

test("primary ProjectRole link outranks secondary; legacy careerRoleId still works", () => {
  const target = "role-1";
  expect(
    careerRelevanceScore(
      { careerRoleId: null, projectRoles: [{ careerRoleId: target, isPrimary: true }] },
      target,
    ),
  ).toBe(25);
  expect(
    careerRelevanceScore(
      { careerRoleId: null, projectRoles: [{ careerRoleId: target, isPrimary: false }] },
      target,
    ),
  ).toBe(15);
  expect(
    careerRelevanceScore(
      { careerRoleId: null, projectRoles: [{ careerRoleId: "other", isPrimary: true }] },
      target,
    ),
  ).toBe(0);
  // No ProjectRole rows → legacy single-role fallback preserved
  expect(careerRelevanceScore({ careerRoleId: target, projectRoles: [] }, target)).toBe(25);
  expect(careerRelevanceScore({ careerRoleId: "other" }, target)).toBe(0);
});

test("no target career yields zero relevance", () => {
  expect(careerRelevanceScore({ careerRoleId: "x", projectRoles: [{ careerRoleId: "x", isPrimary: true }] }, null)).toBe(0);
});
