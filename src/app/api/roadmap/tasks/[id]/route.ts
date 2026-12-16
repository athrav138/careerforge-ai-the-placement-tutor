import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { readBoundedJsonBody } from "@/lib/bounded-request-body";
import { prisma } from "@/lib/prisma";
import { ROADMAP_STATUSES, type RoadmapStatus } from "@/lib/roadmap";
import { getCurrentSkillGapAnalysis } from "@/lib/skill-gap-service";
import { updateRoadmapTaskState } from "@/lib/roadmap-writes";

const VERIFICATION_STATES = ["NEEDS_REVIEW", "VERIFIED"] as const;
type VerificationState = (typeof VERIFICATION_STATES)[number];

/** Evidence statuses that count as verified skill proof. */
const VERIFIED_EVIDENCE = new Set(["ASSESSED", "DEMONSTRATED", "ASSESSED_AND_DEMONSTRATED"]);

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    const parsed = await readBoundedJsonBody(request, 16 * 1024);
    if ("error" in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    if (!parsed.data || typeof parsed.data !== "object" || Array.isArray(parsed.data)) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    const body = parsed.data as {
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

    if (hasVerification && body.verificationState === "VERIFIED") {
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
    }

    // Locked shared writer: the task row and progress are updated inside the
    // per-student transaction so concurrent writers cannot interleave.
    const updated = await updateRoadmapTaskState({
      studentProfileId: user.studentProfileId ?? "",
      taskId: task.id,
      status: hasStatus ? body.status : undefined,
      verificationState: hasVerification
        ? body.verificationState === "VERIFIED"
          ? "VERIFIED"
          : body.verificationState === "NEEDS_REVIEW"
            ? "NEEDS_REVIEW"
            : null
        : undefined,
      verifiedAt: hasVerification && body.verificationState === "VERIFIED" ? new Date() : null,
    });
    if (!updated) return NextResponse.json({ error: "Task not found." }, { status: 404 });

    const roadmap = await prisma.learningRoadmap.findUnique({
      where: { id: updated.roadmapId },
      select: { id: true, progress: true, status: true },
    });
    return NextResponse.json({ roadmapId: updated.roadmapId, progress: roadmap?.progress ?? 0, status: roadmap?.status ?? "NOT_STARTED" });
  } catch {
    return NextResponse.json({ error: "Unable to update this task." }, { status: 500 });
  }
}
