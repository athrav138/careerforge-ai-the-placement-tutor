// Job matching engine — pure, deterministic, client-safe.
// Scores a JobListing against a student's existing CareerForge evidence.
//
// Formula (documented for transparency):
//   requiredCoverage = matchedRequired / totalRequired        (1.0 when none required)
//   preferredCoverage = matchedPreferred / totalPreferred      (inherits requiredCoverage when none preferred)
//   evidenceScore = evidenceBackedMatchedSkills / matchedSkills  (0.0 when none matched)
//   matchPercentage = round(0.60 * req% + 0.15 * pref% + 0.25 * evidence%)
// A high score reflects skill overlap with available evidence only — it is not a
// hiring-probability or eligibility guarantee.

import { canonicalizeSkillKey } from "./skill-normalization";

export type StudentSkillEvidence = {
  name: string;
  /** True when the skill has an assessed SkillPerformance. */
  assessed: boolean;
  measuredScore: number | null;
};

export type StudentJobEvidence = {
  /** Declared skills (StudentSkill -> Skill). */
  declaredSkills: StudentSkillEvidence[];
  assessedSkills?: StudentSkillEvidence[];
  /** Skill names detected/matched by the latest resume analysis. */
  resumeSkills: string[];
  /** Skill names demonstrated by portfolio projects (skillsDemonstrated). */
  portfolioSkills: string[];
  /** Analyzer-linked public repository skill signals. */
  githubSkills?: string[];
  /** Self-reported LinkedIn skills; displayed as unverified profile evidence. */
  linkedinSkills?: string[];
  /** Existing professional-evidence records built from supported sources. */
  professionalSkills?: string[];
  targetRole: string | null;
};

export type JobSkillRequirements = {
  requiredSkills: string[];
  preferredSkills: string[];
};

export type JobCompatibilityInput = {
  experienceLevel: string | null;
  educationLevel: string | null;
  /** Student has a recorded degree/qualification. */
  hasEducation: boolean;
};

export type JobMatchResult = {
  /** Null when the listing states no skills at all — there is nothing honest to score. */
  matchPercentage: number | null;
  matchedRequired: string[];
  missingRequired: string[];
  matchedPreferred: string[];
  missingPreferred: string[];
  /** Matched skills backed by assessment, resume, or portfolio evidence. */
  evidenceBacked: string[];
  evidenceProvenance: { skill: string; sources: string[] }[];
  /** Matched skills known only from self-declaration. */
  declaredUnverified: string[];
  educationCompatible: boolean | null;
  experienceCompatible: boolean | null;
  eligibilityNotes: string[];
  improvements: string[];
};

export function normalizeSkillKey(name: string): string {
  return canonicalizeSkillKey(name);
}

const EXPERIENCE_RANK: Record<string, number> = {
  FRESHER: 0,
  JUNIOR: 1,
  MID: 2,
  SENIOR: 3,
};

const STUDENT_EXPERIENCE_RANK = 0; // students are treated as fresher-level

export function computeJobMatch(
  requirements: JobSkillRequirements,
  student: StudentJobEvidence,
  compatibility?: JobCompatibilityInput,
): JobMatchResult {
  // Build normalized skill universe: name -> evidence flags.
  const universe = new Map<string, { declared: boolean; evidence: boolean; sources: Set<string> }>();
  const add = (name: string, source: string, verifiedSignal: boolean) => {
    const key = normalizeSkillKey(name);
    if (!key) return;
    const entry = universe.get(key) ?? { declared: false, evidence: false, sources: new Set<string>() };
    entry.declared = entry.declared || source === "DECLARED";
    entry.evidence = entry.evidence || verifiedSignal;
    entry.sources.add(source);
    universe.set(key, entry);
  };
  for (const skill of student.declaredSkills) {
    add(skill.name, skill.assessed ? "ASSESSMENT" : "DECLARED", skill.assessed);
  }
  for (const skill of student.assessedSkills ?? []) add(skill.name, "ASSESSMENT", true);
  for (const name of student.resumeSkills) add(name, "RESUME", false);
  for (const name of student.portfolioSkills) add(name, "PROJECT", true);
  for (const name of student.githubSkills ?? []) add(name, "GITHUB", true);
  for (const name of student.linkedinSkills ?? []) add(name, "LINKEDIN", false);
  for (const name of student.professionalSkills ?? []) add(name, "PROFESSIONAL", true);

  const matchList = (names: string[]) => {
    const matched: string[] = [];
    const missing: string[] = [];
    const seen = new Set<string>();
    for (const name of names) {
      const trimmed = name.trim();
      if (!trimmed) continue;
      const key = normalizeSkillKey(trimmed);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      if (universe.has(key)) matched.push(trimmed);
      else missing.push(trimmed);
    }
    return { matched, missing };
  };

  const required = matchList(requirements.requiredSkills);
  const preferred = matchList(requirements.preferredSkills);

  const evidenceBacked: string[] = [];
  const declaredUnverified: string[] = [];
  for (const name of [...required.matched, ...preferred.matched]) {
    const entry = universe.get(normalizeSkillKey(name));
    if (!entry) continue;
    if (entry.evidence) evidenceBacked.push(name);
    else declaredUnverified.push(name);
  }

  const reqTotal = required.matched.length + required.missing.length;
  const prefTotal = preferred.matched.length + preferred.missing.length;
  const allMatched = [...required.matched, ...preferred.matched];
  const evidenceCoverage = allMatched.length === 0
    ? 0
    : allMatched.filter((name) => evidenceBacked.includes(name)).length / allMatched.length;
  const evidenceProvenance = [...new Set(allMatched)].flatMap((name) => {
    const sources = universe.get(normalizeSkillKey(name))?.sources;
    return sources?.size ? [{ skill: name, sources: [...sources] }] : [];
  });

  // When one skill list is empty its coverage inherits the other so a single
  // stated list still produces a meaningful score. When both are empty there
  // is no skill signal and the score is honestly unavailable (null).
  let matchPercentage: number | null = null;
  if (reqTotal > 0 || prefTotal > 0) {
    const reqCoverage = reqTotal > 0 ? required.matched.length / reqTotal : null;
    const prefCoverage = prefTotal > 0 ? preferred.matched.length / prefTotal : null;
    const effectiveReq = reqCoverage ?? prefCoverage ?? 0;
    const effectivePref = prefCoverage ?? reqCoverage ?? 0;
    matchPercentage = Math.max(0, Math.min(100, Math.round(
      effectiveReq * 60 + effectivePref * 15 + evidenceCoverage * 25,
    )));
  }

  const eligibilityNotes: string[] = [];
  const improvements: string[] = [];
  let educationCompatible: boolean | null = null;
  let experienceCompatible: boolean | null = null;

  if (compatibility?.experienceLevel) {
    const level = compatibility.experienceLevel.toUpperCase();
    if (level === "ANY") {
      experienceCompatible = true;
    } else if (level in EXPERIENCE_RANK) {
      const requiredRank = EXPERIENCE_RANK[level];
      experienceCompatible = requiredRank <= STUDENT_EXPERIENCE_RANK + 1; // JUNIOR ok, MID+ flagged
      if (!experienceCompatible) {
        eligibilityNotes.push(`This role typically expects ${level.toLowerCase()}-level experience; your profile is student/fresher level.`);
      } else if (requiredRank === EXPERIENCE_RANK.JUNIOR) {
        eligibilityNotes.push("Entry-level friendly, but some junior experience may be expected.");
      }
    }
  }

  if (compatibility?.educationLevel) {
    const edu = compatibility.educationLevel.toUpperCase();
    const requiresDegree = !edu.includes("NONE") && !edu.includes("DIPLOMA") && edu.length > 0;
    if (requiresDegree) {
      educationCompatible = compatibility.hasEducation ? true : null;
      if (educationCompatible === null) {
        eligibilityNotes.push("Education requirement is unverified — add your degree details to your profile.");
      }
    }
  }

  const topMissing = required.missing.slice(0, 3);
  for (const skill of topMissing) {
    improvements.push(`Learn or get assessed on "${skill}" — it is a required skill for this role.`);
  }
  const unverified = declaredUnverified.slice(0, 3);
  for (const skill of unverified) {
    improvements.push(`Verify your declared skill "${skill}" through an assessment or project evidence.`);
  }
  if (improvements.length === 0 && required.missing.length === 0) {
    improvements.push(
      matchPercentage === null
        ? "This listing does not state skill requirements, so a match score is unavailable — review the job description directly."
        : "Your profile covers the stated requirements — review the job description and prepare interview answers.",
    );
  }

  return {
    matchPercentage,
    matchedRequired: required.matched,
    missingRequired: required.missing,
    matchedPreferred: preferred.matched,
    missingPreferred: preferred.missing,
    evidenceBacked,
    evidenceProvenance,
    declaredUnverified,
    educationCompatible,
    experienceCompatible,
    eligibilityNotes,
    improvements: improvements.slice(0, 5),
  };
}

export const JOB_APPLICATION_STAGES = [
  "SAVED",
  "INTERESTED",
  "PREPARING",
  "APPLIED",
  "ASSESSMENT",
  "INTERVIEW",
  "OFFER",
  "REJECTED",
  "WITHDRAWN",
] as const;

export type JobApplicationStage = (typeof JOB_APPLICATION_STAGES)[number];

export function isJobApplicationStage(value: unknown): value is JobApplicationStage {
  return typeof value === "string" && (JOB_APPLICATION_STAGES as readonly string[]).includes(value);
}
