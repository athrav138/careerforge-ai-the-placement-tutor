import type { ProjectSummary } from "@/lib/project-guide-service";

export const PROJECT_DIFFICULTIES = ["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const;
export type ProjectCatalogFilters = { search: string; role: string; difficulty: string; technology: string; skillName: string };

export const EMPTY_PROJECT_FILTERS: ProjectCatalogFilters = { search: "", role: "", difficulty: "", technology: "", skillName: "" };

export function parseProjectCatalogFilters(params: URLSearchParams, projects: ProjectSummary[]) {
  const filters = { ...EMPTY_PROJECT_FILTERS };
  const errors: string[] = [];
  const roles = new Set(projects.flatMap((project) => project.roles.map((role) => role.key)));
  const technologies = new Set(projects.flatMap((project) => project.technologies));
  const skillNames = new Set(projects.flatMap((project) => project.skills.map((skill) => skill.name)));
  const search = (params.get("q") ?? "").trim();
  if (search.length > 100) errors.push("Search text was longer than 100 characters and has been cleared.");
  else filters.search = search;

  const role = params.get("role") ?? "";
  if (role && roles.has(role)) filters.role = role;
  else if (role) errors.push("Unknown career role filter; showing all roles.");

  const difficulty = (params.get("difficulty") ?? "").toUpperCase();
  if (difficulty && PROJECT_DIFFICULTIES.includes(difficulty as (typeof PROJECT_DIFFICULTIES)[number])) filters.difficulty = difficulty;
  else if (difficulty) errors.push("Unknown difficulty filter; showing all levels.");

  const technology = params.get("technology") ?? "";
  if (technology && technologies.has(technology)) filters.technology = technology;
  else if (technology) errors.push("Unknown technology filter; showing all technologies.");

  const skillName = params.get("skillName") ?? "";
  if (skillName && skillNames.has(skillName)) filters.skillName = skillName;
  else if (skillName) errors.push("Unknown skill filter; showing all skills.");

  return { filters, errors };
}

export function filterProjectCatalog(projects: ProjectSummary[], filters: ProjectCatalogFilters) {
  const search = filters.search.trim().toLocaleLowerCase("en-US");
  const selectedSkill = filters.skillName.toLocaleLowerCase("en-US");
  return projects.filter((project) => {
    const searchable = [
      project.title,
      project.description,
      project.category,
      ...project.roles.map((role) => role.title),
      ...project.technologies,
      ...project.skills.map((skill) => skill.name),
    ].join(" ").toLocaleLowerCase("en-US");
    return (!search || searchable.includes(search))
      && (!filters.role || project.roles.some((role) => role.key === filters.role))
      && (!filters.difficulty || project.difficulty === filters.difficulty)
      && (!filters.technology || project.technologies.includes(filters.technology))
      && (!selectedSkill || project.skills.some((skill) => skill.name.toLocaleLowerCase("en-US") === selectedSkill));
  });
}
