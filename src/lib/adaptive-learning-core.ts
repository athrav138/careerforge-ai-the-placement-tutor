/**
 * Phase 21 — adaptive learning priority builder (pure, no I/O).
 *
 * Converts skill-gap evidence states into explainable learning priorities.
 * Kept separate from `adaptive-learning.ts` so unit tests can import it
 * without pulling in server-only/prisma dependencies.
 */

export type LearningEvidenceState =
  | "MISSING"
  | "DECLARED"
  | "ASSESSED"
  | "DEMONSTRATED"
  | "ASSESSED_AND_DEMONSTRATED";

export type LearningActivityType =
  | "ASSESSMENT"
  | "CONCEPT"
  | "PRACTICE"
  | "PROJECT"
  | "RESOURCE"
  | "INTERVIEW_PREP";

export type LearningActivity = {
  type: LearningActivityType;
  title: string;
  /** Why this activity helps the target role. */
  rationale: string;
  /** How the student proves the skill afterwards. */
  completionCriteria: string;
  /** Curated resource link when one exists in the catalog; never invented. */
  resourceUrl?: string | null;
  resourceProvider?: string | null;
  resourceVerificationStatus?: string | null;
};

export type LearningPriority = {
  skillId: string;
  skillName: string;
  careerRoleId: string | null;
  careerRoleTitle: string | null;
  evidenceState: LearningEvidenceState;
  /** Only populated when the role requirement carries verified metadata. */
  requiredProficiency: string | null;
  priority: "HIGH" | "MEDIUM" | "LOW";
  /** Human-readable reason this skill is prioritized now. */
  reason: string;
  activities: LearningActivity[];
  /** Whether linked evidence is flagged stale and needs revalidation. */
  evidenceStale: boolean;
};

export type LearningPrioritySkillInput = {
  skillId: string;
  name: string;
  required: boolean;
  evidenceStatus: LearningEvidenceState;
  priority: string;
  requiredProficiency?: string | null;
  /** True only when the role requirement carries verified catalog metadata. */
  requirementVerified?: boolean;
};

const PRIORITY_RANK = { HIGH: 0, MEDIUM: 1, LOW: 2 } as const;

function activityFor(
  state: LearningEvidenceState,
  skillName: string,
  careerTitle: string | null,
): LearningActivity[] {
  const role = careerTitle ?? "your target role";
  if (state === "MISSING" || state === "DECLARED") {
    return [
      {
        type: "ASSESSMENT",
        title: `Assess your ${skillName} proficiency`,
        rationale: `No verified evidence exists for ${skillName}, which ${role} requires. Measuring it first avoids training against an assumed gap.`,
        completionCriteria: "Complete a skill assessment; the result becomes assessed evidence.",
      },
      {
        type: "CONCEPT",
        title: `Learn the fundamentals: ${skillName}`,
        rationale: `${skillName} is a listed requirement for ${role}. Core concepts come before practice.`,
        completionCriteria: `Finish the learning activity, then demonstrate ${skillName} in an assessment or project.`,
      },
    ];
  }
  if (state === "ASSESSED") {
    return [
      {
        type: "PROJECT",
        title: `Demonstrate ${skillName} in a portfolio project`,
        rationale: `Your assessment confirms ${skillName} proficiency, but no completed project demonstrates it. ${role} screens for applied evidence.`,
        completionCriteria: `Complete a project that uses ${skillName} and link the skill as demonstrated evidence.`,
      },
    ];
  }
  return [
    {
      type: "PRACTICE",
      title: `Strengthen ${skillName} with guided practice`,
      rationale: `${skillName} already has verified evidence for ${role}; practice maintains and deepens it.`,
      completionCriteria: "Complete practice activities; reassessment updates measured proficiency.",
    },
  ];
}

/**
 * Pure priority builder. `skills` are skill-gap rows; `staleSkillNames` are
 * lowercased skill names whose newest evidence is flagged stale.
 */
export function buildLearningPriorities(input: {
  skills: LearningPrioritySkillInput[];
  careerRoleId?: string | null;
  careerRoleTitle?: string | null;
  staleSkillNames?: Set<string>;
}): LearningPriority[] {
  const stale = input.staleSkillNames ?? new Set<string>();
  return input.skills
    .filter((skill) => skill.required)
    .map((skill) => {
      const evidenceState = skill.evidenceStatus;
      const needsAssessment = evidenceState === "MISSING" || evidenceState === "DECLARED";
      const priority: LearningPriority["priority"] = needsAssessment
        ? "HIGH"
        : evidenceState === "ASSESSED"
          ? "MEDIUM"
          : "LOW";
      const reason = needsAssessment
        ? `${skill.name} has no verified evidence for ${input.careerRoleTitle ?? "the target role"}.`
        : evidenceState === "ASSESSED"
          ? `${skill.name} is assessed but lacks demonstrated project evidence.`
          : `${skill.name} already has demonstrated evidence; maintain it.`;
      return {
        skillId: skill.skillId,
        skillName: skill.name,
        careerRoleId: input.careerRoleId ?? null,
        careerRoleTitle: input.careerRoleTitle ?? null,
        evidenceState,
        requiredProficiency: skill.requirementVerified ? skill.requiredProficiency ?? null : null,
        priority,
        reason,
        activities: activityFor(evidenceState, skill.name, input.careerRoleTitle ?? null),
        evidenceStale: stale.has(skill.name.toLowerCase()),
      } satisfies LearningPriority;
    })
    .sort(
      (a, b) =>
        PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
        || Number(b.evidenceStale) - Number(a.evidenceStale)
        || a.skillName.localeCompare(b.skillName),
    );
}
