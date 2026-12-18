import { AssessmentStatus } from "@prisma/client";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { readBoundedJsonBody } from "@/lib/bounded-request-body";
import { lockOwnedAttempt } from "@/lib/aptitude-assessments";
import { prisma } from "@/lib/prisma";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id: attemptId } = await context.params;
    const user = await getCurrentUser();
    if (!user?.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const parsed = await readBoundedJsonBody(request, 16 * 1024);
    if (parsed.ok === false) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data && typeof parsed.data === "object" && !Array.isArray(parsed.data)
      ? (parsed.data as Record<string, unknown>)
      : null;
    const questionId = typeof body?.questionId === "string" ? body.questionId : "";
    const selectedAnswer = typeof body?.selectedAnswer === "string" ? body.selectedAnswer : "";
    if (!questionId || !selectedAnswer) {
      return NextResponse.json({ error: "Question ID and selected answer are required." }, { status: 400 });
    }
    if (!["A", "B", "C", "D"].includes(selectedAnswer)) {
      return NextResponse.json({ error: "Invalid answer. Must be A, B, C, or D." }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const attempt = await lockOwnedAttempt(tx, attemptId, user.studentProfileId!);
      if (!attempt) return { error: "not-found" as const };
      if (attempt.status !== AssessmentStatus.IN_PROGRESS) return { error: "not-in-progress" as const };
      const belongsToAssessment = attempt.assessment.questions.some(({ question }) => question.id === questionId);
      if (!belongsToAssessment) return { error: "question-not-found" as const };

      const answer = await tx.assessmentAnswer.upsert({
        where: { attemptId_questionId: { attemptId, questionId } },
        create: { attemptId, questionId, selectedAnswer, isCorrect: false },
        update: { selectedAnswer, isCorrect: false, answeredAt: new Date() },
      });
      return { answer };
    });

    if ("error" in result) {
      if (result.error === "not-found") return NextResponse.json({ error: "Assessment attempt not found." }, { status: 404 });
      if (result.error === "question-not-found") return NextResponse.json({ error: "Question not found in this assessment." }, { status: 404 });
      return NextResponse.json({ error: "Assessment is not in progress." }, { status: 400 });
    }

    return NextResponse.json({ success: true, answer: { questionId, selectedAnswer: result.answer.selectedAnswer } });
  } catch (error) {
    console.error("Error submitting answer:", error);
    return NextResponse.json({ error: "Failed to submit answer." }, { status: 500 });
  }
}
