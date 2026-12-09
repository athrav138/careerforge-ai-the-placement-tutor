import { NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { readBoundedRequestBody } from "@/lib/bounded-request-body";
import { detectResumeFileType } from "@/lib/resume-file-type";
import { createResumeObjectKey } from "@/lib/resume-object-key";
import { UPLOADS_BUCKET, uploadsStorage } from "@/lib/uploads-storage";
import { MAX_RESUME_FILE_BYTES } from "@/lib/resume-extraction";

export const runtime = "nodejs";

const MAX_MULTIPART_OVERHEAD_BYTES = 64 * 1024;
const MAX_REQUEST_BYTES = MAX_RESUME_FILE_BYTES + MAX_MULTIPART_OVERHEAD_BYTES;

export async function POST(req: Request) {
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
    const fileType = detectResumeFileType(file.name, buffer);

    if (!fileType) {
      return NextResponse.json({ error: "Unsupported file type. Please upload PDF or DOCX." }, { status: 400 });
    }

    const fileName = file.name.replace(/[\\/]/g, "_").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 255);
    const storedFileName = fileName || `resume.${fileType.toLowerCase()}`;

    const profile = await prisma.studentProfile.findUnique({
      where: { id: user.studentProfileId },
      select: { targetCareerId: true },
    });

    const resume = await prisma.resume.create({
      data: {
        studentProfileId: user.studentProfileId,
        fileName: storedFileName,
        fileType,
        fileSize: file.size,
        targetCareerId: profile?.targetCareerId,
        status: "PENDING",
      },
    });

    const objectKey = createResumeObjectKey(user.studentProfileId, resume.id, storedFileName);
    await prisma.resume.update({
      where: { id: resume.id },
      data: { fileUrl: objectKey },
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
    } catch (error) {
      console.error(
        "Resume object upload failed:",
        error instanceof Error ? error.message : "Unknown error",
      );
      await prisma.resume.update({
        where: { id: resume.id },
        data: { status: "FAILED" },
      });
      return NextResponse.json({ error: "Unable to store the uploaded resume." }, { status: 502 });
    }

    return NextResponse.json({ resumeId: resume.id }, { status: 202 });
  } catch (error) {
    console.error("Resume upload error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
