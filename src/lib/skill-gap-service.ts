import "server-only";

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { buildSkillGapAnalysis, type AssessedSkillEvidence, type DeclaredSkillEvidence, type RoleSkillRequirement } from "@/lib/skill-gap-analysis";
import { isMissingSchemaError, warnLegacyFallback } from "@/lib/schema-compat";

type DatabaseTransaction = Prisma.TransactionClient;

export type CurrentSkillGapAnalysis = {
  careerAnalysisId: string | null;
  careerRoleId: string | null;
  careerTitle: string | null;
  createdAt: Date | null;
  result: ReturnType<typeof buildSkillGapAnalysis>;
  assessmentHistory: {
    attemptId: string;
    skillId: string;
    skillName: string;
    assessedAt: Date;
    attemptedQuestions: number;
    correctAnswers: number;
    accuracy: number;
  }[];
};

/** Load one student's declared, assessed, and current-role requirement evidence. */
export async function calculateCurrentSkillGaps(
  db: DatabaseTransaction,
  studentProfileId: string,
  careerAnalysisId?: string,
): Promise<CurrentSkillGapAnalysis | null> {
  const [profile, attempts] = await Promise.all([db.studentProfile.findUnique({
    where: { id: studentProfileId },
    select: {
      targetCareerId: true,
      targetCareer: { select: { id: true, title: true } },
      studentSkills: { select: { level: true, skill: { select: { id: true, name: true } } } },
      skillPerformances: {
        select: {
          accuracy: true,
          assessmentCount: true,
          lastAssessedAt: true,
          skill: { select: { id: true, name: true } },
        },
      },
    },
  }), db.assessmentAttempt.findMany({
    where: { studentProfileId, status: "COMPLETED" },
    orderBy: [{ completedAt: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      completedAt: true,
      createdAt: true,
      answers: {
        select: {
          isCorrect: true,
          question: { select: { skillId: true, skill: { select: { name: true } } } },
        },
      },
    },
  })]);
  if (!profile) return null;

  // RoleSkill is a KB-migration relation — on databases where it does not
  // exist yet, retry with the legacy skillRelations mapping only. The
  // analysis builder already treats empty roleSkills as unverified legacy
  // requirements, so behaviour degrades gracefully.
  const analysisInclude = {
    careerRole: {
      include: {
        roleSkills: { include: { skill: { select: { id: true, name: true } } }, orderBy: { skill: { name: "asc" as const } } },
        skillRelations: { select: { id: true, name: true }, orderBy: { name: "asc" as const } },
      },
    },
  };
  const legacyInclude = {
    careerRole: {
      include: {
        skillRelations: { select: { id: true, name: true }, orderBy: { name: "asc" as const } },
      },
    },
  };
  const minimalInclude = {
    careerRole: { select: { title: true } },
  };
  type CareerAnalysisWithRequirements = Prisma.CareerAnalysisGetPayload<{ include: typeof analysisInclude }>;
  let analysis: CareerAnalysisWithRequirements | null = profile.targetCareerId
    ? await db.careerAnalysis.findFirst({
        where: {
          studentProfileId,
          careerRoleId: profile.targetCareerId,
          ...(careerAnalysisId ? { id: careerAnalysisId } : {}),
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: analysisInclude,
      }).catch(async (error) => {
        if (!isMissingSchemaError(error)) throw error;
        warnLegacyFallback("skill-gap-service", error);
        const where = {
          studentProfileId,
          careerRoleId: profile.targetCareerId!,
          ...(careerAnalysisId ? { id: careerAnalysisId } : {}),
        };
        const orderBy = [{ createdAt: "desc" as const }, { id: "desc" as const }];
        try {
          const legacy = await db.careerAnalysis.findFirst({ where, orderBy, include: legacyInclude });
          return legacy
            ? ({ ...legacy, careerRole: { ...legacy.careerRole, roleSkills: [] } } as unknown as CareerAnalysisWithRequirements)
            : null;
        } catch (legacyError) {
          if (!isMissingSchemaError(legacyError)) throw legacyError;
          // A partially migrated database may have neither the new role-skill
          // table nor the old implicit mapping table. Preserve profile and
          // assessment evidence while loading the analysis title alone.
          warnLegacyFallback("skill-gap-service-minimal", legacyError);
          const minimal = await db.careerAnalysis.findFirst({ where, orderBy, include: minimalInclude });
          return minimal
            ? ({ ...minimal, careerRole: { ...minimal.careerRole, roleSkills: [], skillRelations: [] } } as unknown as CareerAnalysisWithRequirements)
            : null;
        }
      })
    : null;

  if (careerAnalysisId && !analysis) return null;
  const roleSkills: RoleSkillRequirement[] = analysis
    ? analysis.careerRole.roleSkills.length
      ? analysis.careerRole.roleSkills.map(({ skill, importance, requiredProficiency, requiredScore, mandatory, source, verifiedAt }) => ({
          skillId: skill.id,
          name: skill.name,
          importance,
          requiredProficiency,
          requiredScore,
          mandatory,
          source,
          verifiedAt,
        }))
      : analysis.careerRole.skillRelations.map((skill) => ({
          skillId: skill.id,
          name: skill.name,
          importance: "IMPORTANT",
          requiredProficiency: "BASIC",
          mandatory: false,
          source: "LEGACY_ROLE_MAPPING_UNVERIFIED",
          verifiedAt: null,
        }))
    : [];

  const declaredSkills: DeclaredSkillEvidence[] = profile.studentSkills.map(({ skill, level }) => ({
    skillId: skill.id,
    name: skill.name,
    declaredLevel: level,
  }));
  const assessedSkills: AssessedSkillEvidence[] = profile.skillPerformances.map(({ skill, accuracy, assessmentCount, lastAssessedAt }) => ({
    skillId: skill.id,
    name: skill.name,
    accuracy,
    assessmentCount,
    lastAssessedAt,
  }));
  const assessmentHistory = attempts.flatMap((attempt) => {
    const bySkill = new Map<string, { name: string; attempted: number; correct: number }>();
    for (const answer of attempt.answers) {
      const skillId = answer.question.skillId;
      if (!skillId) continue;
      const current = bySkill.get(skillId) ?? {
        name: answer.question.skill?.name ?? "Unknown skill",
        attempted: 0,
        correct: 0,
      };
      current.attempted += 1;
      if (answer.isCorrect) current.correct += 1;
      bySkill.set(skillId, current);
    }
    const assessedAt = attempt.completedAt ?? attempt.createdAt;
    return [...bySkill].map(([skillId, values]) => ({
      attemptId: attempt.id,
      skillId,
      skillName: values.name,
      assessedAt,
      attemptedQuestions: values.attempted,
      correctAnswers: values.correct,
      accuracy: values.attempted ? (values.correct / values.attempted) * 100 : 0,
    }));
  }).sort((a, b) => b.assessedAt.getTime() - a.assessedAt.getTime());

  return {
    careerAnalysisId: analysis?.id ?? null,
    careerRoleId: analysis?.careerRoleId ?? profile.targetCareerId,
    careerTitle: analysis?.careerRole.title ?? profile.targetCareer?.title ?? null,
    createdAt: analysis?.createdAt ?? null,
    result: buildSkillGapAnalysis({ declaredSkills, assessedSkills, requirements: roleSkills }),
    assessmentHistory,
  };
}

/** Persist the current requirement results against one analysis snapshot. */
export async function refreshSkillGapSnapshot(
  tx: DatabaseTransaction,
  studentProfileId: string,
  careerAnalysisId?: string,
) {
  const result = await calculateCurrentSkillGaps(tx, studentProfileId, careerAnalysisId);
  if (!result?.careerAnalysisId || !result.careerRoleId) return result;

  for (const skill of result.result.skills.filter((item) => item.required)) {
    await tx.skillGap.upsert({
      where: { careerAnalysisId_skillId: { careerAnalysisId: result.careerAnalysisId, skillId: skill.skillId } },
      update: {
        currentLevel: skill.proficiency ?? "UNASSESSED",
        requiredLevel: skill.requiredProficiency ?? "UNKNOWN",
        gapLevel: skill.severity,
        priority: skill.priority,
        currentScore: skill.measuredScore,
        requiredScore: skill.requiredScore,
        gapPoints: skill.gapPoints,
      },
      create: {
        studentProfileId,
        careerRoleId: result.careerRoleId,
        careerAnalysisId: result.careerAnalysisId,
        skillId: skill.skillId,
        currentLevel: skill.proficiency ?? "UNASSESSED",
        requiredLevel: skill.requiredProficiency ?? "UNKNOWN",
        gapLevel: skill.severity,
        priority: skill.priority,
        currentScore: skill.measuredScore,
        requiredScore: skill.requiredScore,
        gapPoints: skill.gapPoints,
      },
    });
  }
  return result;
}

export async function getCurrentSkillGapAnalysis(studentProfileId: string) {
  // No transaction wrapper: the KB-schema fallback retries must run outside a
  // PostgreSQL transaction, where a failed statement would abort the whole tx.
  return calculateCurrentSkillGaps(prisma, studentProfileId);
}
