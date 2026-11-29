import { AssessmentStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { finalizeLockedAttempt, lockOwnedAttempt } from "@/lib/aptitude-assessments";
import { prisma } from "@/lib/prisma";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id: attemptId } = await context.params;
  const user = await getCurrentUser();
  if (!user?.studentProfileId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    const attempt = await prisma.$transaction(async (tx) => {
      const ownedAttempt = await lockOwnedAttempt(tx, attemptId, user.studentProfileId!);
      if (!ownedAttempt || ownedAttempt.status !== AssessmentStatus.IN_PROGRESS) return ownedAttempt;
      return finalizeLockedAttempt(tx, ownedAttempt, new Date());
    });

    if (!attempt) return NextResponse.json({ error: "Assessment attempt not found." }, { status: 404 });
    if (attempt.status === AssessmentStatus.IN_PROGRESS) {
      return NextResponse.json({ error: "Unable to finalize the assessment attempt." }, { status: 409 });
    }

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
    console.error("Error submitting assessment:", error);
    return NextResponse.json({ error: "Failed to submit assessment." }, { status: 500 });
  }
}
