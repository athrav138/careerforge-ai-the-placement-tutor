import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const dataDir = join(__dirname, "..", "..", "prisma", "data");
const load = (relativePath: string) => JSON.parse(readFileSync(join(dataDir, relativePath), "utf8"));
const roles = load("roles/roles.json") as Array<{ key: string; title: string }>;
const skills = load("skills/skills.json") as Array<{ key: string }>;
const projects = load("projects/projects.json") as Array<{
  key: string;
  title: string;
  difficulty: string;
  description: string;
  skills: string[];
  roles: Array<{ key: string; isPrimary: boolean }>;
  outcomes: string[];
  source?: string;
}>;
const bands = ["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const;

test("each canonical role has at least one project in every difficulty band", () => {
  expect(roles).toHaveLength(69);
  for (const role of roles) {
    for (const difficulty of bands) {
      const matches = projects.filter(
        (project) => project.difficulty === difficulty && project.roles.some((link) => link.key === role.key),
      );
      expect(matches.length, `${role.key} is missing ${difficulty} project coverage`).toBeGreaterThan(0);
    }
  }
});

test("coverage expansion retains existing projects and adds only valid unique role-band concepts", () => {
  const generated = projects.filter((project) => project.source === "CareerForge role-difficulty coverage expansion");
  const roleKeys = new Set(roles.map(({ key }) => key));
  const skillKeys = new Set(skills.map(({ key }) => key));

  expect(projects).toHaveLength(179);
  expect(generated).toHaveLength(58);
  expect(projects.length - generated.length).toBe(121);
  expect(new Set(projects.map(({ key }) => key)).size).toBe(projects.length);
  expect(new Set(projects.map(({ title }) => title.normalize("NFKC").trim().toLocaleLowerCase("en-US"))).size).toBe(projects.length);

  for (const project of generated) {
    expect(project.description.length).toBeGreaterThan(120);
    expect(project.outcomes.length).toBeGreaterThanOrEqual(4);
    expect(project.roles).toHaveLength(1);
    expect(project.roles[0].isPrimary).toBe(true);
    expect(roleKeys.has(project.roles[0].key)).toBe(true);
    expect(project.skills.length).toBeGreaterThan(0);
    expect(project.skills.every((skill) => skillKeys.has(skill))).toBe(true);
  }
});
