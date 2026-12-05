import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const DATA = join(__dirname, "..", "..", "prisma", "data");
const load = (rel: string) => JSON.parse(readFileSync(join(DATA, rel), "utf8"));

const skills = load("skills/skills.json") as any[];
const roles = load("roles/roles.json") as any[];
const projects = load("projects/projects.json") as any[];
const relations = load("skill-relations/skill-relations.json") as any[];
const resources = load("learning-resources/learning-resources.json") as any[];

const skillKeys = new Set(skills.map((s) => s.key));
const roleKeys = new Set(roles.map((r) => r.key));
const roleByKey = new Map(roles.map((r) => [r.key, r]));
const CANONICAL_DIFFICULTY = new Set(["BEGINNER", "INTERMEDIATE", "ADVANCED", "EXPERT"]);

// Mirrors the importer's band maps — the contract Module 3 consumes.
const importanceBand = (n: number) => (n >= 5 ? "ESSENTIAL" : n >= 3 ? "IMPORTANT" : "OPTIONAL");
const proficiencyBand = (n: number) => (n <= 1 ? "BEGINNER" : n === 2 ? "BASIC" : n === 3 ? "INTERMEDIATE" : "ADVANCED");

test("catalogue-wide referential integrity holds", () => {
  for (const role of roles) {
    expect(role.skills.length, `${role.key} has no skills`).toBeGreaterThan(0);
    for (const mapping of role.skills) {
      expect(skillKeys.has(mapping.skill), `${role.key} -> unknown skill ${mapping.skill}`).toBe(true);
      expect(mapping.importance).toBeGreaterThanOrEqual(1);
      expect(mapping.importance).toBeLessThanOrEqual(5);
      expect(mapping.proficiency).toBeGreaterThanOrEqual(1);
      expect(mapping.proficiency).toBeLessThanOrEqual(5);
    }
  }
  for (const project of projects) {
    expect(CANONICAL_DIFFICULTY.has(project.difficulty), `${project.key} bad difficulty ${project.difficulty}`).toBe(true);
    for (const skillKey of project.skills ?? []) {
      expect(skillKeys.has(skillKey), `${project.key} -> unknown skill ${skillKey}`).toBe(true);
    }
    for (const roleLink of project.roles ?? []) {
      expect(roleKeys.has(roleLink.key), `${project.key} -> unknown role ${roleLink.key}`).toBe(true);
    }
  }
  for (const relation of relations) {
    expect(skillKeys.has(relation.from)).toBe(true);
    expect(skillKeys.has(relation.to)).toBe(true);
    expect(["REQUIRES", "RELATED_TO"]).toContain(relation.type);
  }
  for (const resource of resources) {
    for (const skillKey of resource.skills ?? []) {
      expect(skillKeys.has(skillKey), `resource ${resource.key} -> unknown skill ${skillKey}`).toBe(true);
    }
    expect(resource.url).toMatch(/^https?:\/\//);
  }
});

test("no duplicate canonical skill names or alias collisions", () => {
  const names = new Map<string, string>();
  for (const skill of skills) {
    expect(names.has(skill.name), `duplicate skill name ${skill.name}`).toBe(false);
    names.set(skill.name, skill.key);
  }
  const aliasOwner = new Map<string, string>();
  for (const skill of skills) {
    for (const alias of skill.aliases ?? []) {
      const owner = aliasOwner.get(alias);
      expect(owner, `alias ${alias} claimed by ${owner} and ${skill.key}`).toBeUndefined();
      aliasOwner.set(alias, skill.key);
    }
  }
});

test("every role has at least one ESSENTIAL skill and one linked project", () => {
  const coverage = new Map<string, number>();
  for (const project of projects) {
    for (const link of project.roles ?? []) {
      coverage.set(link.key, (coverage.get(link.key) ?? 0) + 1);
    }
  }
  for (const role of roles) {
    const essentials = role.skills.filter((m: any) => importanceBand(m.importance) === "ESSENTIAL");
    expect(essentials.length, `${role.key} lacks ESSENTIAL skills`).toBeGreaterThan(0);
    expect(coverage.get(role.key) ?? 0, `${role.key} has no linked projects`).toBeGreaterThan(0);
  }
});

// Cross-module fixture: the three representative careers must each yield a
// coherent requirement set that every downstream module can consume.
const REPRESENTATIVE_ROLES = ["data-scientist", "software-engineer", "cybersecurity-analyst"] as const;

test("representative roles expose consistent requirements across modules", () => {
  for (const key of REPRESENTATIVE_ROLES) {
    const role = roleByKey.get(key);
    expect(role, `missing role ${key}`).toBeTruthy();

    // Career Analysis / Skill Gap Analysis consume RoleSkill requirements.
    const requirements = role.skills.map((m: any) => ({
      skill: m.skill,
      importance: importanceBand(m.importance),
      requiredProficiency: proficiencyBand(m.proficiency),
      mandatory: !!m.mandatory,
    }));
    expect(requirements.some((r) => r.importance === "ESSENTIAL")).toBe(true);
    expect(requirements.some((r) => r.mandatory)).toBe(true);
    // requiredScore bands match Module 3's REQUIREMENT_MINIMUMS scale.
    for (const r of requirements) {
      const score = { BEGINNER: 0, BASIC: 40, INTERMEDIATE: 60, ADVANCED: 80 }[r.requiredProficiency as "BEGINNER"];
      expect(score).toBeDefined();
    }

    // Roadmap prerequisites: at least one REQUIRES edge touches a required skill.
    const requiredKeys = new Set(requirements.map((r) => r.skill));
    const touches = relations.filter(
      (rel) => rel.type === "REQUIRES" && (requiredKeys.has(rel.from) || requiredKeys.has(rel.to)),
    );
    expect(touches.length, `${key} requirements have no prerequisite relations`).toBeGreaterThan(0);

    // Learning resources exist for at least one required skill.
    const resourceSkills = new Set(resources.flatMap((res) => res.skills ?? []));
    expect(
      requirements.some((r) => resourceSkills.has(r.skill)),
      `${key} has no learning resources for any required skill`,
    ).toBe(true);

    // Project Recommendation: linked projects exist and use canonical difficulty
    // and resolvable skills.
    const linked = projects.filter((p) => (p.roles ?? []).some((l: any) => l.key === key));
    expect(linked.length).toBeGreaterThan(0);
    for (const project of linked.slice(0, 5)) {
      expect(CANONICAL_DIFFICULTY.has(project.difficulty)).toBe(true);
      expect((project.skills ?? []).length).toBeGreaterThan(0);
    }
  }
});
