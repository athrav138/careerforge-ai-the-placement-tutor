import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getCurrentUser } from "@/lib/auth-server";
import { readBoundedJsonBody } from "@/lib/bounded-request-body";
import { prisma } from "@/lib/prisma";
import { refreshSkillGapSnapshot } from "@/lib/skill-gap-service";
import { isMissingSchemaError, warnLegacyFallback } from "@/lib/schema-compat";
import { getCareerStudentEvidence } from "@/lib/career-role-recommendations";
import { Prisma } from "@prisma/client";
import { CAREER_SCORING_CONFIG, rankCareerRoles } from "@/lib/career-role-matching";
import { drainRoadmapSync } from "@/lib/roadmap-sync";
import { enqueueRoadmapSyncEvent, roadmapSyncOutboxAvailable } from "@/lib/roadmap-outbox";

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
    const parsed = await readBoundedJsonBody(request, 16 * 1024);
    if (parsed.ok === false) {
      return NextResponse.json(
        { error: parsed.error, code: "INVALID_CAREER", requestId },
        { status: parsed.status },
      );
    }
    const body = parsed.data;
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
    const studentEvidence = await getCareerStudentEvidence(profile.id);
    const recommendation = rankCareerRoles([{
      id: career.id,
      title: career.title,
      requiredSkills: requiredSkills.map(({ name }) => name),
      skillRequirements: roleSkillRequirements.map((item) => ({
        name: item.skill.name,
        importance: item.importance,
        requiredProficiency: item.requiredProficiency,
        requiredScore: item.requiredScore,
        verified: item.verifiedAt != null,
      })),
    }], studentEvidence ?? { declaredSkills: [], assessedSkills: [], portfolioSkills: [], resumeSkills: [], evidence: [] }, { limit: 1 })[0] ?? null;
    const matchedSkills = recommendation?.supportedSkills ?? [];
    const missingSkills = recommendation?.missingSkills ?? requiredSkills.map(({ name }) => name);
    const declaredSkillCoverage = requiredSkills.length ? Math.round((requiredSkills.filter((skill) => declaredSkillIds.has(skill.id)).length / requiredSkills.length) * 100) : 0;
    const matchPercentage = recommendation?.evidenceMatchScore ?? declaredSkillCoverage;
    const recommendations = recommendation?.nextActions.map(({ action }) => action) ?? ["Add skills, projects, or assessment results to your profile to establish a career match."];

    stage = "analysis-persistence";
    const outboxReady = await roadmapSyncOutboxAvailable();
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
          evidenceMatchScore: recommendation?.evidenceMatchScore ?? null,
          evidenceCoverage: recommendation?.evidenceCoverage ?? null,
          declaredSkillCoverage,
          scoringVersion: recommendation ? CAREER_SCORING_CONFIG.scoringVersion : null,
          evidenceSnapshot: recommendation ? {
            scoringVersion: CAREER_SCORING_CONFIG.scoringVersion,
            evidenceMatchScore: recommendation.evidenceMatchScore,
            evidenceCoverage: recommendation.evidenceCoverage,
            substantiatedCoverage: recommendation.substantiatedCoverage,
            assessedCoverage: recommendation.assessedCoverage,
            demonstratedCoverage: recommendation.demonstratedCoverage,
            declaredCoverage: recommendation.declaredCoverage,
            supportedSkills: recommendation.supportedSkills,
            assessedSkills: recommendation.assessedSkills,
            demonstratedSkills: recommendation.demonstratedSkills,
            declaredUnverifiedSkills: recommendation.declaredUnverifiedSkills,
            inferredSkills: recommendation.inferredSkills,
            unknownSkills: recommendation.unknownSkills,
            evidenceSources: recommendation.evidenceSources,
            nextActions: recommendation.nextActions,
            explanation: recommendation.explanation,
          } satisfies Prisma.InputJsonValue : Prisma.JsonNull,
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
      if (outboxReady) {
        try {
          await enqueueRoadmapSyncEvent(tx, {
            studentProfileId: profile.id,
            eventType: "CAREER_ANALYSIS_UPDATED",
            sourceEventId: createdAnalysis.id,
          });
        } catch (enqueueError) {
          if (!isMissingSchemaError(enqueueError)) throw enqueueError;
        }
      }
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

    await drainRoadmapSync(profile.id, {
      outboxReady,
      event: "CAREER_ANALYSIS_UPDATED",
      eventId: analysis.id,
    });

    return NextResponse.json({
      analysis: {
        scoreMethod: "EVIDENCE_AWARE",
        id: analysis.id,
        career: analysis.careerRole.title,
        domain: career.domain,
        description: career.description,
        matchPercentage: recommendation?.evidenceMatchScore ?? null,
        declaredSkillCoverage,
        matchedSkills: analysis.matchedSkills,
        missingSkills: analysis.missingSkills,
        declaredUnassessedSkills: recommendation?.declaredUnverifiedSkills ?? [],
        verifiedSkills: recommendation?.assessedSkills ?? [],
        demonstratedSkills: recommendation?.demonstratedSkills ?? [],
        evidenceMatchScore: recommendation?.evidenceMatchScore ?? null,
        evidenceCoverage: recommendation?.evidenceCoverage ?? 0,
        substantiatedCoverage: recommendation?.substantiatedCoverage ?? null,
        assessedCoverage: recommendation?.assessedCoverage ?? null,
        demonstratedCoverage: recommendation?.demonstratedCoverage ?? null,
        declaredCoverage: recommendation?.declaredCoverage ?? null,
        evidenceSources: recommendation?.evidenceSources ?? [],
        inferredSkills: recommendation?.inferredSkills ?? [],
        unknownSkills: recommendation?.unknownSkills ?? requiredSkills.map(({ name }) => name),
        skillRequirements: requiredSkills.map((skill) => {
          const metadata = roleSkillRequirements.find((item) => item.skill.id === skill.id);
          const verified = Boolean(metadata?.verifiedAt && (metadata.requiredProficiency || metadata.requiredScore != null));
          return {
            skillId: skill.id,
            name: skill.name,
            status: recommendation?.assessedSkills.includes(skill.name)
              ? "ASSESSED"
              : recommendation?.demonstratedSkills.includes(skill.name)
                ? "DEMONSTRATED"
                : recommendation?.declaredUnverifiedSkills.includes(skill.name)
                  ? "DECLARED_UNVERIFIED"
                  : "NO_EVIDENCE",
            requiredProficiency: verified ? metadata?.requiredProficiency ?? null : null,
            requiredScore: verified ? metadata?.requiredScore ?? null : null,
            requirementVerified: verified,
          };
        }),
        recommendations: analysis.recommendations,
        scoreExplanation: recommendation?.explanation ?? "No profile evidence covers this role's listed skills, so a match score is unavailable. Skills without evidence are unknown, not proof of inability.",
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
