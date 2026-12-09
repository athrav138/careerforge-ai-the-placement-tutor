import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { parseResumeObjectKey } from "@/lib/resume-object-key";
import { UPLOADS_BUCKET, uploadsStorage } from "@/lib/uploads-storage";

export const runtime = "nodejs";

function isValidResumeId(id: string): boolean {
  return id.length > 0 && id.length <= 128 && /^[A-Za-z0-9_-]+$/.test(id);
}

function buildContentDisposition(fileName: string): string {
  const asciiFallback = fileName.replace(/[^A-Za-z0-9._-]/g, "_") || "resume";
  const encoded = encodeURIComponent(fileName);
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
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
      select: {
        id: true,
        studentProfileId: true,
        fileName: true,
        fileType: true,
        fileUrl: true,
      },
    });

    if (!resume) {
      return NextResponse.json({ error: "Resume not found" }, { status: 404 });
    }

    if (!resume.fileUrl) {
      return NextResponse.json({ error: "Original resume file is not available." }, { status: 404 });
    }

    const keyIdentity = parseResumeObjectKey(resume.fileUrl);
    if (
      !keyIdentity
      || keyIdentity.studentProfileId !== user.studentProfileId
      || keyIdentity.resumeId !== resume.id
    ) {
      return NextResponse.json({ error: "Resume not found" }, { status: 404 });
    }

    let object;
    try {
      object = await uploadsStorage.send(new GetObjectCommand({
        Bucket: UPLOADS_BUCKET,
        Key: resume.fileUrl,
      }));
    } catch (storageError) {
      const status = (storageError as { $metadata?: { httpStatusCode?: number }; name?: string })?.$metadata?.httpStatusCode;
      const name = (storageError as { name?: string })?.name;
      if (status === 404 || name === "NoSuchKey" || name === "NotFound") {
        return NextResponse.json({ error: "Stored resume file was not found." }, { status: 404 });
      }
      console.error(JSON.stringify({
        event: "resume_download_storage_failed",
        correlationId,
        resumeId: resume.id,
        error: storageError instanceof Error ? storageError.message : "Unknown error",
      }));
      return NextResponse.json({ error: "Unable to download resume right now." }, { status: 503 });
    }

    if (!object.Body) {
      return NextResponse.json({ error: "Stored resume file is empty." }, { status: 404 });
    }

    const bytes = await object.Body.transformToByteArray();
    const contentType = resume.fileType === "PDF"
      ? "application/pdf"
      : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(bytes.byteLength),
        "Content-Disposition": buildContentDisposition(resume.fileName),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error(JSON.stringify({
      event: "resume_download_error",
      correlationId,
      error: error instanceof Error ? error.message : "Unknown error",
    }));
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
