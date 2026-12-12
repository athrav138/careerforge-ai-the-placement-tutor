import "server-only";

import { prisma } from "@/lib/prisma";
import { getCurrentSkillGapAnalysis } from "@/lib/skill-gap-service";
import { getCareerRoleMatch } from "@/lib/career-role-recommendations";
import type { SkillGapAnalysis } from "@/lib/skill-gap-analysis";
import {
  buildLearningPriorities,
  type LearningEvidenceState,
  type LearningPriority,
} from "@/lib/adaptive-learning-core";

export {
  buildLearningPriorities,
  type LearningActivity,
  type LearningActivityType,
  type LearningEvidenceState,
  type LearningPriority,
  type LearningPrioritySkillInput,
} from "@/lib/adaptive-learning-core";

/**
 * Phase 21 — adaptive learning priorities.
 *
 * Loads the unified evidence model (skill-gap analysis + career-role match)
 * and produces explainable learning priorities. No scoring is duplicated:
 * evidence states come from the Phase 19/20 services unchanged.
 */

type SkillGapRowLike = {
  skillId: string;
  name: string;
  required: boolean;
  evidenceStatus: LearningEvidenceState;
  priority: string;
  requiredProficiency?: string | null;
  requirementVerifiedAt?: Date | string | null;
};

/** Load the adaptive plan for the student's current target role. */
export async function getAdaptiveLearningPlan(studentProfileId: string): Promise<{
  careerRoleId: string | null;
  careerRoleTitle: string | null;
  priorities: LearningPriority[];
  generatedAt: string;
} | null> {
  const profile = await prisma.studentProfile.findUnique({
    where: { id: studentProfileId },
    select: { targetCareerId: true, targetCareer: { select: { title: true } } },
  });
  if (!profile) return null;

  const [gapAnalysis, roleMatch] = await Promise.all([
    getCurrentSkillGapAnalysis(studentProfileId).catch(() => null),
    profile.targetCareerId
      ? getCareerRoleMatch(studentProfileId, profile.targetCareerId).catch(() => null)
      : Promise.resolve(null),
  ]);

  const analysis = gapAnalysis?.result as SkillGapAnalysis | undefined;
  const skills: SkillGapRowLike[] = (analysis?.skills ?? []).map((skill) => ({
    skillId: skill.skillId,
    name: skill.name,
    required: skill.required,
    evidenceStatus: skill.evidenceStatus,
    priority: skill.priority,
    requiredProficiency: skill.requiredProficiency ?? null,
    requirementVerifiedAt: skill.requirementVerifiedAt ?? null,
  }));

  const staleSkillNames = new Set<string>(
    (roleMatch?.evidenceSources ?? [])
      .filter((item) => item.stale)
      .map((item) => String(item.skill).toLowerCase()),
  );

  return {
    careerRoleId: profile.targetCareerId,
    careerRoleTitle: profile.targetCareer?.title ?? roleMatch?.role ?? null,
    priorities: buildLearningPriorities({
      skills,
      careerRoleId: profile.targetCareerId,
      careerRoleTitle: profile.targetCareer?.title ?? roleMatch?.role ?? null,
      staleSkillNames,
    }),
    generatedAt: new Date().toISOString(),
  };
}
