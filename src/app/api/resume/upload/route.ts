import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { readBoundedRequestBody } from "@/lib/bounded-request-body";
import { detectResumeFileType } from "@/lib/resume-file-type";
import { extractSafeDocxText } from "@/lib/safe-docx";
import pdfParse from "pdf-parse";

export const runtime = "nodejs";

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_MULTIPART_OVERHEAD_BYTES = 64 * 1024;
const MAX_REQUEST_BYTES = MAX_FILE_BYTES + MAX_MULTIPART_OVERHEAD_BYTES;
const MAX_EXTRACTED_TEXT_CHARACTERS = 500_000;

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

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ error: "File too large (max 5MB)" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const fileType = detectResumeFileType(file.name, buffer);

    if (!fileType) {
      return NextResponse.json({ error: "Unsupported file type. Please upload PDF or DOCX." }, { status: 400 });
    }

    let extractedText = "";

    try {
      if (fileType === "PDF") {
        const data = await pdfParse(buffer, { max: 100 });
        if (data.numpages > 100) {
          return NextResponse.json({ error: "Resume exceeds the 100-page limit." }, { status: 400 });
        }
        extractedText = data.text;
      } else if (fileType === "DOCX") {
        extractedText = await extractSafeDocxText(buffer);
      }
    } catch (error) {
      console.error("Extraction error:", error);
      return NextResponse.json({ error: "Unable to extract text from this resume. Please upload a readable PDF or DOCX file." }, { status: 400 });
    }
    
    if (!extractedText || extractedText.trim().length === 0) {
       return NextResponse.json({ error: "Unable to extract text from this resume. Please upload a readable PDF or DOCX file." }, { status: 400 });
    }
    if (extractedText.length > MAX_EXTRACTED_TEXT_CHARACTERS) {
      return NextResponse.json({ error: "Extracted resume text exceeds the supported size." }, { status: 400 });
    }

    const fileName = file.name.replace(/[\\/]/g, "_").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 255);

    // Determine target career from profile
    const profile = await prisma.studentProfile.findUnique({
      where: { id: user.studentProfileId },
      select: { targetCareerId: true },
    });

    const resume = await prisma.resume.create({
      data: {
        studentProfileId: user.studentProfileId,
        fileName: fileName || `resume.${fileType.toLowerCase()}`,
        fileType,
        fileSize: file.size,
        extractedText: extractedText,
        targetCareerId: profile?.targetCareerId,
        status: "UPLOADED",
      },
    });

    return NextResponse.json({ resumeId: resume.id });
  } catch (error) {
    console.error("Resume upload error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
