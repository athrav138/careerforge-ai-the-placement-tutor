import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { refreshSkillGapSnapshot } from "@/lib/skill-gap-service";
import { isMissingSchemaError, warnLegacyFallback } from "@/lib/schema-compat";

type FailureCode =
  | "UNAUTHENTICATED"
  | "INVALID_CAREER"
  | "CAREER_NOT_FOUND"
  | "PROFILE_NOT_FOUND"
  | "ROLE_SKILLS_UNAVAILABLE"
  | "PROFILE_SKILLS_UNAVAILABLE"
  | "DATABASE_SCHEMA_INCOMPATIBLE"
  | "PERSISTENCE_FAILED"
  | "ANALYSIS_FAILED";

function failure(code: FailureCode, requestId: string) {
  const details: Record<FailureCode, { status: number; message: string }> = {
    UNAUTHENTICATED: { status: 401, message: "Sign in to analyze a career." },
    INVALID_CAREER: { status: 400, message: "Select a valid career role." },
    CAREER_NOT_FOUND: { status: 404, message: "That career role is no longer available. Refresh the role list and try again." },
    PROFILE_NOT_FOUND: { status: 400, message: "Complete your profile before analyzing a career." },
    ROLE_SKILLS_UNAVAILABLE: { status: 503, message: "This role's skill requirements are unavailable right now. Try again later." },
    PROFILE_SKILLS_UNAVAILABLE: { status: 503, message: "Your saved skills could not be loaded. Please retry." },
    DATABASE_SCHEMA_INCOMPATIBLE: { status: 503, message: "Career analysis is temporarily unavailable because the database schema does not support this operation." },
    PERSISTENCE_FAILED: { status: 500, message: "The analysis could not be saved. Please retry." },
    ANALYSIS_FAILED: { status: 500, message: "Career analysis could not be completed. Please retry." },
  };
  return NextResponse.json({ error: details[code].message, code, requestId }, { status: details[code].status });
}

function safePrismaCode(error: unknown) {
  if (!error || typeof error !== "object") return "unknown";
  const value = error as { code?: unknown; meta?: { code?: unknown; driverAdapterError?: { cause?: { originalCode?: unknown } } } };
  const code = value.code ?? value.meta?.code ?? value.meta?.driverAdapterError?.cause?.originalCode;
  return typeof code === "string" && /^[A-Z0-9]{4,8}$/.test(code) ? code : "unknown";
}

export async function POST(request: Request) {
  const requestId = randomUUID();
  let stage = "authentication";
  try {
    const user = await getCurrentUser();
    if (!user) return failure("UNAUTHENTICATED", requestId);

    stage = "request-validation";
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return failure("INVALID_CAREER", requestId);
    }
    const careerRoleId = body && typeof body === "object" && "careerRoleId" in body
      ? (body as { careerRoleId?: unknown }).careerRoleId
      : null;
    if (typeof careerRoleId !== "string" || !careerRoleId.trim() || careerRoleId.length > 128) {
      return failure("INVALID_CAREER", requestId);
    }

    stage = "profile-load";
    const profile = await prisma.studentProfile.findUnique({
      where: { userId: user.id },
      select: {
        id: true,
        studentSkills: { select: { skill: { select: { id: true, name: true } } } },
      },
    });
    if (!profile) return failure("PROFILE_NOT_FOUND", requestId);

    stage = "role-load";
    // RoleSkill is a KB-migration relation — fall back to legacy
    // skillRelations on databases where the migration is not applied.
    let career;
    try {
      career = await prisma.careerRole.findUnique({
        where: { id: careerRoleId.trim() },
        select: {
          id: true,
          title: true,
          domain: true,
          description: true,
          roleSkills: {
            select: {
              importance: true,
              requiredProficiency: true,
              requiredScore: true,
              mandatory: true,
              verifiedAt: true,
              skill: { select: { id: true, name: true } },
            },
            orderBy: { skill: { name: "asc" } },
          },
          skillRelations: { select: { id: true, name: true }, orderBy: { name: "asc" } },
        },
      });
    } catch (error) {
      if (!isMissingSchemaError(error)) throw error;
      warnLegacyFallback("api/career/analyze", error);
      career = await prisma.careerRole.findUnique({
        where: { id: careerRoleId.trim() },
        select: {
          id: true,
          title: true,
          domain: true,
          description: true,
          skillRelations: { select: { id: true, name: true }, orderBy: { name: "asc" } },
        },
      });
      if (career) (career as { roleSkills?: { skill: { name: string } }[] }).roleSkills = [];
    }
    if (!career) return failure("CAREER_NOT_FOUND", requestId);

    const studentSkills = new Map(profile.studentSkills.map(({ skill }) => [skill.id, skill.name]));
    const roleSkillRequirements =
      (career as { roleSkills?: { importance: string; requiredProficiency: string; requiredScore: number | null; mandatory: boolean; verifiedAt: Date | null; skill: { id: string; name: string } }[] }).roleSkills ?? [];
    const requiredSkills = roleSkillRequirements.length
      ? roleSkillRequirements.map(({ skill }) => skill)
      : career.skillRelations.map((skill) => ({ id: skill.id, name: skill.name }));
    if (requiredSkills.length === 0) return failure("ROLE_SKILLS_UNAVAILABLE", requestId);
    const requirementLevelsVerified = roleSkillRequirements.length > 0
      && roleSkillRequirements.every((item) => item.verifiedAt != null && (item.requiredProficiency || item.requiredScore != null));
    const declaredSkillIds = new Set(studentSkills.keys());
    const matchedSkills = requiredSkills.filter((skill) => declaredSkillIds.has(skill.id)).map(({ name }) => name);
    const missingSkills = requiredSkills.filter((skill) => !declaredSkillIds.has(skill.id)).map(({ name }) => name);
    // This route does not load assessment evidence, so every profile overlap
    // remains a declaration and none is labelled verified here.
    const unassessedSkills = matchedSkills;
    const matchPercentage = requiredSkills.length ? Math.round((matchedSkills.length / requiredSkills.length) * 100) : 0;
    const recommendations = [
      ...unassessedSkills.map((skill) => `Assess your declared ${skill} skill`),
      ...missingSkills.map((skill) => `Build experience with ${skill}`),
    ];

    stage = "analysis-persistence";
    const analysis = await prisma.$transaction(async (tx) => {
      await tx.studentProfile.update({
        where: { id: profile.id },
        data: { targetCareerId: career.id, targetDomain: career.title },
        // The production StudentProfile table predates several optional
        // preference fields in Prisma's schema. Restrict the returned columns
        // so Prisma does not select those absent fields after the UPDATE.
        select: { id: true },
      });
      const createdAnalysis = await tx.careerAnalysis.create({
        data: {
          studentProfileId: profile.id,
          careerRoleId: career.id,
          matchPercentage,
          matchedSkills,
          missingSkills,
          recommendations,
        },
        select: {
          id: true,
          careerRole: { select: { title: true } },
          matchPercentage: true,
          matchedSkills: true,
          missingSkills: true,
          recommendations: true,
          createdAt: true,
        },
      });
      return createdAnalysis;
    }, { timeout: 30000 });

    // Keep the snapshot refresh outside the career-analysis transaction. A
    // missing optional KB table can abort its PostgreSQL transaction even if
    // the query error is caught, rolling back the saved career analysis.
    let skillGapRefreshAvailable = false;
    let skillGapPersistenceStatus: "PERSISTED" | "STALE_ANALYSIS" | "SCHEMA_UNAVAILABLE" | "PERSISTENCE_FAILED" = "PERSISTED";
    try {
      const snapshot = await refreshSkillGapSnapshot(prisma, profile.id, analysis.id);
      skillGapRefreshAvailable = Boolean(snapshot.analysis?.careerAnalysisId);
      if (snapshot.persistenceStatus === "STALE_ANALYSIS") skillGapPersistenceStatus = "STALE_ANALYSIS";
      else if (snapshot.persistenceStatus === "UNAVAILABLE") skillGapPersistenceStatus = "SCHEMA_UNAVAILABLE";
    } catch (snapshotError) {
      skillGapPersistenceStatus = isMissingSchemaError(snapshotError) ? "SCHEMA_UNAVAILABLE" : "PERSISTENCE_FAILED";
      console.warn(JSON.stringify({
        event: "career_skill_gap_snapshot_failed",
        requestId,
        code: skillGapPersistenceStatus,
        prismaCode: safePrismaCode(snapshotError),
      }));
      // The legacy current-state table is supported when role requirements
      // are available; keep the saved career analysis usable if persistence fails.
    }

    return NextResponse.json({
      analysis: {
        id: analysis.id,
        career: analysis.careerRole.title,
        domain: career.domain,
        description: career.description,
        matchPercentage: analysis.matchPercentage,
        matchedSkills: analysis.matchedSkills,
        missingSkills: analysis.missingSkills,
        declaredUnassessedSkills: unassessedSkills,
        verifiedSkills: [],
        skillRequirements: requiredSkills.map((skill) => {
          const metadata = roleSkillRequirements.find((item) => item.skill.id === skill.id);
          const verified = Boolean(metadata?.verifiedAt && (metadata.requiredProficiency || metadata.requiredScore != null));
          return {
            skillId: skill.id,
            name: skill.name,
            status: matchedSkills.includes(skill.name) ? "DECLARED_UNASSESSED" : "MISSING",
            requiredProficiency: verified ? metadata?.requiredProficiency ?? null : null,
            requiredScore: verified ? metadata?.requiredScore ?? null : null,
            requirementVerified: verified,
          };
        }),
        recommendations: analysis.recommendations,
        scoreExplanation: `${matchedSkills.length} of ${requiredSkills.length} listed role skills are declared in your profile (${matchPercentage}%). Declarations are not counted as verified proficiency.`,
        requirementLevelsVerified,
        skillGapRefreshAvailable,
        skillGapPersistenceStatus,
        createdAt: analysis.createdAt,
      },
    });
  } catch (error) {
    const code = isMissingSchemaError(error)
      ? "DATABASE_SCHEMA_INCOMPATIBLE"
      : stage === "role-load"
        ? "ROLE_SKILLS_UNAVAILABLE"
        : stage === "profile-load"
          ? "PROFILE_SKILLS_UNAVAILABLE"
          : stage === "analysis-persistence"
            ? "PERSISTENCE_FAILED"
            : "ANALYSIS_FAILED";
    console.error(JSON.stringify({
      event: "career_analysis_failed",
      requestId,
      stage,
      code,
      prismaCode: safePrismaCode(error),
    }));
    return failure(code, requestId);
  }
}
