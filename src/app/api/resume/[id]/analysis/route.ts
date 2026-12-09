import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { analyzeResumeDetailed } from "@/lib/resume-analysis";
import {
  buildCareerForgeResumeIntegration,
  loadCanonicalRole,
  loadCanonicalSkillCatalog,
  loadStudentResumeContext,
  normalizePersistedAnalysis,
  RESUME_DETAIL_SELECT,
} from "@/lib/resume-persistence";

export const runtime = "nodejs";

function isValidResumeId(id: string): boolean {
  return id.length > 0 && id.length <= 128 && /^[A-Za-z0-9_-]+$/.test(id);
}

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const correlationId = randomUUID();
  const params = await context.params;
  try {
    const user = await getCurrentUser();
    if (!user || !user.studentProfileId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const resumeId = params.id?.trim() ?? "";
    if (!isValidResumeId(resumeId)) {
      return NextResponse.json({ error: "Invalid resume identifier" }, { status: 400 });
    }

    const resume = await prisma.resume.findFirst({
      where: {
        id: resumeId,
        studentProfileId: user.studentProfileId,
      },
      select: RESUME_DETAIL_SELECT,
    });

    if (!resume) {
      return NextResponse.json({ error: "Resume not found" }, { status: 404 });
    }

    const [canonicalSkills, targetRole, studentContext] = await Promise.all([
      loadCanonicalSkillCatalog(),
      resume.targetCareerId ? loadCanonicalRole(resume.targetCareerId) : Promise.resolve(null),
      loadStudentResumeContext(user.studentProfileId),
    ]);

    const normalizedPersisted = resume.analysis ? normalizePersistedAnalysis(resume.analysis) : null;
    const detailedAnalysis = analyzeResumeDetailed({
      extractedText: resume.extractedText,
      persistedAnalysis: normalizedPersisted,
      targetRole,
      canonicalSkills,
      studentContext,
      mode: targetRole ? "TARGET_ROLE" : "GENERAL",
    });

    const integration = await buildCareerForgeResumeIntegration(user.studentProfileId, detailedAnalysis);

    const previewLimit = 12_000;
    const rawPreview = resume.extractedText?.trim() ?? null;

    return NextResponse.json(
      {
        resume: {
          id: resume.id,
          fileName: resume.fileName,
          fileType: resume.fileType,
          fileSize: resume.fileSize,
          status: resume.status,
          targetCareerId: resume.targetCareerId,
          targetCareer: resume.targetCareer,
          createdAt: resume.createdAt,
          updatedAt: resume.updatedAt,
        },
        persistedAnalysis: normalizedPersisted,
        detailedAnalysis,
        integration,
        workspaceTextPreview: rawPreview
          ? {
              text: rawPreview.slice(0, previewLimit),
              truncated: rawPreview.length > previewLimit,
              note: "Read-only extracted text preview from your uploaded file. Edit your source PDF/DOCX locally and upload a new version to update.",
            }
          : null,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error(JSON.stringify({
      event: "resume_analysis_fetch_failed",
      correlationId,
      error: error instanceof Error ? error.message : "Unknown error",
    }));
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
