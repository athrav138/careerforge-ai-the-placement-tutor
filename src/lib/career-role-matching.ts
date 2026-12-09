import { normalizeSkillName } from "@/lib/skill-normalization";

export type CareerRoleCandidate = {
  id: string;
  title: string;
  requiredSkills: string[];
};

export type CareerRoleRecommendation = {
  roleId: string;
  role: string;
  matchScore: number;
  explanation: string;
};

/** Rank catalog roles by overlap with declared profile skills. */
export function rankCareerRoles(
  roles: CareerRoleCandidate[],
  declaredSkillNames: string[],
  options: { excludeRoleId?: string | null; limit?: number } = {},
): CareerRoleRecommendation[] {
  const declared = new Set(declaredSkillNames.map(normalizeSkillName).filter(Boolean));
  if (!declared.size) return [];

  return roles
    .filter((role) => role.id !== options.excludeRoleId)
    .map((role) => {
      const requiredSkills = [...new Set(role.requiredSkills.map(normalizeSkillName).filter(Boolean))];
      const matchedSkills = requiredSkills.filter((skill) => declared.has(skill));
      return {
        roleId: role.id,
        role: role.title,
        matchScore: requiredSkills.length ? Math.round((matchedSkills.length / requiredSkills.length) * 100) : 0,
        matchedCount: matchedSkills.length,
        explanation: `Matches ${matchedSkills.length} of ${requiredSkills.length} listed role skills.`,
      };
    })
    .filter((role) => role.matchedCount > 0)
    .sort((a, b) => b.matchScore - a.matchScore || b.matchedCount - a.matchedCount || a.role.localeCompare(b.role))
    .slice(0, Math.max(0, options.limit ?? 3))
    .map(({ roleId, role, matchScore, explanation }) => ({ roleId, role, matchScore, explanation }));
}
