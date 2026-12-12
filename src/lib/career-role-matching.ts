import { canonicalizeSkillKey } from "@/lib/skill-normalization";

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
  supportedSkills: string[];
  declaredUnverifiedSkills: string[];
  missingSkills: string[];
  assessmentEvidence: { skill: string; score: number }[];
  portfolioEvidence: string[];
  resumeEvidence: string[];
  nextActions: { skill: string; action: string; href: string }[];
  matchedCount: number;
  evidenceCount: number;
};

export type CareerStudentEvidence = {
  declaredSkills: string[];
  assessedSkills: { name: string; score: number }[];
  portfolioSkills: string[];
  resumeSkills: string[];
};

/** Rank catalog roles by overlap with declared profile skills. */
export function rankCareerRoles(
  roles: CareerRoleCandidate[],
  evidence: CareerStudentEvidence | string[],
  options: { excludeRoleId?: string | null; limit?: number } = {},
): CareerRoleRecommendation[] {
  const student: CareerStudentEvidence = Array.isArray(evidence)
    ? { declaredSkills: evidence, assessedSkills: [], portfolioSkills: [], resumeSkills: [] }
    : evidence as CareerStudentEvidence;
  const keys = (names: string[]) => new Set(names.map(canonicalizeSkillKey).filter(Boolean));
  const declared = keys(student.declaredSkills);
  const assessed = new Map(student.assessedSkills.map((item) => [canonicalizeSkillKey(item.name), item.score]));
  const portfolio = keys(student.portfolioSkills);
  const resume = keys(student.resumeSkills);
  if (!declared.size && !assessed.size && !portfolio.size && !resume.size) return [];

  return roles
    .filter((role) => role.id !== options.excludeRoleId)
    .map((role) => {
      const requiredSkills: [string, string][] = [];
      const seenRequired = new Set<string>();
      for (const name of role.requiredSkills) {
        const key = canonicalizeSkillKey(name);
        if (!key || seenRequired.has(key)) continue;
        seenRequired.add(key);
        requiredSkills.push([key, name.trim()]);
      }
      const matchedSkills = requiredSkills.filter(([key]) => declared.has(key));
      const supportedSkills = requiredSkills.filter(([key]) => assessed.has(key) || portfolio.has(key) || resume.has(key)).map(([, name]) => name);
      const declaredUnverifiedSkills = requiredSkills.filter(([key]) => declared.has(key) && !assessed.has(key) && !portfolio.has(key) && !resume.has(key)).map(([, name]) => name);
      const missingSkills = requiredSkills.filter(([key]) => !declared.has(key) && !assessed.has(key) && !portfolio.has(key) && !resume.has(key)).map(([, name]) => name);
      const assessmentEvidence = requiredSkills.filter(([key]) => assessed.has(key)).map(([key, name]) => ({ skill: name, score: assessed.get(key)! }));
      const portfolioEvidence = requiredSkills.filter(([key]) => portfolio.has(key)).map(([, name]) => name);
      const resumeEvidence = requiredSkills.filter(([key]) => resume.has(key)).map(([, name]) => name);
      return {
        roleId: role.id,
        role: role.title,
        matchScore: requiredSkills.length ? Math.round((matchedSkills.length / requiredSkills.length) * 100) : 0,
        matchedCount: matchedSkills.length,
        explanation: `${matchedSkills.length} of ${requiredSkills.length} listed skills are declared; ${supportedSkills.length} ${supportedSkills.length === 1 ? "has" : "have"} assessment, portfolio, or resume evidence.`,
        supportedSkills,
        declaredUnverifiedSkills,
        missingSkills,
        assessmentEvidence,
        portfolioEvidence,
        resumeEvidence,
        nextActions: [
          ...missingSkills.map((skill) => ({ skill, action: `Learn ${skill}`, href: "/dashboard/roadmap" })),
          ...declaredUnverifiedSkills.map((skill) => ({ skill, action: `Verify ${skill}`, href: "/dashboard/aptitude" })),
        ],
        evidenceCount: supportedSkills.length + declaredUnverifiedSkills.length,
      };
    })
    .filter((role) => role.matchedCount > 0 || role.evidenceCount > 0)
    .sort((a, b) => b.matchScore - a.matchScore || b.matchedCount - a.matchedCount || a.role.localeCompare(b.role))
    .slice(0, Math.max(0, options.limit ?? 3));
}
