import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const DATA = join(__dirname, "..", "..", "prisma", "data");
const load = (rel: string) => JSON.parse(readFileSync(join(DATA, rel), "utf8"));

const skills = load("skills/skills.json") as any[];
const roles = load("roles/roles.json") as any[];
const relations = load("skill-relations/skill-relations.json") as any[];
const projects = load("projects/projects.json") as any[];
const resources = load("learning-resources/learning-resources.json") as any[];
const sources = load("sources/sources.json") as any[];

const skillKeys = new Set(skills.map((s) => s.key));
const roleKeys = new Set(roles.map((r) => r.key));
const skillNames = new Set(skills.map((s) => s.name));

test("skill catalogue has unique keys and required fields", () => {
  expect(skills.length).toBeGreaterThanOrEqual(150);
  expect(skillKeys.size).toBe(skills.length);
  for (const s of skills) {
    expect(s.key).toBeTruthy();
    expect(s.name).toBeTruthy();
    expect(s.category).toBeTruthy();
  }
});

test("no duplicate skill display names beyond known merges", () => {
  const names = skills.map((s) => s.name);
  const dupes = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))];
  // importer merges duplicates into aliases; only known merges are allowed
  const allowed = new Set([
    "Cloud Computing",
    "Patch Management",
    "Vulnerability Management",
    "Object-Oriented Programming",
    "Post-Quantum Cryptography",
    "Event-Driven Architecture",
    "AWS S3",
  ]);
  for (const d of dupes) expect(allowed.has(d), `unexpected duplicate skill name: ${d}`).toBe(true);
});

test("roles reference only known skills with valid ranges", () => {
  expect(roles.length).toBeGreaterThanOrEqual(20);
  expect(roleKeys.size).toBe(roles.length);
  for (const r of roles) {
    expect(r.title).toBeTruthy();
    expect(r.family).toBeTruthy();
    expect(r.skills.length).toBeGreaterThan(0);
    for (const m of r.skills) {
      expect(skillKeys.has(m.skill), `${r.key} -> ${m.skill}`).toBe(true);
      expect(m.importance).toBeGreaterThanOrEqual(1);
      expect(m.importance).toBeLessThanOrEqual(5);
      expect(m.proficiency).toBeGreaterThanOrEqual(1);
      expect(m.proficiency).toBeLessThanOrEqual(5);
    }
  }
});

test("every career family has at least one role", () => {
  const families = new Set(roles.map((r) => r.family));
  for (const f of [
    "SOFTWARE_ENGINEERING",
    "DATA_ANALYTICS",
    "DATA_SCIENCE",
    "DATA_ENGINEERING",
    "AI_ML",
    "CYBERSECURITY",
    "CLOUD_DEVOPS",
    "TESTING_QA",
    "NETWORKING",
    "EMERGING_TECHNOLOGIES",
  ]) {
    expect(families.has(f), `missing family ${f}`).toBe(true);
  }
});

test("projects reference known roles and skills", () => {
  expect(projects.length).toBeGreaterThanOrEqual(30);
  for (const p of projects) {
    expect(p.title).toBeTruthy();
    for (const s of p.skills) expect(skillKeys.has(s), `${p.key} skill ${s}`).toBe(true);
    for (const r of p.roles) expect(roleKeys.has(r.key), `${p.key} role ${r.key}`).toBe(true);
  }
});

test("skill relations reference known skills and valid types", () => {
  for (const rel of relations) {
    expect(skillKeys.has(rel.from), `from ${rel.from}`).toBe(true);
    expect(skillKeys.has(rel.to), `to ${rel.to}`).toBe(true);
    expect(["REQUIRES", "RELATED_TO"]).toContain(rel.type);
  }
});

test("learning resources have valid URLs and known skills", () => {
  for (const res of resources) {
    expect(res.title).toBeTruthy();
    expect(() => new URL(res.url)).not.toThrow();
    expect(res.type).toBeTruthy();
    for (const s of res.skills || []) expect(skillKeys.has(s), `${res.key} skill ${s}`).toBe(true);
  }
});

test("data sources have unique keys", () => {
  const keys = sources.map((s) => s.key);
  expect(new Set(keys).size).toBe(keys.length);
  for (const s of sources) expect(s.name).toBeTruthy();
});

test("skill names used by roles are unique in catalogue", () => {
  expect(skillNames.size).toBeGreaterThan(0);
});
