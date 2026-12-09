import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { readBoundedRequestBody } from "@/lib/bounded-request-body";
import { detectResumeFileType, validateResumeFileMetadata } from "@/lib/resume-file-type";
import { createResumeObjectKey } from "@/lib/resume-object-key";
import { UPLOADS_BUCKET, uploadsStorage } from "@/lib/uploads-storage";
import {
  getResumeExtractionErrorMessage,
  MAX_RESUME_FILE_BYTES,
  ResumeExtractionError,
  validateUploadedResumeDocument,
} from "@/lib/resume-extraction";

export const runtime = "nodejs";

const MAX_MULTIPART_OVERHEAD_BYTES = 64 * 1024;
const MAX_REQUEST_BYTES = MAX_RESUME_FILE_BYTES + MAX_MULTIPART_OVERHEAD_BYTES;

function sanitizeResumeFilename(rawName: string, fallbackType: "PDF" | "DOCX"): string {
  const cleaned = rawName
    .replace(/[\\/]/g, "_")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 180);
  return cleaned || `resume.${fallbackType.toLowerCase()}`;
}

export async function POST(req: Request) {
  const correlationId = randomUUID();
  try {
    const user = await getCurrentUser();
    if (!user || !user.studentProfileId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const requestBody = await readBoundedRequestBody(req, MAX_REQUEST_BYTES);
    if (!requestBody) {
      return NextResponse.json({ error: "Upload request is too large or invalid." }, { status: 413 });
    }

    const headers = new Headers(req.headers);
    headers.delete("content-length");
    const multipartBody = new ArrayBuffer(requestBody.byteLength);
    new Uint8Array(multipartBody).set(requestBody);
    let formData: FormData;
    try {
      formData = await new Request(req.url, { method: req.method, headers, body: multipartBody }).formData();
    } catch {
      return NextResponse.json({ error: "Invalid multipart upload." }, { status: 400 });
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }
    if (file.size === 0) {
      return NextResponse.json({ error: "Empty file uploaded" }, { status: 400 });
    }
    if (file.size > MAX_RESUME_FILE_BYTES) {
      return NextResponse.json({ error: "File too large (max 5MB)" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.length === 0) {
      return NextResponse.json({ error: "Empty file uploaded" }, { status: 400 });
    }

    const detectedType = detectResumeFileType(file.name, buffer);
    const metadataCheck = validateResumeFileMetadata(file.name, file.type, detectedType);
    if ("error" in metadataCheck) {
      return NextResponse.json({ error: metadataCheck.error }, { status: 400 });
    }

    let validationResult;
    try {
      validationResult = await validateUploadedResumeDocument(file.name, buffer);
    } catch (validationError) {
      const message = validationError instanceof ResumeExtractionError
        ? getResumeExtractionErrorMessage(validationError.code)
        : "This resume could not be validated. Please upload a valid, unprotected PDF or DOCX file.";
      return NextResponse.json({ error: message }, { status: 400 });
    }

    const fileType = validationResult.fileType;
    const storedFileName = sanitizeResumeFilename(file.name, fileType);

    const requestedCareerIdRaw = formData.get("targetCareerId");
    const requestedCareerId = typeof requestedCareerIdRaw === "string" && requestedCareerIdRaw.trim()
      ? requestedCareerIdRaw.trim()
      : null;

    let resolvedTargetCareerId: string | null = null;
    if (requestedCareerId && requestedCareerId !== "GENERAL") {
      const role = await prisma.careerRole.findUnique({
        where: { id: requestedCareerId },
        select: { id: true },
      });
      if (!role) {
        return NextResponse.json({ error: "Selected target career role was not found." }, { status: 400 });
      }
      resolvedTargetCareerId = role.id;
    } else if (requestedCareerId !== "GENERAL") {
      const profile = await prisma.studentProfile.findUnique({
        where: { id: user.studentProfileId },
        select: { targetCareerId: true },
      });
      resolvedTargetCareerId = profile?.targetCareerId ?? null;
    }

    const resume = await prisma.resume.create({
      data: {
        studentProfileId: user.studentProfileId,
        fileName: storedFileName,
        fileType,
        fileSize: buffer.length,
        targetCareerId: resolvedTargetCareerId,
        status: "PENDING",
      },
      select: { id: true },
    });

    const objectKey = createResumeObjectKey(user.studentProfileId, resume.id, storedFileName);
    await prisma.resume.update({
      where: { id: resume.id },
      data: { fileUrl: objectKey },
      select: { id: true },
    });

    try {
      await uploadsStorage.send(new PutObjectCommand({
        Bucket: UPLOADS_BUCKET,
        Key: objectKey,
        Body: buffer,
        ContentLength: buffer.length,
        ContentType: fileType === "PDF"
          ? "application/pdf"
          : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }));
    } catch (storageError) {
      console.error(JSON.stringify({
        event: "resume_storage_upload_failed",
        correlationId,
        resumeId: resume.id,
        error: storageError instanceof Error ? storageError.message : "Unknown error",
      }));
      await prisma.resume.update({
        where: { id: resume.id },
        data: { status: "FAILED" },
        select: { id: true },
      });
      return NextResponse.json({ error: "Unable to store the uploaded resume." }, { status: 502 });
    }

    return NextResponse.json(
      {
        resumeId: resume.id,
        status: "PENDING",
        extractionWarnings: validationResult.quality.warnings,
      },
      { status: 202, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error(JSON.stringify({
      event: "resume_upload_error",
      correlationId,
      error: error instanceof Error ? error.message : "Unknown error",
    }));
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
