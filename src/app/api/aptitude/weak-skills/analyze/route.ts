import { AssessmentStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { readBoundedJsonBody } from "@/lib/bounded-request-body";
import { aggregateCompletedSkillAttempts, getAttemptAnalysisAccess } from "@/lib/skill-performance-aggregation";
import { prisma } from "@/lib/prisma";
import { refreshSkillGapSnapshot } from "@/lib/skill-gap-service";

function getClassification(accuracy: number): string {
  if (accuracy >= 80) return "STRONG";
  if (accuracy >= 60) return "DEVELOPING";
  if (accuracy >= 40) return "WEAK";
  return "CRITICAL";
}

function getPriority(accuracy: number, careerRelevance: boolean): string {
  if (careerRelevance && accuracy < 60) return "CRITICAL";
  if (accuracy < 40) return "CRITICAL";
  if (accuracy < 60) return "HIGH";
  if (accuracy < 70) return "MEDIUM";
  if (accuracy < 80) return "LOW";
  return "NONE";
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = await readBoundedJsonBody(request, 16 * 1024);
    if (parsed.ok === false) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = (parsed.data && typeof parsed.data === "object" && !Array.isArray(parsed.data)
      ? parsed.data
      : {}) as { attemptId?: unknown };
    if (typeof body.attemptId !== "string" || !body.attemptId.trim()) {
      return NextResponse.json({ error: "attemptId is required" }, { status: 400 });
    }

    const attempt = await prisma.assessmentAttempt.findUnique({
      where: { id: body.attemptId },
      select: { id: true, studentProfileId: true, status: true },
    });
    const accessError = getAttemptAnalysisAccess(attempt, user.studentProfileId);
    if (accessError === "NOT_FOUND") return NextResponse.json({ error: "Assessment attempt not found" }, { status: 404 });
    if (accessError === "FORBIDDEN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (accessError === "INCOMPLETE") {
      return NextResponse.json({ error: "Assessment is not completed" }, { status: 400 });
    }

    const results = await prisma.$transaction(async (tx) => {
      // Serialize summary rebuilds for this student so concurrent retries cannot race.
      await tx.$queryRaw`SELECT "id" FROM "StudentProfile" WHERE "id" = ${user.studentProfileId} FOR UPDATE`;

      const [profile, attempts] = await Promise.all([
        tx.studentProfile.findUnique({
          where: { id: user.studentProfileId },
          select: { targetCareer: { select: { requiredSkills: true } } },
        }),
        tx.assessmentAttempt.findMany({
          where: { studentProfileId: user.studentProfileId, status: AssessmentStatus.COMPLETED },
          select: {
            id: true,
            completedAt: true,
            createdAt: true,
            assessment: {
              select: {
                questions: {
                  select: { questionId: true, question: { select: { skillId: true } } },
                },
              },
            },
            answers: {
              select: {
                questionId: true,
                isCorrect: true,
                question: { select: { skillId: true } },
              },
            },
          },
        }),
      ]);

      const summaries = aggregateCompletedSkillAttempts(attempts.map((completedAttempt) => ({
        id: completedAttempt.id,
        completedAt: completedAttempt.completedAt,
        createdAt: completedAttempt.createdAt,
        questions: completedAttempt.assessment.questions.map(({ questionId, question }) => ({
          id: questionId,
          skillId: question.skillId,
        })),
        answers: completedAttempt.answers.map((answer) => ({
          questionId: answer.questionId,
          skillId: answer.question.skillId,
          isCorrect: answer.isCorrect,
        })),
      })));

      const requiredSkillIds = new Set(profile?.targetCareer?.requiredSkills ?? []);
      const skillIdsWithEvidence = summaries.map(({ skillId }) => skillId);

      const existing = await tx.skillPerformance.findMany({
        where: { studentProfileId: user.studentProfileId },
        select: { skillId: true },
      });
      const staleSkillIds = existing
        .map(({ skillId }) => skillId)
        .filter((skillId) => !skillIdsWithEvidence.includes(skillId));
      if (staleSkillIds.length) {
        await tx.skillPerformance.deleteMany({
          where: { studentProfileId: user.studentProfileId, skillId: { in: staleSkillIds } },
        });
      }

      const rebuilt = [];
      for (const summary of summaries) {
        const classification = getClassification(summary.accuracy);
        const priority = getPriority(summary.accuracy, requiredSkillIds.has(summary.skillId));
        rebuilt.push(await tx.skillPerformance.upsert({
          where: {
            studentProfileId_skillId: {
              studentProfileId: user.studentProfileId,
              skillId: summary.skillId,
            },
          },
          update: {
            totalQuestions: summary.totalQuestions,
            attemptedQuestions: summary.attemptedQuestions,
            correctAnswers: summary.correctAnswers,
            incorrectAnswers: summary.incorrectAnswers,
            accuracy: summary.accuracy,
            classification,
            priority,
            assessmentCount: summary.assessmentCount,
            lastAssessedAt: summary.lastAssessedAt,
          },
          create: {
            studentProfileId: user.studentProfileId,
            skillId: summary.skillId,
            totalQuestions: summary.totalQuestions,
            attemptedQuestions: summary.attemptedQuestions,
            correctAnswers: summary.correctAnswers,
            incorrectAnswers: summary.incorrectAnswers,
            accuracy: summary.accuracy,
            classification,
            priority,
            assessmentCount: summary.assessmentCount,
            lastAssessedAt: summary.lastAssessedAt,
          },
        }));
      }
      return rebuilt;
    }, { timeout: 30000 });

    // Snapshot refresh runs outside the transaction — a missing optional KB
    // table must not abort the performance rebuild.
    try {
      await refreshSkillGapSnapshot(prisma, user.studentProfileId);
    } catch (snapshotError) {
      console.warn("Skill-gap snapshot refresh failed:", snapshotError);
    }

    return NextResponse.json({ success: true, results });
  } catch (error) {
    console.error("Error analyzing weak skills:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
