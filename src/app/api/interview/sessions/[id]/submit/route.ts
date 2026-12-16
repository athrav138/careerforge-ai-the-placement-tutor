import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { addRoadmapTasks } from "@/lib/roadmap-writes";

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  try {
    const user = await getCurrentUser();
    if (!user || !user.studentProfileId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const session = await prisma.interviewSession.findUnique({
      where: { id: params.id },
      include: {
        answers: {
          include: {
            evaluation: true,
            interviewQuestion: true
          }
        }
      }
    });

    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }
    if (session.studentProfileId !== user.studentProfileId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (session.status === "COMPLETED") {
      return NextResponse.json({ error: "Session is already completed" }, { status: 400 });
    }

    // Calculate scores
    let totalScore = 0;
    let evalCount = 0;

    const categoryStats: Record<string, { total: number, count: number }> = {
      TECHNICAL: { total: 0, count: 0 },
      HR: { total: 0, count: 0 },
      RESUME_BASED: { total: 0, count: 0 }
    };

    let totalClarity = 0;
    let totalProfessionalism = 0;

    // We will collect weak skills to optionally add to the roadmap
    const weakSkillsToFlag: string[] = [];

    for (const ans of session.answers) {
      if (ans.evaluation) {
        const ev = ans.evaluation;
        totalScore += ev.score;
        evalCount++;

        totalClarity += ev.clarity;
        totalProfessionalism += ev.professionalism;

        const category =
          ans.interviewQuestion?.category ||
          (session.interviewType === "HR"
            ? "HR"
            : session.interviewType === "RESUME_BASED"
              ? "RESUME_BASED"
              : "TECHNICAL");
        
        if (category === "TECHNICAL") {
          categoryStats.TECHNICAL.total += ev.score;
          categoryStats.TECHNICAL.count++;
          
          // Flag weak skills for Roadmap Integration
          if (ev.score < 50 && ans.interviewQuestion?.skillId) {
            weakSkillsToFlag.push(ans.interviewQuestion.skillId);
          }
        } else if (category === "HR" || category === "BEHAVIORAL") {
          categoryStats.HR.total += ev.score;
          categoryStats.HR.count++;
        } else if (category === "RESUME_BASED") {
          categoryStats.RESUME_BASED.total += ev.score;
          categoryStats.RESUME_BASED.count++;
        }
      }
    }

    // Convert out of 10 to out of 100
    const finalScore = evalCount > 0 ? totalScore / evalCount : 0;
    const technicalScore = categoryStats.TECHNICAL.count > 0 ? categoryStats.TECHNICAL.total / categoryStats.TECHNICAL.count : null;
    const hrScore = categoryStats.HR.count > 0 ? categoryStats.HR.total / categoryStats.HR.count : null;
    const resumeScore = categoryStats.RESUME_BASED.count > 0 ? categoryStats.RESUME_BASED.total / categoryStats.RESUME_BASED.count : null;
    
    const commsScore = evalCount > 0 ? ((totalClarity + totalProfessionalism) / (evalCount * 2)) * 10 : null;

    const claim = await prisma.interviewSession.updateMany({
      where: {
        id: session.id,
        studentProfileId: user.studentProfileId,
        status: { not: "COMPLETED" },
      },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
        score: finalScore,
        technicalScore,
        hrScore,
        resumeScore,
        communicationScore: commsScore
      }
    });
    if (claim.count === 0) {
      return NextResponse.json({ error: "Session is already completed" }, { status: 400 });
    }
    const updatedSession = await prisma.interviewSession.findUnique({
      where: { id: session.id }
    });

    // Roadmap updates are supplementary. The interview result is already saved,
    // so an unavailable roadmap must not make a completed interview look failed.
    try {
      if (weakSkillsToFlag.length > 0) {
        // Find the active roadmap
        const roadmap = await prisma.learningRoadmap.findFirst({
          where: { studentProfileId: user.studentProfileId },
          orderBy: { updatedAt: "desc" }
        });

        if (roadmap) {
          // Fetch the skill names
          const skills = await prisma.skill.findMany({
            where: { id: { in: weakSkillsToFlag } }
          });

          // Shared locked writer: dedupe + progress recalculation happen
          // inside the per-student transaction, so concurrent refreshes or
          // resume updates cannot double-insert or lose tasks.
          await addRoadmapTasks({
            studentProfileId: user.studentProfileId,
            roadmapId: roadmap.id,
            tasks: skills.map(s => ({
              title: `Review interview feedback: ${s.name}`,
              description: `Your recent interview identified ${s.name} as a weak area. Review the concepts and practice.`,
              category: "PRACTICE",
              difficulty: "MEDIUM",
              estimatedMinutes: 60,
              source: "CAREER_GAP",
              priority: "HIGH",
              skillId: s.id
            }))
          });
        }
      }
    } catch (integrationError) {
      console.error("Interview completed; roadmap update was skipped:", integrationError);
    }

    return NextResponse.json({ success: true, session: updatedSession });
  } catch (error) {
    console.error("Interview submit error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
