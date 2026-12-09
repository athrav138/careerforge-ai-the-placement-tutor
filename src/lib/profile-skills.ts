export function buildDeclaredSkillCreateData(studentProfileId: string, skillId: string) {
  return { studentProfileId, skillId, level: null } as const;
}

export function normalizeDeclaredSkillLevel(level: string | null | undefined) {
  if (!level || level.trim().toLocaleUpperCase("en-US") === "UNASSESSED") return null;
  return level;
}


export function resolveProfileSkillIds(
  declaredNames: string[],
  availableSkills: { id: string; name: string }[],
) {
  const idsByName = new Map<string, string>();
  const ambiguousNames = new Set<string>();
  for (const skill of availableSkills) {
    const key = skill.name.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/\s+/g, " ");
    if (idsByName.has(key)) ambiguousNames.add(key);
    else idsByName.set(key, skill.id);
  }
  const skillIds = declaredNames.map((name) => idsByName.get(name.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/\s+/g, " ")));
  const missingNames = declaredNames.filter((name, index) => !skillIds[index]);
  return { skillIds, missingNames, ambiguousNames: [...ambiguousNames] };
}
