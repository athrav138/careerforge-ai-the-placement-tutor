import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ProjectLearningGuideCatalog } from "../../src/lib/project-learning-guide-types";

const dataDir = join(__dirname, "..", "..", "prisma", "data");
const load = <T>(path: string) => JSON.parse(readFileSync(join(dataDir, path), "utf8")) as T;
const projects = load<Array<{ key: string; estimatedHours: number; roles: Array<{ key: string }> }>>("projects/projects.json");
const roles = load<Array<{ key: string }>>("roles/roles.json");
const skillKeys = new Set(load<Array<{ key: string }>>("skills/skills.json").map((skill) => skill.key));
const catalog = load<ProjectLearningGuideCatalog>("projects/project-learning-guides.v1.json");

test("learning guide catalog has one guide for each retained project and valid canonical references", () => {
  expect(projects).toHaveLength(179);
  expect(catalog.schemaVersion).toBe(1);
  expect(catalog.guides).toHaveLength(projects.length);
  expect(new Set(catalog.guides.map((guide) => guide.projectKey)).size).toBe(projects.length);
  expect(catalog.guides.map((guide) => guide.projectKey).sort()).toEqual(projects.map((p) => p.key).sort());
  for (const project of projects) expect(Number.isInteger(project.estimatedHours) && project.estimatedHours > 0).toBe(true);
  for (const guide of catalog.guides) {
    expect(roles.some((role) => role.key === guide.primaryRoleId)).toBe(true);
    expect(guide.skillMappings.length).toBeGreaterThan(0);
    expect(guide.skillMappings.every((mapping) => skillKeys.has(mapping.skillId))).toBe(true);
  }
});

test("each guide meets the structured content minimums", () => {
  for (const guide of catalog.guides) {
    const words = guide.overview.trim().split(/\s+/).filter(Boolean).length;
    expect(words, `${guide.projectKey} overview`).toBeGreaterThanOrEqual(150);
    expect(words, `${guide.projectKey} overview`).toBeLessThanOrEqual(250);
    expect(guide.learningObjectives.length).toBeGreaterThanOrEqual(5);
    expect(guide.learningObjectives.length).toBeLessThanOrEqual(8);
    expect(guide.implementationPhases.length).toBeGreaterThanOrEqual(6);
    expect(guide.implementationPhases.length).toBeLessThanOrEqual(10);
    expect(guide.implementationPhases.every((phase) => phase.tasks && phase.output && phase.completionCriteria)).toBe(true);
    expect(guide.assessmentRubric.reduce((sum, row) => sum + row.points, 0)).toBe(100);
    expect(guide.placementGuidance.interviewQuestions).toHaveLength(5);
    expect(guide.placementGuidance.resumeBullets.length).toBeGreaterThanOrEqual(2);
  }
});
