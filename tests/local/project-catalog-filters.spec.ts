import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { filterProjectCatalog, parseProjectCatalogFilters } from "../../src/lib/project-catalog-filters";
import type { ProjectSummary } from "../../src/lib/project-guide-service";

const root = join(__dirname, "..", "..");
const projects = JSON.parse(readFileSync(join(root, "prisma/data/projects/projects.json"), "utf8")) as Array<{ key: string; title: string; description: string; category: string; difficulty: string; estimatedHours: number; roles: Array<{ key: string; isPrimary: boolean }>; skills: string[]; outcomes: string[]; prerequisites: string[] }>;
const roles = JSON.parse(readFileSync(join(root, "prisma/data/roles/roles.json"), "utf8")) as Array<{ key: string; title: string }>;
const skills = JSON.parse(readFileSync(join(root, "prisma/data/skills/skills.json"), "utf8")) as Array<{ key: string; name: string }>;
const guideCatalog = JSON.parse(readFileSync(join(root, "prisma/data/projects/project-learning-guides.v1.json"), "utf8")) as { guides: Array<{ projectKey: string; technologyStack: { recommended: string[] } }> };
const guides = new Map(guideCatalog.guides.map((guide) => [guide.projectKey, guide]));
const roleByKey = new Map(roles.map((role) => [role.key, role]));
const skillByKey = new Map(skills.map((skill) => [skill.key, skill]));
const summaries: ProjectSummary[] = projects.map((project) => ({
  ...project,
  roles: project.roles.map((link) => ({ ...link, title: roleByKey.get(link.key)?.title ?? link.key })),
  skills: project.skills.map((key) => ({ key, name: skillByKey.get(key)?.name ?? key })),
  technologies: guides.get(project.key)?.technologyStack.recommended ?? [],
  guideAvailable: guides.has(project.key),
}));

test("role, difficulty, stack and canonical-skill filters combine", () => {
  const selected = summaries[0];
  const guide = guides.get(selected.key)!;
  const params = new URLSearchParams({ role: selected.roles[0].key, difficulty: selected.difficulty, technology: guide.technologyStack.recommended[0], skillName: selected.skills[0].name });
  const parsed = parseProjectCatalogFilters(params, summaries);
  expect(parsed.errors).toEqual([]);
  expect(filterProjectCatalog(summaries, parsed.filters).map((project) => project.key)).toContain(selected.key);
});

test("unknown role and skill filters are reported and not applied", () => {
  const parsed = parseProjectCatalogFilters(new URLSearchParams({ role: "unknown-role", skillName: "Unknown Skill" }), summaries);
  expect(parsed.errors).toHaveLength(2);
  expect(parsed.filters.role).toBe("");
  expect(parsed.filters.skillName).toBe("");
});

test("search is bounded and searches project and linked skill text", () => {
  const tooLong = parseProjectCatalogFilters(new URLSearchParams({ q: "x".repeat(101) }), summaries);
  expect(tooLong.errors).toHaveLength(1);
  expect(tooLong.filters.search).toBe("");
  const skill = summaries[0].skills[0].name;
  expect(filterProjectCatalog(summaries, { search: skill, role: "", difficulty: "", technology: "", skillName: "" }).length).toBeGreaterThan(0);
});
