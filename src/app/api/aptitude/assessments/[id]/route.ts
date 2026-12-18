import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const params = await context.params;
    const user = await getCurrentUser();
    if (!user || !user.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const attemptId = params.id;

    // Get the attempt with ownership verification
    const attempt = await prisma.assessmentAttempt.findUnique({
      where: { id: attemptId },
      include: {
        assessment: {
          include: {
            questions: {
              include: {
                question: {
                  select: {
                    id: true,
                    question: true,
                    category: true,
                    difficulty: true,
                    optionA: true,
                    optionB: true,
                    optionC: true,
                    optionD: true,
                    skill: {
                      select: {
                        name: true,
                      },
                    },
                  },
                },
              },
              orderBy: {
                position: 'asc',
              },
            },
          },
        },
        answers: {
          include: {
            question: {
              select: {
                id: true,
              },
            },
          },
        },
      },
    });

    if (!attempt) {
      return NextResponse.json({ error: "Assessment attempt not found." }, { status: 404 });
    }

    // Verify ownership
    if (attempt.studentProfileId !== user.studentProfileId) {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }

    // Check if attempt is already completed
    if (attempt.status === 'COMPLETED') {
      return NextResponse.json({ 
        error: "Assessment already completed.",
        redirect: `/dashboard/aptitude/results/${attemptId}`
      }, { status: 400 });
    }

    // Calculate remaining time
    const startedAt = new Date(attempt.startedAt);
    const durationMs = attempt.assessment.durationMinutes * 60 * 1000;
    const elapsedMs = Date.now() - startedAt.getTime();
    const remainingMs = Math.max(0, durationMs - elapsedMs);
    const remainingSeconds = Math.floor(remainingMs / 1000);

    // Check if time has expired
    if (remainingSeconds <= 0) {
      // Finalization is handled by the explicit POST submit endpoint.
      return NextResponse.json({ 
        error: "Assessment time expired.",
        redirect: `/dashboard/aptitude/results/${attemptId}`
      }, { status: 400 });
    }

    // Create a map of answers by questionId
    const answerMap = new Map(
      attempt.answers.map(a => [a.questionId, a.selectedAnswer])
    );

    // Return safe question data with current answers
    const safeQuestions = attempt.assessment.questions.map((aq) => {
      const question = aq.question;
      const savedAnswer = answerMap.get(question.id);
      
      return {
        id: question.id,
        position: aq.position,
        question: question.question,
        options: [question.optionA, question.optionB, question.optionC, question.optionD],
        category: question.category,
        difficulty: question.difficulty,
        skill: question.skill?.name || null,
        selectedAnswer: savedAnswer || null,
      };
    });

    return NextResponse.json({
      assessment: {
        id: attempt.assessment.id,
        title: attempt.assessment.title,
        category: attempt.assessment.category,
        difficulty: attempt.assessment.difficulty,
        totalQuestions: attempt.assessment.totalQuestions,
        durationMinutes: attempt.assessment.durationMinutes,
      },
      attempt: {
        id: attempt.id,
        status: attempt.status,
        startedAt: attempt.startedAt,
        remainingSeconds,
      },
      questions: safeQuestions,
    });
  } catch (error) {
    console.error("Error retrieving assessment:", error);
    return NextResponse.json({ error: "Failed to retrieve assessment." }, { status: 500 });
  }
}
