import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { generateRoadmap, getStudentRoadmap } from "@/lib/roadmap";
import { getAdaptiveLearningPlan } from "@/lib/adaptive-learning";
import { buildSkillImprovementHistory } from "@/lib/skill-improvement-history";
import { prisma } from "@/lib/prisma";
import { isMissingSchemaError } from "@/lib/schema-compat";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!user.studentProfileId) return NextResponse.json({ roadmap: null });
    const profile = await prisma.studentProfile.findUnique({
      where: { id: user.studentProfileId },
      select: { targetCareerId: true },
    });
    const [roadmap, learningPlan, assessmentHistory, assessmentAttemptCount, careerAnalyses] = await Promise.all([
      profile?.targetCareerId && user.studentProfileId
        ? getStudentRoadmap(user.studentProfileId, profile.targetCareerId)
        : Promise.resolve(null),
      user.studentProfileId
        ? getAdaptiveLearningPlan(user.studentProfileId).catch(() => null)
        : Promise.resolve(null),
      prisma.assessmentAttempt.findMany({
        where: { studentProfileId: user.studentProfileId },
        select: { id: true, status: true, score: true, percentage: true, createdAt: true, completedAt: true },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      prisma.assessmentAttempt.count({ where: { studentProfileId: user.studentProfileId } }),
      prisma.careerAnalysis.findMany({
        where: { studentProfileId: user.studentProfileId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 20,
        select: { id: true, createdAt: true, missingSkills: true, evidenceSnapshot: true },
      }),
    ]);
    const latestCareerAnalysis = careerAnalyses[0] ?? null;
    const skillHistory = buildSkillImprovementHistory(careerAnalyses);
    const tasks = roadmap?.tasks ?? [];
    const snapshot = latestCareerAnalysis?.evidenceSnapshot;
    const snapshotSkills: unknown = snapshot && typeof snapshot === "object" && !Array.isArray(snapshot)
      ? (snapshot as Record<string, unknown>).demonstratedSkills
      : null;
    const demonstratedSkills = Array.isArray(snapshotSkills)
      ? snapshotSkills.filter((value): value is string => typeof value === "string")
      : [];
    const learningAnalytics = {
      totalActivities: tasks.length,
      activitiesStarted: tasks.filter((task) => task.status === "IN_PROGRESS").length,
      activitiesCompleted: tasks.filter((task) => task.status === "COMPLETED").length,
      activitiesVerified: tasks.filter((task) => task.verificationState === "VERIFIED").length,
      needsRevalidation: tasks.filter((task) => task.verificationState === "NEEDS_REVIEW").length,
      skillImprovementHistoryAvailable: skillHistory.skillImprovementHistoryAvailable,
      skillImprovementTrends: skillHistory.skillImprovementTrends,
      assessmentAttempts: assessmentAttemptCount,
      demonstratedSkills,
      outstandingSkillGaps: Array.isArray(latestCareerAnalysis?.missingSkills)
        ? latestCareerAnalysis.missingSkills.filter((value): value is string => typeof value === "string")
        : [],
      assessmentResults: assessmentHistory.filter((attempt) => attempt.status === "COMPLETED").map((attempt) => ({
        id: attempt.id,
        score: attempt.score,
        percentage: attempt.percentage,
        completedAt: attempt.completedAt,
      })),
      recentRoadmapActivity: [...tasks]
        .filter((task) => task.updatedAt || task.createdAt)
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
        .slice(0, 8)
        .map((task) => ({ id: task.id, title: task.title, status: task.status, verificationState: task.verificationState, source: task.source, updatedAt: task.updatedAt })),
    };
    return NextResponse.json({ roadmap, learningPlan, learningAnalytics }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (isMissingSchemaError(error)) {
      return NextResponse.json({ error: "Roadmap data is unavailable because required database columns are not installed.", code: "DATABASE_SCHEMA_INCOMPATIBLE" }, { status: 503 });
    }
    return NextResponse.json({ error: "Unable to load your roadmap." }, { status: 500 });
  }
}

export async function POST() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (!user.studentProfileId) return NextResponse.json({ error: "Complete your profile first." }, { status: 400 });
    const roadmap = await generateRoadmap(user.studentProfileId);
    if (!roadmap) {
      return NextResponse.json({ error: "Run a career analysis before generating a roadmap." }, { status: 400 });
    }
    return NextResponse.json({ roadmap }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Unable to generate your roadmap." }, { status: 500 });
  }
}
