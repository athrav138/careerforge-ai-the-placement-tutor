import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { normalizePersistedAnalysis, RESUME_LIST_SELECT } from "@/lib/resume-persistence";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const correlationId = randomUUID();
  try {
    const user = await getCurrentUser();
    if (!user || !user.studentProfileId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(request.url);
    const limitParam = Number.parseInt(url.searchParams.get("limit") ?? "25", 10);
    const take = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 50) : 25;

    const resumes = await prisma.resume.findMany({
      where: { studentProfileId: user.studentProfileId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take,
      select: RESUME_LIST_SELECT,
    });

    const safeResumes = resumes.map((resume) => ({
      ...resume,
      analysis: resume.analysis ? normalizePersistedAnalysis(resume.analysis) : null,
    }));

    return NextResponse.json(
      { resumes: safeResumes },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error(JSON.stringify({
      event: "resume_list_failed",
      correlationId,
      error: error instanceof Error ? error.message : "Unknown error",
    }));
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
