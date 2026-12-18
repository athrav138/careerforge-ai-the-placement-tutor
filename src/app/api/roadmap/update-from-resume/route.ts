import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { readBoundedJsonBody } from "@/lib/bounded-request-body";
import { prisma } from "@/lib/prisma";
import { normalizeSkillName } from "@/lib/skill-normalization";
import { addRoadmapTasks } from "@/lib/roadmap-writes";
import { drainRoadmapSync } from "@/lib/roadmap-sync";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const parsed = await readBoundedJsonBody(request, 16 * 1024, { allowEmpty: true });
    if (parsed.ok === false) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = (parsed.data && typeof parsed.data === "object" && !Array.isArray(parsed.data)
      ? parsed.data
      : null) as { resumeId?: unknown } | null;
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
            select: { id: true, analysis: { select: { missingSkills: true } } },
          })
        : prisma.resume.findFirst({
            where: { studentProfileId: user.studentProfileId, targetCareerId: profile.targetCareerId, status: "ANALYZED" },
            orderBy: { createdAt: "desc" },
            select: { id: true, analysis: { select: { missingSkills: true } } },
          }),
    ]);

    if (!roadmap) return NextResponse.json({ error: "Roadmap not found for the selected career. Generate one first." }, { status: 404 });
    const missingSkills = [...new Set((resume?.analysis?.missingSkills ?? []).map(normalizeSkillName).filter(Boolean))];
    const existingTitles = new Set(roadmap.tasks.map((task) => normalizeSkillName(task.title)));
    const newTasks = missingSkills
      .map((skill) => ({ skill, title: `Master ${skill}` }))
      .filter(({ title }) => !existingTitles.has(normalizeSkillName(title)))
      .map(({ skill, title }) => ({
        title,
        description: `This skill was identified as missing from your resume for your target career. Learn and practice ${skill}.`,
        category: "SKILL",
        difficulty: "MEDIUM",
        estimatedMinutes: 600,
        source: "RESUME_GAP",
        priority: "MEDIUM",
      }));

    // Shared locked writer: task dedupe, insert, and progress recalculation
    // are atomic per student, and the sync event commits in the same
    // transaction so a crash cannot lose the synchronization request.
    const result = await addRoadmapTasks({
      studentProfileId: user.studentProfileId,
      roadmapId: roadmap.id,
      tasks: newTasks,
      syncEvent: {
        eventType: "RESUME_GAPS_UPDATED",
        sourceEventId: resume?.id ?? roadmap.id,
      },
    });

    await drainRoadmapSync(user.studentProfileId);

    return NextResponse.json({ addedCount: result.added });
  } catch (error) {
    console.error("Update roadmap from resume error:", error);
    return NextResponse.json({ error: "Unable to update your roadmap from resume analysis." }, { status: 500 });
  }
}
