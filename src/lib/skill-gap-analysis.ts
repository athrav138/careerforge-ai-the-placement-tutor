export const PROFICIENCY_BANDS = [
  { level: "BEGINNER", label: "Beginner", minScore: 0, maxScore: 39 },
  { level: "BASIC", label: "Basic", minScore: 40, maxScore: 59 },
  { level: "INTERMEDIATE", label: "Intermediate", minScore: 60, maxScore: 79 },
  { level: "ADVANCED", label: "Advanced", minScore: 80, maxScore: 100 },
] as const;

export type ProficiencyLevel = (typeof PROFICIENCY_BANDS)[number]["level"];
export type GapSeverity = "NONE" | "LOW" | "MEDIUM" | "HIGH" | "UNVERIFIED" | "NOT_REQUIRED";
export type SkillPriority = "ASSESSMENT_NEEDED" | "HIGH" | "MEDIUM" | "LOW";

export type DeclaredSkillEvidence = { skillId: string; name: string; declaredLevel?: string | null; sources?: string[]; profileDeclared?: boolean };
export type DemonstratedSkillEvidence = { skillId: string; name: string; source: string; observedAt?: Date | null };
export type AssessedSkillEvidence = { skillId: string; name: string; accuracy: number; assessmentCount: number; lastAssessedAt: Date | null };
export type RoleSkillRequirement = {
  skillId: string;
  name: string;
  importance: "ESSENTIAL" | "IMPORTANT" | "OPTIONAL" | string;
  requiredProficiency: string | null;
  requiredScore?: number | null;
  mandatory: boolean;
  source: string | null;
  verifiedAt: Date | null;
};

export type SkillAnalysisRow = {
  skillId: string;
  name: string;
  declared: boolean;
  declaredLevel: string | null;
  declaredSources: string[];
  assessed: boolean;
  demonstrated: boolean;
  demonstrationSources: string[];
  evidenceStatus: "MISSING" | "DECLARED" | "ASSESSED" | "DEMONSTRATED" | "ASSESSED_AND_DEMONSTRATED";
  measuredScore: number | null;
  proficiency: ProficiencyLevel | null;
  assessmentCount: number;
  lastAssessedAt: Date | null;
  required: boolean;
  requiredProficiency: ProficiencyLevel | null;
  requiredScore: number | null;
  importance: string | null;
  mandatory: boolean;
  requirementSource: string | null;
  requirementVerifiedAt: Date | null;
  gapPoints: number | null;
  severity: GapSeverity;
  priority: SkillPriority;
};

export type SkillGapAnalysis = {
  skills: SkillAnalysisRow[];
  requiredSkillCount: number;
  assessedRequiredSkillCount: number;
  unassessedRequiredSkillCount: number;
  demonstratedRequiredSkillCount: number;
  coveragePercentage: number | null;
  highPriorityCount: number;
};

export function getSkillLearningPriorities(analysis: SkillGapAnalysis) {
  return analysis.skills
    .filter((skill) => skill.required && skill.severity !== "NONE")
    .map((skill) => ({
      skillId: skill.skillId,
      name: skill.name,
      priority: skill.priority,
      severity: skill.severity,
      assessmentNeeded: skill.priority === "ASSESSMENT_NEEDED",
      demonstrated: skill.demonstrated,
      evidenceStatus: skill.evidenceStatus,
      nextEvidenceAction: skill.assessed && !skill.demonstrated ? "Build a project or portfolio example" : !skill.assessed ? "Complete a skill assessment" : "Strengthen project evidence",
      measuredScore: skill.measuredScore,
      gapPoints: skill.gapPoints,
    }));
}

const REQUIREMENT_MINIMUMS: Record<ProficiencyLevel, number> = {
  BEGINNER: 0,
  BASIC: 40,
  INTERMEDIATE: 60,
  ADVANCED: 80,
};

export function proficiencyForScore(score: number | null | undefined): ProficiencyLevel | null {
  if (score == null || !Number.isFinite(score) || score < 0 || score > 100) return null;
  return PROFICIENCY_BANDS.find(({ minScore, maxScore }) => score >= minScore && score <= maxScore)?.level ?? null;
}

export function analyzeSkillGap(input: {
  declared: boolean;
  measuredScore: number | null;
  requirement: RoleSkillRequirement | null;
}): Pick<SkillAnalysisRow, "proficiency" | "requiredProficiency" | "requiredScore" | "gapPoints" | "severity" | "priority"> {
  const proficiency = proficiencyForScore(input.measuredScore);
  if (!input.requirement) {
    return {
      proficiency,
      requiredProficiency: null,
      requiredScore: null,
      gapPoints: null,
      severity: "NOT_REQUIRED",
      priority: "LOW",
    };
  }

  const requirementVerified = input.requirement.verifiedAt != null;
  const requiredProficiency = requirementVerified
    ? normalizeProficiency(input.requirement.requiredProficiency)
    : null;
  const explicitRequiredScore = input.requirement.requiredScore;
  const requiredScore = requirementVerified && explicitRequiredScore != null && Number.isFinite(explicitRequiredScore) && explicitRequiredScore >= 0 && explicitRequiredScore <= 100
    ? explicitRequiredScore
    : requirementVerified && requiredProficiency ? REQUIREMENT_MINIMUMS[requiredProficiency] : null;
  if (input.measuredScore == null) {
    return {
      proficiency,
      requiredProficiency,
      requiredScore,
      gapPoints: null,
      severity: "UNVERIFIED",
      priority: "ASSESSMENT_NEEDED",
    };
  }
  if (requiredScore == null) {
    return {
      proficiency,
      requiredProficiency,
      requiredScore,
      gapPoints: null,
      severity: "UNVERIFIED",
      priority: "LOW",
    };
  }

  const gapPoints = Math.max(0, requiredScore - input.measuredScore);
  const severity: GapSeverity = gapPoints === 0
    ? "NONE"
    : gapPoints <= 15
      ? "LOW"
      : gapPoints <= 30
        ? "MEDIUM"
        : "HIGH";

  return {
    proficiency,
    requiredProficiency,
    requiredScore,
    gapPoints,
    severity,
    priority: calculatePriority(severity, input.requirement.importance, input.requirement.mandatory),
  };
}

export function buildSkillGapAnalysis(input: {
  declaredSkills: DeclaredSkillEvidence[];
  assessedSkills: AssessedSkillEvidence[];
  requirements: RoleSkillRequirement[];
  demonstratedSkills?: DemonstratedSkillEvidence[];
}): SkillGapAnalysis {
  const declared = new Map(input.declaredSkills.map((skill) => [skill.skillId, skill]));
  const assessed = new Map(input.assessedSkills.map((skill) => [skill.skillId, skill]));
  const requirements = new Map(input.requirements.map((requirement) => [requirement.skillId, requirement]));
  const demonstrated = new Map<string, DemonstratedSkillEvidence[]>();
  for (const evidence of input.demonstratedSkills ?? []) {
    demonstrated.set(evidence.skillId, [...(demonstrated.get(evidence.skillId) ?? []), evidence]);
  }
  const allIds = new Set([...declared.keys(), ...assessed.keys(), ...requirements.keys(), ...demonstrated.keys()]);

  const skills = [...allIds].map((skillId): SkillAnalysisRow => {
    const declaredSkill = declared.get(skillId);
    const assessedSkill = assessed.get(skillId);
    const demonstrations = demonstrated.get(skillId) ?? [];
    const requirement = requirements.get(skillId) ?? null;
    const gap = analyzeSkillGap({
      declared: Boolean(declaredSkill),
      measuredScore: assessedSkill?.accuracy ?? null,
      requirement,
    });
    return {
      skillId,
      name: requirement?.name ?? assessedSkill?.name ?? declaredSkill?.name ?? "Unknown skill",
      declared: Boolean(declaredSkill),
      declaredLevel: declaredSkill?.declaredLevel ?? null,
      declaredSources: [...new Set([...(declaredSkill?.sources ?? []), ...(declaredSkill && declaredSkill.profileDeclared !== false ? ["PROFILE"] : [])])],
      assessed: Boolean(assessedSkill),
      demonstrated: demonstrations.length > 0,
      demonstrationSources: [...new Set(demonstrations.map(({ source }) => source))],
      evidenceStatus: assessedSkill && demonstrations.length ? "ASSESSED_AND_DEMONSTRATED"
        : assessedSkill ? "ASSESSED"
          : demonstrations.length ? "DEMONSTRATED"
            : declaredSkill ? "DECLARED" : "MISSING",
      measuredScore: assessedSkill?.accuracy ?? null,
      proficiency: gap.proficiency,
      assessmentCount: assessedSkill?.assessmentCount ?? 0,
      lastAssessedAt: assessedSkill?.lastAssessedAt ?? null,
      required: Boolean(requirement),
      requiredProficiency: gap.requiredProficiency,
      requiredScore: gap.requiredScore,
      importance: requirement?.importance ?? null,
      mandatory: requirement?.mandatory ?? false,
      requirementSource: requirement?.source ?? null,
      requirementVerifiedAt: requirement?.verifiedAt ?? null,
      gapPoints: gap.gapPoints,
      severity: gap.severity,
      priority: gap.priority,
    };
  }).sort((a, b) => {
    const priorityOrder: Record<SkillPriority, number> = { HIGH: 0, ASSESSMENT_NEEDED: 1, MEDIUM: 2, LOW: 3 };
    return priorityOrder[a.priority] - priorityOrder[b.priority]
      || a.name.localeCompare(b.name);
  });

  const required = skills.filter((skill) => skill.required);
  const assessedRequiredSkillCount = required.filter((skill) => skill.assessed).length;
  return {
    skills,
    requiredSkillCount: required.length,
    assessedRequiredSkillCount,
    unassessedRequiredSkillCount: required.length - assessedRequiredSkillCount,
    demonstratedRequiredSkillCount: required.filter((skill) => skill.demonstrated).length,
    coveragePercentage: required.length ? Math.round((assessedRequiredSkillCount / required.length) * 100) : null,
    highPriorityCount: required.filter((skill) => skill.priority === "HIGH").length,
  };
}

function normalizeProficiency(value: string | null): ProficiencyLevel | null {
  if (!value) return null;
  const normalized = value.trim().toUpperCase();
  return PROFICIENCY_BANDS.some((band) => band.level === normalized)
    ? normalized as ProficiencyLevel
    : null;
}

function calculatePriority(severity: GapSeverity, importance: string, mandatory: boolean): SkillPriority {
  const essential = mandatory || importance.toUpperCase() === "ESSENTIAL";
  if (severity === "UNVERIFIED") return "ASSESSMENT_NEEDED";
  if (severity === "NONE") return "LOW";
  if (severity === "HIGH") return essential || importance.toUpperCase() === "IMPORTANT" ? "HIGH" : "MEDIUM";
  if (severity === "MEDIUM") return essential ? "HIGH" : importance.toUpperCase() === "IMPORTANT" ? "MEDIUM" : "LOW";
  return essential ? "MEDIUM" : "LOW";
}
