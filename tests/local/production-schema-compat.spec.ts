import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

const source = (relativePath: string) => readFileSync(path.resolve(process.cwd(), relativePath), "utf8");

test("legacy SkillGap persistence is owner-scoped, current-state keyed, and excludes absent columns", () => {
  const service = source("src/lib/skill-gap-service.ts");
  expect(service).toContain('WHERE "id" = ${studentProfileId} FOR UPDATE');
  expect(service).toContain("where: { studentProfileId, careerRoleId: result.careerRoleId }");
  expect(service).toContain('ON CONFLICT ("studentProfileId", "careerRoleId", "skillId")');
  const legacyWrite = service.slice(service.indexOf("if (schema.legacyUniqueIndex)"), service.indexOf("// Newer schemas"));
  expect(legacyWrite).not.toContain('"careerAnalysisId"');
  expect(service).not.toContain('"currentScore"');
  expect(service).not.toContain('"requiredScore"');
  expect(service).not.toContain('"gapPoints"');
});

test("project readers select only the verified legacy Project columns", () => {
  const projectService = source("src/lib/projects.ts");
  const projectRoute = source("src/app/api/projects/route.ts");
  const projectDetailRoute = source("src/app/api/projects/[id]/route.ts");
  const recommendationDetailRoute = source("src/app/api/projects/recommendations/[id]/route.ts");
  expect(projectService).toContain("const legacyProjectSelect");
  expect(projectService).toContain("select: legacyProjectWithSkillsSelect");
  expect(projectRoute).toContain("select: { ...projectColumns, careerRole:");
  expect(projectRoute).toContain("select: projectColumns");
  expect(projectDetailRoute).toContain("select: legacyProjectWithSkillsSelect");
  expect(recommendationDetailRoute).toContain("project: { select: legacyProjectWithSkillsSelect }");
  expect(projectService).not.toMatch(/project:\s*\{\s*include:/);
  expect(projectDetailRoute).not.toMatch(/include:\s*\{\s*careerRole:/);
  expect(recommendationDetailRoute).not.toMatch(/project:\s*\{\s*include:/);
});

test("profile skill persistence keeps the live NOT NULL level value", () => {
  expect(source("src/app/api/profile/route.ts")).toContain('${"UNASSESSED"}');
});
