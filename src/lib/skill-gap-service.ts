import "server-only";

import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { normalizeDeclaredSkillLevel } from "@/lib/profile-skills";
import { buildSkillGapAnalysis, type AssessedSkillEvidence, type DeclaredSkillEvidence, type DemonstratedSkillEvidence, type RoleSkillRequirement } from "@/lib/skill-gap-analysis";
import { buildLegacySkillGapRows, persistOnlyLatestSkillGapAnalysis, type SkillGapPersistenceStatus } from "@/lib/skill-gap-persistence";
import { isMissingSchemaError, warnLegacyFallback } from "@/lib/schema-compat";
import { canonicalizeSkillKey } from "@/lib/skill-normalization";

type DatabaseTransaction = Prisma.TransactionClient;

export type CurrentSkillGapAnalysis = {
  careerAnalysisId: string | null;
  careerRoleId: string | null;
  careerTitle: string | null;
  createdAt: Date | null;
  roleRequirementsAvailable: boolean;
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

export type SkillGapSnapshotPersistenceStatus = SkillGapPersistenceStatus;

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
  let roleRequirementsAvailable = false;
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
          roleRequirementsAvailable = true;
          return legacy
            ? ({ ...legacy, careerRole: { ...legacy.careerRole, roleSkills: [] } } as unknown as CareerAnalysisWithRequirements)
            : null;
        } catch (legacyError) {
          if (!isMissingSchemaError(legacyError)) throw legacyError;
          // A partially migrated database may have neither the new role-skill
          // table nor the old implicit mapping table. Preserve profile and
          // assessment evidence while loading the analysis title alone.
          warnLegacyFallback("skill-gap-service-minimal", legacyError);
          roleRequirementsAvailable = false;
          const minimal = await db.careerAnalysis.findFirst({ where, orderBy, include: minimalInclude });
          return minimal
            ? ({ ...minimal, careerRole: { ...minimal.careerRole, roleSkills: [], skillRelations: [] } } as unknown as CareerAnalysisWithRequirements)
            : null;
        }
      })
    : null;

  if (analysis && !roleRequirementsAvailable) {
    // The relation query succeeded when this is true. If both the current
    // and legacy mapping tables are absent, keep that distinct from a real
    // role with zero mappings.
    roleRequirementsAvailable = analysis.careerRole.skillRelations !== undefined;
  }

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
          requiredProficiency: null,
          mandatory: false,
          source: "LEGACY_ROLE_MAPPING_UNVERIFIED",
          verifiedAt: null,
        }))
    : [];

  const declaredSkills: DeclaredSkillEvidence[] = profile.studentSkills.map(({ skill, level }) => ({
    skillId: skill.id,
    name: skill.name,
    declaredLevel: normalizeDeclaredSkillLevel(level),
    profileDeclared: true,
  }));
  const assessedSkills: AssessedSkillEvidence[] = profile.skillPerformances.map(({ skill, accuracy, assessmentCount, lastAssessedAt }) => ({
    skillId: skill.id,
    name: skill.name,
    accuracy,
    assessmentCount,
    lastAssessedAt,
  }));
  const demonstratedSkills: DemonstratedSkillEvidence[] = [];
  const extraDeclared = new Map<string, { name: string; sources: Set<string> }>();
  const knownSkillIds = new Map<string, string>();
  for (const item of [...declaredSkills, ...assessedSkills, ...roleSkills]) knownSkillIds.set(canonicalizeSkillKey(item.name), item.skillId);
  const addNamedEvidence = (name: string, source: string, demonstrated: boolean, observedAt?: Date | null) => {
    const skillId = knownSkillIds.get(canonicalizeSkillKey(name));
    if (!skillId) return;
    if (demonstrated) demonstratedSkills.push({ skillId, name, source, observedAt: observedAt ?? null });
    else {
      const record = extraDeclared.get(skillId) ?? { name, sources: new Set<string>() };
      record.sources.add(source);
      extraDeclared.set(skillId, record);
    }
  };
  try {
    const evidenceProfile = await db.studentProfile.findUnique({
      where: { id: studentProfileId },
      select: {
        portfolioSkills: { select: { skill: { select: { name: true } } } },
        portfolioProjects: { where: { status: "COMPLETED" }, select: { skillsDemonstrated: true, technologies: true, completedAt: true, updatedAt: true } },
        githubConnection: { select: { isActive: true, syncStatus: true, skillEvidence: { select: { skillId: true, skill: { select: { name: true } }, lastAnalyzedAt: true } } } },
        linkedinProfile: { select: { lastSyncedAt: true, skills: { select: { skillId: true, skill: { select: { name: true } } } } } },
        professionalEvidence: { select: { skillId: true, skill: { select: { name: true } }, source: true, evidenceType: true, updatedAt: true } },
        resumes: { where: { status: "ANALYZED" }, orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true, analysis: { select: { matchedSkills: true, detectedSkills: true } } } },
      },
    });
    for (const project of evidenceProfile?.portfolioProjects ?? []) {
      for (const name of [...project.skillsDemonstrated, ...project.technologies]) addNamedEvidence(name, "COMPLETED_PORTFOLIO_PROJECT", true, project.completedAt ?? project.updatedAt);
    }
    for (const item of evidenceProfile?.portfolioSkills ?? []) addNamedEvidence(item.skill.name, "PORTFOLIO_SELECTED", false);
    const github = evidenceProfile?.githubConnection;
    if (github?.isActive && ["SYNCED", "PARTIAL"].includes(github.syncStatus)) {
      for (const item of github.skillEvidence) demonstratedSkills.push({ skillId: item.skillId, name: item.skill.name, source: "GITHUB_REPOSITORY", observedAt: item.lastAnalyzedAt });
    }
    for (const item of evidenceProfile?.professionalEvidence ?? []) {
      if (["PROJECT", "GITHUB", "APTITUDE", "INTERVIEW"].includes(item.source.toUpperCase()) && item.evidenceType.toUpperCase() !== "INFERRED") {
        demonstratedSkills.push({ skillId: item.skillId, name: item.skill.name, source: `${item.source}_${item.evidenceType}`, observedAt: item.updatedAt });
      } else if (["RESUME", "LINKEDIN"].includes(item.source.toUpperCase())) {
        addNamedEvidence(item.skill.name, item.source.toUpperCase(), false, item.updatedAt);
      }
    }
    const linkedin = evidenceProfile?.linkedinProfile;
    for (const item of linkedin?.skills ?? []) addNamedEvidence(item.skill.name, "LINKEDIN", false, linkedin?.lastSyncedAt);
    const resume = evidenceProfile?.resumes[0];
    for (const name of [...(resume?.analysis?.matchedSkills ?? []), ...(resume?.analysis?.detectedSkills ?? [])]) addNamedEvidence(name, "RESUME", false, resume?.createdAt);
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    warnLegacyFallback("skill-gap-evidence-sources", error);
  }
  for (const [skillId, item] of extraDeclared) {
    const existing = declaredSkills.find((skill) => skill.skillId === skillId);
    if (existing) existing.sources = [...new Set([...(existing.sources ?? []), ...item.sources])];
    else declaredSkills.push({ skillId, name: item.name, sources: [...item.sources], profileDeclared: false });
  }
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
    roleRequirementsAvailable,
    result: buildSkillGapAnalysis({ declaredSkills, assessedSkills, requirements: roleSkills, demonstratedSkills }),
    assessmentHistory,
  };
}

/** Persist the latest role's current requirements into the legacy current-state table. */
export async function refreshSkillGapSnapshot(
  db: typeof prisma,
  studentProfileId: string,
  careerAnalysisId?: string,
) {
  const result = await calculateCurrentSkillGaps(db, studentProfileId, careerAnalysisId);
  if (!result?.careerAnalysisId || !result.careerRoleId || !result.roleRequirementsAvailable) {
    return { analysis: result, persistenceStatus: "UNAVAILABLE" as const };
  }

  const persistenceStatus = await db.$transaction(
    async (tx) => persistOnlyLatestSkillGapAnalysis({
    requestedAnalysisId: result.careerAnalysisId!,
    withProfileLock: async (work) => {
      // Career-analysis creation updates this same profile row. The row lock
      // serializes both operations until this transaction commits.
      const owner = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "StudentProfile" WHERE "id" = ${studentProfileId} FOR UPDATE
      `;
      return owner.length ? work() : null;
    },
    getLatestAnalysisId: async () => {
      const latest = await tx.careerAnalysis.findFirst({
        where: { studentProfileId, careerRoleId: result.careerRoleId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true },
      });
      return latest?.id ?? null;
    },
    persist: async () => {
      const [schema] = await tx.$queryRaw<{ legacyUniqueIndex: boolean; hasCareerAnalysisId: boolean }[]>`
        SELECT
          EXISTS (
            SELECT 1
            FROM pg_index index_info
            JOIN pg_class table_info ON table_info.oid = index_info.indrelid
            JOIN pg_namespace schema_info ON schema_info.oid = table_info.relnamespace
            WHERE schema_info.nspname = 'public'
              AND table_info.relname = 'SkillGap'
              AND index_info.indisunique
              AND index_info.indpred IS NULL
              AND ARRAY(
                SELECT attribute.attname::text
                FROM unnest(index_info.indkey) WITH ORDINALITY AS index_key(attnum, ordinal)
                JOIN pg_attribute attribute
                  ON attribute.attrelid = table_info.oid AND attribute.attnum = index_key.attnum
                WHERE index_key.ordinal <= index_info.indnkeyatts
                ORDER BY index_key.ordinal
              ) = ARRAY['studentProfileId', 'careerRoleId', 'skillId']::text[]
          ) AS "legacyUniqueIndex",
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'SkillGap' AND column_name = 'careerAnalysisId'
          ) AS "hasCareerAnalysisId"
      `;

      for (const skill of buildLegacySkillGapRows(result.result.skills)) {
        if (schema.legacyUniqueIndex) {
          await tx.$executeRaw`
            INSERT INTO "SkillGap" (
              "id", "studentProfileId", "careerRoleId", "skillId",
              "currentLevel", "requiredLevel", "gapLevel", "priority", "updatedAt"
            ) VALUES (
              ${`skillgap-${randomUUID()}`}, ${studentProfileId}, ${result.careerRoleId}, ${skill.skillId},
              ${skill.currentLevel}, ${skill.requiredLevel}, ${skill.gapLevel}, ${skill.priority}, CURRENT_TIMESTAMP
            )
            ON CONFLICT ("studentProfileId", "careerRoleId", "skillId") DO UPDATE SET
              "currentLevel" = EXCLUDED."currentLevel",
              "requiredLevel" = EXCLUDED."requiredLevel",
              "gapLevel" = EXCLUDED."gapLevel",
              "priority" = EXCLUDED."priority",
              "updatedAt" = CURRENT_TIMESTAMP
          `;
          continue;
        }

        // Newer schemas replace the legacy unique index with per-analysis
        // uniqueness. Keep a current-state row with a NULL analysis link and
        // serialize it under the StudentProfile lock above.
        const updated = schema.hasCareerAnalysisId
          ? await tx.$executeRaw`
              UPDATE "SkillGap" SET
                "currentLevel" = ${skill.currentLevel}, "requiredLevel" = ${skill.requiredLevel},
                "gapLevel" = ${skill.gapLevel}, "priority" = ${skill.priority}, "updatedAt" = CURRENT_TIMESTAMP
              WHERE "studentProfileId" = ${studentProfileId} AND "careerRoleId" = ${result.careerRoleId}
                AND "skillId" = ${skill.skillId} AND "careerAnalysisId" IS NULL
            `
          : await tx.$executeRaw`
              UPDATE "SkillGap" SET
                "currentLevel" = ${skill.currentLevel}, "requiredLevel" = ${skill.requiredLevel},
                "gapLevel" = ${skill.gapLevel}, "priority" = ${skill.priority}, "updatedAt" = CURRENT_TIMESTAMP
              WHERE "studentProfileId" = ${studentProfileId} AND "careerRoleId" = ${result.careerRoleId}
                AND "skillId" = ${skill.skillId}
            `;
        if (updated > 0) continue;

        if (schema.hasCareerAnalysisId) {
          await tx.$executeRaw`
            INSERT INTO "SkillGap" (
              "id", "studentProfileId", "careerRoleId", "careerAnalysisId", "skillId",
              "currentLevel", "requiredLevel", "gapLevel", "priority", "updatedAt"
            ) VALUES (
              ${`skillgap-${randomUUID()}`}, ${studentProfileId}, ${result.careerRoleId}, NULL, ${skill.skillId},
              ${skill.currentLevel}, ${skill.requiredLevel}, ${skill.gapLevel}, ${skill.priority}, CURRENT_TIMESTAMP
            )
          `;
        } else {
          await tx.$executeRaw`
            INSERT INTO "SkillGap" (
              "id", "studentProfileId", "careerRoleId", "skillId",
              "currentLevel", "requiredLevel", "gapLevel", "priority", "updatedAt"
            ) VALUES (
              ${`skillgap-${randomUUID()}`}, ${studentProfileId}, ${result.careerRoleId}, ${skill.skillId},
              ${skill.currentLevel}, ${skill.requiredLevel}, ${skill.gapLevel}, ${skill.priority}, CURRENT_TIMESTAMP
            )
          `;
        }
      }
    },
    }),
    { timeout: 30000 },
  );

  return { analysis: result, persistenceStatus };
}

export async function getCurrentSkillGapAnalysis(studentProfileId: string) {
  // No transaction wrapper: the KB-schema fallback retries must run outside a
  // PostgreSQL transaction, where a failed statement would abort the whole tx.
  return calculateCurrentSkillGaps(prisma, studentProfileId);
}
