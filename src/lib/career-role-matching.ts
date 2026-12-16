import { canonicalizeSkillKey } from "@/lib/skill-normalization";

export type CareerRoleCandidate = {
  id: string;
  title: string;
  requiredSkills: string[];
  skillRequirements?: CareerRoleSkillRequirement[];
};

export type CareerRoleSkillRequirement = {
  name: string;
  importance?: string | null;
  requiredScore?: number | null;
  requiredProficiency?: string | null;
  verified?: boolean;
};

export type CareerEvidenceSource = "ASSESSMENT" | "PROJECT" | "GITHUB" | "PROFESSIONAL" | "RESUME" | "LINKEDIN" | "DECLARED" | "INFERRED";

export type CareerSkillEvidence = {
  name: string;
  source: CareerEvidenceSource;
  /** Assessment percentage or the documented source credit from CAREER_SCORING_CONFIG. */
  score: number;
  observedAt?: string | null;
  detail?: string;
};

/**
 * Transparent score inputs. Source credits express evidence strength, not a
 * probability of employment. A measured assessment score always takes
 * precedence for that skill. Other sources are maxed (never added) so the
 * same skill cannot earn points repeatedly from duplicated evidence.
 */
export const CAREER_SCORING_CONFIG = {
  sourceCredits: {
    PROJECT: 80,
    GITHUB: 35,
    PROFESSIONAL: 70,
    RESUME: 45,
    LINKEDIN: 45,
    DECLARED: 30,
    INFERRED: 25,
  },
  // GitHub repository signals indicate supporting evidence only; they cannot
  // establish assessed proficiency and therefore receive weak-signal credits.
  githubConfidenceCredits: { HIGH: 50, MEDIUM: 40, LOW: 30 },
  professionalConfidenceCredits: { HIGH: 80, MEDIUM: 65, LOW: 45 },
  importanceWeights: { ESSENTIAL: 3, IMPORTANT: 2, OPTIONAL: 1 },
  defaultImportanceWeight: 1,
  /**
   * Days after which an evidence signal is flagged `stale` in explanations.
   * Stale evidence still counts toward scores — it is surfaced for
   * revalidation, never deleted or penalized. Permanent records (completed
   * projects, professional evidence) and self-declarations do not expire.
   * Assessment results age fastest because skills decay; synced profile
   * sources (GitHub, resume, LinkedIn) refresh on a half-yearly cadence.
   */
  freshnessDays: {
    ASSESSMENT: 365,
    GITHUB: 180,
    RESUME: 180,
    LINKEDIN: 365,
    PROJECT: null,
    PROFESSIONAL: null,
    DECLARED: null,
    INFERRED: null,
  } as const,
  scoringVersion: "evidence-v2",
} as const;

/** Evidence sources that represent demonstrated capability. */
const SUBSTANTIATED_SOURCES = new Set<CareerEvidenceSource>(["ASSESSMENT", "PROJECT", "PROFESSIONAL"]);
/** Supporting signals that help recommendations but do not verify proficiency. */
const WEAK_SOURCES = new Set<CareerEvidenceSource>(["DECLARED", "RESUME", "LINKEDIN", "GITHUB"]);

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
  evidenceMatchScore: number | null;
  /** Weighted share of role skills with any non-inferred signal (includes declarations). */
  evidenceCoverage: number | null;
  /** Weighted share of role skills backed by assessed, project, GitHub, or professional evidence. */
  substantiatedCoverage: number | null;
  assessedCoverage: number | null;
  demonstratedCoverage: number | null;
  declaredCoverage: number | null;
  assessedSkills: string[];
  demonstratedSkills: string[];
  /** Skills whose only signal is inferred professional evidence — shown, never scored. */
  inferredSkills: string[];
  evidenceSources: { skill: string; source: CareerEvidenceSource; observedAt: string | null; detail?: string; stale?: boolean }[];
  unknownSkills: string[];
  requirementCoverage: string;
};

export type CareerStudentEvidence = {
  declaredSkills: string[];
  assessedSkills: { name: string; score: number }[];
  portfolioSkills: string[];
  resumeSkills: string[];
  evidence?: CareerSkillEvidence[];
};

const legacyEvidence = (student: CareerStudentEvidence): CareerSkillEvidence[] => [
  ...student.declaredSkills.map((name) => ({ name, source: "DECLARED" as const, score: CAREER_SCORING_CONFIG.sourceCredits.DECLARED })),
  ...student.assessedSkills.map(({ name, score }) => ({ name, source: "ASSESSMENT" as const, score })),
  ...student.portfolioSkills.map((name) => ({ name, source: "PROJECT" as const, score: CAREER_SCORING_CONFIG.sourceCredits.PROJECT })),
  ...student.resumeSkills.map((name) => ({ name, source: "RESUME" as const, score: CAREER_SCORING_CONFIG.sourceCredits.RESUME })),
];

export type CareerRankOptions = {
  excludeRoleId?: string | null;
  limit?: number;
  /**
   * Ranking strategy. "match" (default) orders by evidence match score then
   * coverage — a role with few but strong signals can outrank a broadly
   * covered role. "coverage" orders by overall evidence coverage.
   * "substantiated" orders by coverage from verified-capability sources only.
   * All metrics remain visible in each result regardless of ordering.
   */
  rankBy?: "match" | "coverage" | "substantiated";
  /** Clock override for freshness classification (tests). */
  now?: Date;
};

function isStale(source: CareerEvidenceSource, observedAt: string | null | undefined, now: Date): boolean {
  const maxDays = CAREER_SCORING_CONFIG.freshnessDays[source];
  if (maxDays == null || !observedAt) return false;
  const observed = new Date(observedAt).getTime();
  if (!Number.isFinite(observed)) return false;
  return now.getTime() - observed > maxDays * 24 * 60 * 60 * 1000;
}

const coverageShare = (weight: number, total: number) => (total ? Math.round((weight / total) * 100) : null);

/** Rank catalog roles by normalized, provenance-aware evidence coverage. */
export function rankCareerRoles(
  roles: CareerRoleCandidate[],
  evidence: CareerStudentEvidence | string[],
  options: CareerRankOptions = {},
): CareerRoleRecommendation[] {
  const student: CareerStudentEvidence = Array.isArray(evidence)
    ? { declaredSkills: evidence, assessedSkills: [], portfolioSkills: [], resumeSkills: [] }
    : evidence as CareerStudentEvidence;
  const allEvidence = [...(student.evidence ?? legacyEvidence(student))]
    .filter((item) => canonicalizeSkillKey(item.name) && Number.isFinite(item.score) && item.score >= 0 && item.score <= 100);
  if (!allEvidence.length) return [];
  const evidenceBySkill = new Map<string, CareerSkillEvidence[]>();
  for (const item of allEvidence) {
    const key = canonicalizeSkillKey(item.name);
    const values = evidenceBySkill.get(key) ?? [];
    values.push(item);
    evidenceBySkill.set(key, values);
  }

  return roles
    .filter((role) => role.id !== options.excludeRoleId)
    .map((role) => {
      const requiredSkills: [string, CareerRoleSkillRequirement][] = [];
      const seenRequired = new Set<string>();
      const roleRequirements = role.skillRequirements?.length
        ? role.skillRequirements
        : role.requiredSkills.map((name) => ({ name }));
      for (const requirement of roleRequirements) {
        const key = canonicalizeSkillKey(requirement.name);
        if (!key || seenRequired.has(key)) continue;
        seenRequired.add(key);
        requiredSkills.push([key, requirement]);
      }
      const rows = requiredSkills.map(([key, requirement]) => {
        const items = evidenceBySkill.get(key) ?? [];
        // Inferred signals are provenance-only: they never produce a score,
        // coverage credit, or "supported" status for a role requirement.
        const scoringItems = items.filter((item) => item.source !== "INFERRED");
        const assessments = scoringItems.filter((item) => item.source === "ASSESSMENT");
        const selected = assessments.sort((a, b) => b.score - a.score)[0]
          ?? [...scoringItems].sort((a, b) => b.score - a.score)[0];
        const rawWeight = requirement.verified
          ? CAREER_SCORING_CONFIG.importanceWeights[(requirement.importance ?? "").toUpperCase() as keyof typeof CAREER_SCORING_CONFIG.importanceWeights]
          : CAREER_SCORING_CONFIG.defaultImportanceWeight;
        const weight = rawWeight ?? CAREER_SCORING_CONFIG.defaultImportanceWeight;
        const target = requirement.verified && requirement.requiredScore != null && requirement.requiredScore > 0
          ? requirement.requiredScore
          : null;
        const credit = selected
          ? target ? Math.min(100, (selected.score / target) * 100) : selected.score
          : null;
        return { key, requirement, items, selected, weight, credit };
      });
      const supportedSkills = rows.filter((row) => row.selected).map(({ requirement }) => requirement.name.trim());
      const missingSkills = rows.filter((row) => !row.selected).map(({ requirement }) => requirement.name.trim());
      const assessedSkills = rows.filter((row) => row.items.some((item) => item.source === "ASSESSMENT")).map(({ requirement }) => requirement.name.trim());
      const demonstratedSkills = rows.filter((row) => row.items.some((item) => ["PROJECT", "PROFESSIONAL"].includes(item.source))).map(({ requirement }) => requirement.name.trim());
      const declaredUnverifiedSkills = rows.filter((row) => row.items.some((item) => WEAK_SOURCES.has(item.source)) && !row.items.some((item) => SUBSTANTIATED_SOURCES.has(item.source))).map(({ requirement }) => requirement.name.trim());
      const inferredSkills = rows.filter((row) => row.items.length > 0 && row.items.every((item) => item.source === "INFERRED")).map(({ requirement }) => requirement.name.trim());
      const assessmentEvidence = rows.filter((row) => row.items.some((item) => item.source === "ASSESSMENT")).map((row) => ({ skill: row.requirement.name.trim(), score: row.items.find((item) => item.source === "ASSESSMENT")!.score }));
      const portfolioEvidence = rows.filter((row) => row.items.some((item) => item.source === "PROJECT")).map(({ requirement }) => requirement.name.trim());
      const resumeEvidence = rows.filter((row) => row.items.some((item) => item.source === "RESUME")).map(({ requirement }) => requirement.name.trim());
      const observedRows = rows.filter((row) => row.credit != null);
      const observedWeight = observedRows.reduce((total, row) => total + row.weight, 0);
      const totalWeight = rows.reduce((total, row) => total + row.weight, 0);
      const evidenceMatchScore = observedWeight
        ? Math.round(observedRows.reduce((total, row) => total + row.credit! * row.weight, 0) / observedWeight)
        : null;
      const evidenceCoverage = coverageShare(observedWeight, totalWeight);
      const substantiatedWeight = rows
        .filter((row) => row.selected && SUBSTANTIATED_SOURCES.has(row.selected.source))
        .reduce((total, row) => total + row.weight, 0);
      const assessedWeight = rows
        .filter((row) => row.items.some((item) => item.source === "ASSESSMENT"))
        .reduce((total, row) => total + row.weight, 0);
      const demonstratedWeight = rows
        .filter((row) => row.items.some((item) => ["PROJECT", "GITHUB", "PROFESSIONAL"].includes(item.source)))
        .reduce((total, row) => total + row.weight, 0);
      const declaredWeight = rows
        .filter((row) => row.items.some((item) => WEAK_SOURCES.has(item.source)))
        .reduce((total, row) => total + row.weight, 0);
      const now = options.now ?? new Date();
      const evidenceSources = rows.flatMap((row) => row.items.map((item) => ({
        skill: row.requirement.name.trim(), source: item.source, observedAt: item.observedAt ?? null, detail: item.detail,
        stale: isStale(item.source, item.observedAt, now) || undefined,
      })));
      const matchedCount = supportedSkills.length;
      return {
        roleId: role.id,
        role: role.title,
        matchScore: evidenceMatchScore ?? 0,
        matchedCount,
        explanation: evidenceMatchScore == null
          ? "No profile evidence currently covers this role's listed skills, so a match score is unavailable."
          : `${evidenceCoverage}% of weighted role-skill requirements have profile evidence. The ${evidenceMatchScore}% score reflects the strongest available evidence per observed skill; unobserved skills remain unknown, not failed.`,
        supportedSkills,
        declaredUnverifiedSkills,
        missingSkills,
        assessmentEvidence,
        portfolioEvidence,
        resumeEvidence,
        nextActions: [
          ...missingSkills.map((skill) => ({ skill, action: `Build evidence for ${skill}`, href: "/dashboard/roadmap" })),
          ...declaredUnverifiedSkills.map((skill) => ({ skill, action: `Verify ${skill}`, href: "/dashboard/aptitude" })),
        ],
        evidenceCount: supportedSkills.length,
        evidenceMatchScore,
        evidenceCoverage,
        substantiatedCoverage: coverageShare(substantiatedWeight, totalWeight),
        assessedCoverage: coverageShare(assessedWeight, totalWeight),
        demonstratedCoverage: coverageShare(demonstratedWeight, totalWeight),
        declaredCoverage: coverageShare(declaredWeight, totalWeight),
        assessedSkills,
        demonstratedSkills,
        inferredSkills,
        evidenceSources,
        unknownSkills: missingSkills,
        requirementCoverage: `${supportedSkills.length} of ${requiredSkills.length} listed skills have evidence`,
      };
    })
    .filter((role) => role.evidenceCount > 0)
    .sort((a, b) => {
      const primary = options.rankBy === "coverage"
        ? (b.evidenceCoverage ?? -1) - (a.evidenceCoverage ?? -1)
        : options.rankBy === "substantiated"
          ? (b.substantiatedCoverage ?? -1) - (a.substantiatedCoverage ?? -1)
          : (b.evidenceMatchScore ?? -1) - (a.evidenceMatchScore ?? -1);
      return primary
        || (b.evidenceCoverage ?? -1) - (a.evidenceCoverage ?? -1)
        || (b.substantiatedCoverage ?? -1) - (a.substantiatedCoverage ?? -1)
        || b.matchedCount - a.matchedCount
        || a.role.localeCompare(b.role);
    })
    .slice(0, Math.max(0, options.limit ?? 3));
}
