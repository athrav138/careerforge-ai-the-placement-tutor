import { randomUUID } from "node:crypto";
import { AssessmentStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { finalizeLockedAttempt, lockOwnedAttempt } from "@/lib/aptitude-assessments";
import { getSafeErrorDetails } from "@/lib/aptitude-submit-diagnostics";
import { prisma } from "@/lib/prisma";
import { drainRoadmapSync } from "@/lib/roadmap-sync";
import { enqueueRoadmapSyncEvent, roadmapSyncOutboxAvailable } from "@/lib/roadmap-outbox";
import { isMissingSchemaError } from "@/lib/schema-compat";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const requestId = randomUUID();
  let attemptId: string | undefined;
  let stage = "request_initialization";

  try {
    attemptId = (await context.params).id;
    stage = "authentication";
    const user = await getCurrentUser();
    if (!user?.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    stage = "transaction_begin";
    const outboxReady = await roadmapSyncOutboxAvailable();
    const attempt = await prisma.$transaction(async (tx) => {
      const ownedAttempt = await lockOwnedAttempt(
        tx,
        attemptId!,
        user.studentProfileId!,
        (nextStage) => { stage = nextStage; },
      );
      if (!ownedAttempt || ownedAttempt.status !== AssessmentStatus.IN_PROGRESS) {
        stage = "transaction_commit";
        return ownedAttempt;
      }
      const finalized = await finalizeLockedAttempt(tx, ownedAttempt, new Date(), (nextStage) => { stage = nextStage; });
      if (outboxReady && finalized) {
        try {
          await enqueueRoadmapSyncEvent(tx, {
            studentProfileId: user.studentProfileId!,
            eventType: "ASSESSMENT_SUBMITTED",
            sourceEventId: finalized.id,
          });
        } catch (enqueueError) {
          if (!isMissingSchemaError(enqueueError)) throw enqueueError;
        }
      }
      stage = "transaction_commit";
      return finalized;
    }, { maxWait: 10_000, timeout: 30_000 });

    stage = "result_validation";
    if (!attempt) return NextResponse.json({ error: "Assessment attempt not found." }, { status: 404 });
    if (attempt.status === AssessmentStatus.IN_PROGRESS) {
      return NextResponse.json({ error: "Unable to finalize the assessment attempt." }, { status: 409 });
    }

    // The assessment transaction has committed. The outbox event (when the
    // table exists) committed with it; drain is best-effort and must not
    // turn a saved result into a failed submission response.
    await drainRoadmapSync(user.studentProfileId, {
      outboxReady,
      event: "ASSESSMENT_SUBMITTED",
      eventId: attempt.id,
    });

    stage = "result_aggregation";
    const categoryPerformance: Record<string, { correct: number; total: number }> = {};
    const difficultyPerformance: Record<string, { correct: number; total: number }> = {};
    const answerMap = new Map(attempt.answers.map((answer) => [answer.questionId, answer]));

    for (const { question } of attempt.assessment.questions) {
      const answer = answerMap.get(question.id);
      const category = categoryPerformance[question.category] ??= { correct: 0, total: 0 };
      const difficulty = difficultyPerformance[question.difficulty] ??= { correct: 0, total: 0 };
      category.total += 1;
      difficulty.total += 1;
      if (answer?.isCorrect) {
        category.correct += 1;
        difficulty.correct += 1;
      }
    }

    const categories = Object.entries(categoryPerformance).map(([category, score]) => ({ category, ...score, percentage: Math.round((score.correct / score.total) * 100) }));
    const difficulties = Object.entries(difficultyPerformance).map(([difficulty, score]) => ({ difficulty, ...score, percentage: Math.round((score.correct / score.total) * 100) }));

    stage = "response_serialization";
    return NextResponse.json({
      success: true,
      result: {
        attemptId: attempt.id,
        score: attempt.score,
        percentage: attempt.percentage,
        totalQuestions: attempt.assessment.totalQuestions,
        correctAnswers: attempt.correctAnswers,
        incorrectAnswers: attempt.incorrectAnswers,
        unanswered: attempt.unanswered,
        categoryPerformance: categories,
        difficultyPerformance: difficulties,
        completedAt: attempt.completedAt,
        status: attempt.status,
      },
    });
  } catch (error) {
    console.error(JSON.stringify({
      event: "aptitude_assessment_submit_failed",
      requestId,
      attemptId: attemptId ?? null,
      stage,
      ...getSafeErrorDetails(error, stage),
    }));
    return NextResponse.json(
      { error: "Failed to submit assessment.", requestId },
      { status: 500, headers: { "x-request-id": requestId } },
    );
  }
}
