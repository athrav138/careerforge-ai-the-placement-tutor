import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { normalizePersistedAnalysis, RESUME_DETAIL_SELECT } from "@/lib/resume-persistence";
import { parseResumeObjectKey } from "@/lib/resume-object-key";
import { UPLOADS_BUCKET, uploadsStorage } from "@/lib/uploads-storage";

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

    // Never expose raw extractedText, owner internals, or private storage object keys.
    const {
      extractedText: _extractedText,
      fileUrl: _fileUrl,
      studentProfileId: _studentProfileId,
      ...safeResume
    } = resume;

    return NextResponse.json(
      {
        resume: {
          ...safeResume,
          hasExtractedText: Boolean(_extractedText && _extractedText.trim().length > 0),
          analysis: safeResume.analysis ? normalizePersistedAnalysis(safeResume.analysis) : null,
        },
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error(JSON.stringify({
      event: "resume_detail_failed",
      correlationId,
      error: error instanceof Error ? error.message : "Unknown error",
    }));
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(_req: Request, context: { params: Promise<{ id: string }> }) {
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
      select: {
        id: true,
        studentProfileId: true,
        fileUrl: true,
        status: true,
      },
    });

    if (!resume) {
      return NextResponse.json({ error: "Resume not found" }, { status: 404 });
    }

    // Delete the database record first under ownership scope so any concurrent
    // background processor conditional update finds 0 rows and rolls back cleanly.
    const deleted = await prisma.resume.deleteMany({
      where: {
        id: resumeId,
        studentProfileId: user.studentProfileId,
      },
    });
    if (deleted.count === 0) {
      return NextResponse.json({ error: "Resume not found" }, { status: 404 });
    }

    if (resume.fileUrl) {
      const parsedKey = parseResumeObjectKey(resume.fileUrl);
      if (parsedKey && parsedKey.studentProfileId === user.studentProfileId && parsedKey.resumeId === resume.id) {
        try {
          await uploadsStorage.send(new DeleteObjectCommand({
            Bucket: UPLOADS_BUCKET,
            Key: resume.fileUrl,
          }));
        } catch (storageError) {
          console.warn(JSON.stringify({
            event: "resume_storage_delete_warning",
            correlationId,
            resumeId: resume.id,
            error: storageError instanceof Error ? storageError.message : "Unknown error",
          }));
        }
      }
    }

    return NextResponse.json(
      { success: true },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error(JSON.stringify({
      event: "resume_delete_failed",
      correlationId,
      error: error instanceof Error ? error.message : "Unknown error",
    }));
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
