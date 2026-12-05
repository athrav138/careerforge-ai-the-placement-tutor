// Pure project-ranking helpers — no Prisma imports so they can be
// unit-tested directly. projects.ts supplies the data.

export type CanonicalDifficulty = "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | "EXPERT";

const CANONICAL = new Set<CanonicalDifficulty>(["BEGINNER", "INTERMEDIATE", "ADVANCED", "EXPERT"]);

// Legacy values seen in existing rows/fixtures. Unknown values are NOT
// silently bucketed — normalizeDifficulty returns null for them.
const LEGACY_DIFFICULTY: Record<string, CanonicalDifficulty> = {
  EASY: "BEGINNER",
  MEDIUM: "INTERMEDIATE",
  HARD: "ADVANCED",
};

export function normalizeDifficulty(value: string | null | undefined): CanonicalDifficulty | null {
  if (!value) return null;
  const key = value.trim().toUpperCase();
  if (!key) return null;
  if (CANONICAL.has(key as CanonicalDifficulty)) return key as CanonicalDifficulty;
  return LEGACY_DIFFICULTY[key] ?? null;
}

export function idealDifficulty(knownRatio: number): CanonicalDifficulty {
  if (knownRatio < 0.35) return "BEGINNER";
  if (knownRatio < 0.7) return "INTERMEDIATE";
  return "ADVANCED";
}

/**
 * Difficulty suitability score. Unknown/unparseable difficulty scores 0
 * (neutral) rather than being silently classified into a band.
 */
export function difficultyScore(difficulty: string | null | undefined, knownRatio: number): number {
  const canonical = normalizeDifficulty(difficulty);
  if (!canonical) return 0;
  return canonical === idealDifficulty(knownRatio) ? 5 : 2;
}

export interface ProjectRoleLink {
  careerRoleId: string;
  isPrimary: boolean;
}

/**
 * Career relevance from ProjectRole links (canonical) with fallback to the
 * legacy single careerRoleId. Primary link = 25, secondary = 15,
 * legacy-only match = 25 (preserves previous behaviour for old rows).
 */
export function careerRelevanceScore(
  project: { careerRoleId: string | null; projectRoles?: ProjectRoleLink[] },
  targetCareerId: string | null,
): number {
  if (!targetCareerId) return 0;
  const links = project.projectRoles ?? [];
  if (links.length > 0) {
    if (links.some((link) => link.careerRoleId === targetCareerId && link.isPrimary)) return 25;
    if (links.some((link) => link.careerRoleId === targetCareerId)) return 15;
    return 0;
  }
  return project.careerRoleId === targetCareerId ? 25 : 0;
}
