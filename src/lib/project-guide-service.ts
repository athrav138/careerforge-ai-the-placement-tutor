import "server-only";

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateProjectGuideCatalog, type ProjectCatalogSource } from "@/lib/project-guide-catalog-core";
import type { ProjectLearningGuide } from "@/lib/project-learning-guide-types";

type RoleSource = { key: string; title: string };
type SkillSource = { key: string; name: string };
export type ProjectSummary = {
  key: string;
  title: string;
  description: string;
  category: string;
  difficulty: string;
  estimatedHours: number;
  roles: Array<{ key: string; title: string; isPrimary: boolean }>;
  skills: Array<{ key: string; name: string }>;
  technologies: string[];
  outcomes: string[];
  prerequisites: string[];
  guideAvailable: boolean;
};

let cached: { projects: ProjectSummary[]; projectByKey: Map<string, ProjectSummary>; guides: Map<string, ProjectLearningGuide> } | undefined;

function readJson<T>(absolutePath: string, sourceLabel: string): T {
  try {
    return JSON.parse(readFileSync(absolutePath, "utf8")) as T;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown read error";
    throw new Error(`Unable to load project guide data (${sourceLabel}): ${message}`);
  }
}

function loadCatalog() {
  if (cached) return cached;
  const projects = readJson<ProjectCatalogSource[]>(join(process.cwd(), "prisma", "data", "projects", "projects.json"), "prisma/data/projects/projects.json");
  const roles = readJson<RoleSource[]>(join(process.cwd(), "prisma", "data", "roles", "roles.json"), "prisma/data/roles/roles.json");
  const skills = readJson<SkillSource[]>(join(process.cwd(), "prisma", "data", "skills", "skills.json"), "prisma/data/skills/skills.json");
  const guideCatalog = readJson<unknown>(join(process.cwd(), "prisma", "data", "projects", "project-learning-guides.v1.json"), "prisma/data/projects/project-learning-guides.v1.json");
  const roleByKey = new Map(roles.map((role) => [role.key, role]));
  const skillByKey = new Map(skills.map((skill) => [skill.key, skill]));
  const validated = validateProjectGuideCatalog(guideCatalog, projects, new Set(roleByKey.keys()), new Set(skillByKey.keys()));
  const summaries = projects.map((project): ProjectSummary => {
    const guide = validated.guides.get(project.key);
    return {
      key: project.key,
      title: project.title,
      description: project.description,
      category: project.category,
      difficulty: project.difficulty,
      estimatedHours: project.estimatedHours,
      roles: project.roles.map((link) => ({ key: link.key, title: roleByKey.get(link.key)?.title ?? link.key, isPrimary: link.isPrimary })),
      skills: project.skills.map((key) => ({ key, name: skillByKey.get(key)?.name ?? key })),
      technologies: guide?.technologyStack.recommended ?? [],
      outcomes: project.outcomes ?? [],
      prerequisites: project.prerequisites ?? [],
      guideAvailable: Boolean(guide),
    };
  });
  cached = { projects: summaries, projectByKey: new Map(summaries.map((project) => [project.key, project])), guides: validated.guides };
  return cached;
}

/** Small listing payload only; guide bodies remain server-side until a detail request. */
export function getProjectCatalogSummary() {
  return loadCatalog().projects;
}

/** Exact stable-key lookup. A project without a guide remains accessible with guide=null. */
export function getProjectDetailByKey(key: string) {
  const catalog = loadCatalog();
  const project = catalog.projectByKey.get(key);
  if (!project) return null;
  return { project, guide: catalog.guides.get(key) ?? null };
}
