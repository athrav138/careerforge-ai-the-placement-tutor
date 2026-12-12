import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { recalculateRoadmap, ROADMAP_STATUSES, type RoadmapStatus } from "@/lib/roadmap";
import { getCurrentSkillGapAnalysis } from "@/lib/skill-gap-service";

const VERIFICATION_STATES = ["NEEDS_REVIEW", "VERIFIED"] as const;
type VerificationState = (typeof VERIFICATION_STATES)[number];

/** Evidence statuses that count as verified skill proof. */
const VERIFIED_EVIDENCE = new Set(["ASSESSED", "DEMONSTRATED", "ASSESSED_AND_DEMONSTRATED"]);

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const body = (await request.json()) as {
      status?: string;
      verificationState?: string | null;
    };

    const hasStatus = !!body.status;
    const hasVerification = body.verificationState !== undefined;
    if (hasStatus && !ROADMAP_STATUSES.includes(body.status as RoadmapStatus)) {
      return NextResponse.json({ error: "Invalid task status." }, { status: 400 });
    }
    if (
      hasVerification &&
      body.verificationState !== null &&
      !VERIFICATION_STATES.includes(body.verificationState as VerificationState)
    ) {
      return NextResponse.json({ error: "Invalid verification state." }, { status: 400 });
    }
    if (!hasStatus && !hasVerification) {
      return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
    }

    const task = await prisma.roadmapTask.findFirst({
      where: { id: params.id, roadmap: { studentProfileId: user.studentProfileId ?? "" } },
      select: { id: true, roadmapId: true, status: true, skillId: true },
    });
    if (!task) return NextResponse.json({ error: "Task not found." }, { status: 404 });

    const data: {
      status?: string;
      completedAt?: Date | null;
      verificationState?: string | null;
      verifiedAt?: Date | null;
    } = {};

    if (hasStatus) {
      data.status = body.status;
      data.completedAt = body.status === "COMPLETED" ? new Date() : null;
      // Reopening a task revokes verification — completion alone never
      // establishes proficiency.
      if (body.status !== "COMPLETED") {
        data.verificationState = null;
        data.verifiedAt = null;
      }
    }

    if (hasVerification) {
      if (body.verificationState === "VERIFIED") {
        const effectiveStatus = hasStatus ? body.status : task.status;
        if (effectiveStatus !== "COMPLETED") {
          return NextResponse.json(
            { error: "Complete the task before verifying it." },
            { status: 409 },
          );
        }
        if (!task.skillId || !user.studentProfileId) {
          return NextResponse.json(
            { error: "Only skill-linked tasks can be verified against evidence." },
            { status: 409 },
          );
        }
        const analysis = await getCurrentSkillGapAnalysis(user.studentProfileId).catch(() => null);
        const row = analysis?.result.skills.find((skill) => skill.skillId === task.skillId);
        if (!row || !VERIFIED_EVIDENCE.has(row.evidenceStatus)) {
          return NextResponse.json(
            { error: "Verification requires assessed or demonstrated evidence for this skill." },
            { status: 409 },
          );
        }
        data.verificationState = "VERIFIED";
        data.verifiedAt = new Date();
      } else if (body.verificationState === "NEEDS_REVIEW") {
        data.verificationState = "NEEDS_REVIEW";
        data.verifiedAt = null;
      } else {
        data.verificationState = null;
        data.verifiedAt = null;
      }
    }

    await prisma.roadmapTask.update({ where: { id: task.id }, data });
    const roadmap = await recalculateRoadmap(task.roadmapId);
    return NextResponse.json({ roadmapId: roadmap.id, progress: roadmap.progress, status: roadmap.status });
  } catch {
    return NextResponse.json({ error: "Unable to update this task." }, { status: 500 });
  }
}
