import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { normalizeSkillName } from "@/lib/skill-normalization";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const body = await request.json().catch(() => null) as { resumeId?: unknown } | null;
    const requestedResumeId = typeof body?.resumeId === "string" && body.resumeId.trim()
      ? body.resumeId.trim()
      : null;

    const profile = await prisma.studentProfile.findUnique({
      where: { id: user.studentProfileId },
      select: { targetCareerId: true },
    });
    if (!profile?.targetCareerId) {
      return NextResponse.json({ error: "Select a target career before updating your roadmap." }, { status: 400 });
    }

    const [roadmap, resume] = await Promise.all([
      prisma.learningRoadmap.findFirst({
        where: { studentProfileId: user.studentProfileId, careerRoleId: profile.targetCareerId },
        include: { tasks: { select: { title: true } } },
        orderBy: { updatedAt: "desc" },
      }),
      requestedResumeId
        ? prisma.resume.findFirst({
            where: {
              id: requestedResumeId,
              studentProfileId: user.studentProfileId,
              status: "ANALYZED",
            },
            select: { analysis: { select: { missingSkills: true } } },
          })
        : prisma.resume.findFirst({
            where: { studentProfileId: user.studentProfileId, targetCareerId: profile.targetCareerId, status: "ANALYZED" },
            orderBy: { createdAt: "desc" },
            select: { analysis: { select: { missingSkills: true } } },
          }),
    ]);

    if (!roadmap) return NextResponse.json({ error: "Roadmap not found for the selected career. Generate one first." }, { status: 404 });
    const missingSkills = [...new Set((resume?.analysis?.missingSkills ?? []).map(normalizeSkillName).filter(Boolean))];
    const existingTitles = new Set(roadmap.tasks.map((task) => normalizeSkillName(task.title)));
    const newTasks = missingSkills
      .map((skill) => ({ skill, title: `Master ${skill}` }))
      .filter(({ title }) => !existingTitles.has(normalizeSkillName(title)))
      .map(({ skill, title }) => ({
        roadmapId: roadmap.id,
        title,
        description: `This skill was identified as missing from your resume for your target career. Learn and practice ${skill}.`,
        category: "SKILL",
        difficulty: "MEDIUM",
        estimatedMinutes: 600,
        status: "NOT_STARTED",
        source: "RESUME_GAP",
        priority: "MEDIUM",
      }));

    await prisma.$transaction(async (tx) => {
      if (newTasks.length) await tx.roadmapTask.createMany({ data: newTasks });
      const tasks = await tx.roadmapTask.findMany({ where: { roadmapId: roadmap.id }, select: { status: true } });
      const completed = tasks.filter((task) => task.status === "COMPLETED").length;
      const progress = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;
      const status = progress === 100 ? "COMPLETED" : progress > 0 ? "IN_PROGRESS" : "NOT_STARTED";
      await tx.learningRoadmap.update({ where: { id: roadmap.id }, data: { progress, status } });
    });

    return NextResponse.json({ addedCount: newTasks.length });
  } catch (error) {
    console.error("Update roadmap from resume error:", error);
    return NextResponse.json({ error: "Unable to update your roadmap from resume analysis." }, { status: 500 });
  }
}
