import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ProjectGuideCatalogError, validateProjectGuideCatalog } from "../../src/lib/project-guide-catalog-core";

const dataDir = join(__dirname, "..", "..", "prisma", "data");
const load = <T>(path: string) => JSON.parse(readFileSync(join(dataDir, path), "utf8")) as T;
const projects = load<Array<{ key: string; title: string; difficulty: string; description: string; category: string; estimatedHours: number; roles: Array<{ key: string; isPrimary: boolean }>; skills: string[]; outcomes: string[]; prerequisites: string[] }>>("projects/projects.json");
const roles = load<Array<{ key: string }>>("roles/roles.json");
const skills = load<Array<{ key: string }>>("skills/skills.json");
const sourceCatalog = load<{ schemaVersion: number; guides: Array<Record<string, unknown> & { projectKey: string }> }>("projects/project-learning-guides.v1.json");
const validate = (catalog: unknown) => validateProjectGuideCatalog(catalog, projects, new Set(roles.map((role) => role.key)), new Set(skills.map((skill) => skill.key)));

test("all 179 stable project keys resolve to a valid guide without Prisma", () => {
  const result = validate(sourceCatalog);
  expect(projects).toHaveLength(179);
  expect(result.guides.size).toBe(179);
  expect(projects.every((project) => result.guides.has(project.key))).toBe(true);
  expect(readFileSync(join(__dirname, "..", "..", "src", "lib", "project-guide-service.ts"), "utf8")).not.toContain("@prisma/client");
});

test("projects with a missing guide remain valid and can render without one", () => {
  const partial = { ...sourceCatalog, guides: sourceCatalog.guides.slice(1) };
  const result = validate(partial);
  expect(result.projectByKey.size).toBe(179);
  expect(result.guides.size).toBe(178);
  expect(result.guides.has(projects[0].key)).toBe(false);
});

test("duplicate guide keys are rejected", () => {
  const first = sourceCatalog.guides[0];
  expect(() => validate({ ...sourceCatalog, guides: [...sourceCatalog.guides, first] })).toThrow(ProjectGuideCatalogError);
});

test("unknown project references and skill IDs are rejected", () => {
  const unknownProject = { ...sourceCatalog, guides: [...sourceCatalog.guides, { ...sourceCatalog.guides[0], projectKey: "does-not-exist" }] };
  expect(() => validate(unknownProject)).toThrow(/missing project/);

  const invalidSkill = structuredClone(sourceCatalog);
  const firstGuide = invalidSkill.guides[0];
  firstGuide.skillMappings = [{ skillId: "not-canonical", skillName: "Unknown", whyNeeded: "test", practiceLocation: "test" }];
  expect(() => validate(invalidSkill)).toThrow(/unknown skill/);
});

test("every project has exactly one primary role and the guide agrees", () => {
  const guideByKey = new Map(sourceCatalog.guides.map((guide) => [guide.projectKey, guide]));
  for (const project of projects) {
    const primaries = project.roles.filter((role) => role.isPrimary);
    expect(primaries, `${project.key} primary roles`).toHaveLength(1);
    const seen = new Set<string>();
    for (const role of project.roles) {
      expect(seen.has(role.key), `${project.key} duplicate role ${role.key}`).toBe(false);
      seen.add(role.key);
    }
    const guide = guideByKey.get(project.key) as { primaryRoleId?: string } | undefined;
    expect(guide?.primaryRoleId, `${project.key} guide primaryRoleId`).toBe(primaries[0].key);
  }
});

test("malformed guide catalog and incomplete sections are rejected", () => {
  expect(() => validate({ schemaVersion: 1, guides: "broken" })).toThrow(/malformed schema/);
  const malformed = structuredClone(sourceCatalog);
  malformed.guides[0].implementationPhases = [];
  expect(() => validate(malformed)).toThrow(/implementation phases/);
});
