export function buildDeclaredSkillCreateData(studentProfileId: string, skillId: string) {
  return { studentProfileId, skillId, level: null } as const;
}
