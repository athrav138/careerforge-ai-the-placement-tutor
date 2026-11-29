export function normalizeSkillName(value: string): string {
  return value.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/\s+/g, " ");
}

export function parseUniqueSkillNames(value: string): string[] {
  return [...new Set(value.split(",").map(normalizeSkillName).filter(Boolean))];
}
