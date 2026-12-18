import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getCurrentUser } from "@/lib/auth-server";
import { readBoundedJsonBody } from "@/lib/bounded-request-body";
import { prisma } from "@/lib/prisma";
import { analyzeResumeDetailed, buildPersistedResumeAnalysis } from "@/lib/resume-analysis";
import { MAX_RESUME_FILE_BYTES, STALE_PROCESSING_TIMEOUT_MINUTES } from "@/lib/resume-constants";
import {
  extractResumeText,
  getResumeExtractionErrorMessage,
  ResumeExtractionError,
} from "@/lib/resume-extraction";
import { parseResumeObjectKey } from "@/lib/resume-object-key";
import {
  loadCanonicalRole,
  loadCanonicalSkillCatalog,
  loadStudentResumeContext,
  normalizePersistedAnalysis,
  RESUME_ANALYSIS_SELECT,
  RESUME_DETAIL_SELECT,
} from "@/lib/resume-persistence";
import { UPLOADS_BUCKET, uploadsStorage } from "@/lib/uploads-storage";

export const runtime = "nodejs";

function isValidResumeId(id: string): boolean {
  return id.length > 0 && id.length <= 128 && /^[A-Za-z0-9_-]+$/.test(id);
}

function isStaleProcessing(status: string, updatedAt: Date): boolean {
  if (status !== "PROCESSING" && status !== "PENDING") return false;
  const ageMs = Date.now() - updatedAt.getTime();
  return ageMs > STALE_PROCESSING_TIMEOUT_MINUTES * 60_000;
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const correlationId = randomUUID();
  let claimedResumeId: string | null = null;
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

    const parsed = await readBoundedJsonBody(req, 16 * 1024, { allowEmpty: true });
    if (parsed.ok === false) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = (parsed.data && typeof parsed.data === "object" && !Array.isArray(parsed.data) ? parsed.data : {}) as {
      mode?: unknown;
      targetCareerId?: unknown;
    };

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

    if (resume.status === "PROCESSING" && !isStaleProcessing(resume.status, resume.updatedAt)) {
      return NextResponse.json(
        { error: "This resume is currently being processed. Wait for processing to finish before re-analyzing." },
        { status: 409 },
      );
    }

    // Resolve mode and target role safely.
    const requestedMode = body?.mode === "GENERAL" || body?.mode === "TARGET_ROLE"
      ? body.mode
      : undefined;

    let nextTargetCareerId: string | null = resume.targetCareerId;
    if (requestedMode === "GENERAL") {
      nextTargetCareerId = null;
    } else if (typeof body?.targetCareerId === "string" && body.targetCareerId.trim()) {
      const candidateRoleId = body.targetCareerId.trim();
      const validRole = await prisma.careerRole.findUnique({
        where: { id: candidateRoleId },
        select: { id: true },
      });
      if (!validRole) {
        return NextResponse.json({ error: "Selected target career role was not found." }, { status: 400 });
      }
      nextTargetCareerId = validRole.id;
    } else if (body?.targetCareerId === null) {
      nextTargetCareerId = null;
    }

    // Claim this resume atomically so a double click or another tab cannot run
    // the same extraction and analysis at the same time. PENDING uploads are
    // intentionally claimable because analysis is started by the dashboard.
    const claim = await prisma.resume.updateMany({
      where: {
        id: resume.id,
        studentProfileId: user.studentProfileId,
        status: resume.status,
        updatedAt: resume.updatedAt,
      },
      data: { status: "PROCESSING" },
    });
    if (claim.count !== 1) {
      return NextResponse.json(
        { error: "This resume was updated by another request. Refresh its status and try again." },
        { status: 409 },
      );
    }
    claimedResumeId = resume.id;

    let extractedText = resume.extractedText;

    // If text is absent (for example after a failed or stale background trigger),
    // safely re-download and extract from the owner's private object storage key.
    if (!extractedText || !extractedText.trim()) {
      if (!resume.fileUrl) {
        await prisma.resume.updateMany({
          where: { id: resume.id, status: "PROCESSING" },
          data: { status: "FAILED" },
        });
        claimedResumeId = null;
        return NextResponse.json(
          { error: "No stored file or extracted text is available for this resume. Please upload it again." },
          { status: 400 },
        );
      }

      const keyIdentity = parseResumeObjectKey(resume.fileUrl);
      if (!keyIdentity || keyIdentity.studentProfileId !== user.studentProfileId || keyIdentity.resumeId !== resume.id) {
        await prisma.resume.updateMany({
          where: { id: resume.id, status: "PROCESSING" },
          data: { status: "FAILED" },
        });
        claimedResumeId = null;
        return NextResponse.json({ error: "Stored resume object key could not be verified." }, { status: 403 });
      }

      try {
        const object = await uploadsStorage.send(new GetObjectCommand({
          Bucket: UPLOADS_BUCKET,
          Key: resume.fileUrl,
        }));
        if (object.ContentLength !== undefined && object.ContentLength > MAX_RESUME_FILE_BYTES) {
          throw new ResumeExtractionError("too_large");
        }
        if (!object.Body) throw new Error("Stored resume object has no body");
        const bytes = Buffer.from(await object.Body.transformToByteArray());
        if (resume.fileSize !== null && bytes.length !== resume.fileSize) {
          throw new ResumeExtractionError("size_mismatch");
        }
        const extracted = await extractResumeText(resume.fileName, bytes);
        if (extracted.fileType !== resume.fileType) {
          throw new ResumeExtractionError("unsupported");
        }
        extractedText = extracted.extractedText;
      } catch (extractError) {
        if (extractError instanceof ResumeExtractionError) {
          await prisma.resume.updateMany({
            where: { id: resume.id, status: "PROCESSING" },
            data: { status: "FAILED" },
          });
          claimedResumeId = null;
          return NextResponse.json(
            { error: getResumeExtractionErrorMessage(extractError.code) },
            { status: 422 },
          );
        }
        console.error(JSON.stringify({
          event: "resume_reextract_storage_failed",
          correlationId,
          resumeId: resume.id,
          error: extractError instanceof Error ? extractError.message : "Unknown error",
        }));
        await prisma.resume.updateMany({
          where: { id: resume.id, status: "PROCESSING" },
          data: { status: "FAILED" },
        });
        claimedResumeId = null;
        return NextResponse.json(
          { error: "Unable to retrieve your stored resume right now. Please try again." },
          { status: 503 },
        );
      }
    }

    const [canonicalSkills, targetRole, studentContext] = await Promise.all([
      loadCanonicalSkillCatalog(),
      nextTargetCareerId ? loadCanonicalRole(nextTargetCareerId) : Promise.resolve(null),
      loadStudentResumeContext(user.studentProfileId),
    ]);

    const analysisMode = targetRole && targetRole.requiredSkills.length > 0 ? "TARGET_ROLE" : "GENERAL";
    const persistedPayload = buildPersistedResumeAnalysis(
      extractedText,
      targetRole?.requiredSkills ?? [],
      canonicalSkills.map((skill) => skill.name),
      analysisMode,
    );

    const [analysis] = await prisma.$transaction([
      prisma.resumeAnalysis.upsert({
        where: { resumeId: resume.id },
        create: {
          resumeId: resume.id,
          ...persistedPayload,
        },
        update: {
          ...persistedPayload,
        },
        select: RESUME_ANALYSIS_SELECT,
      }),
      prisma.resume.update({
        where: { id: resume.id },
        data: {
          status: "ANALYZED",
          extractedText,
          targetCareerId: nextTargetCareerId,
        },
        select: { id: true },
      }),
    ]);
    claimedResumeId = null;

    const normalizedAnalysis = normalizePersistedAnalysis(analysis);
    const detailedAnalysis = analyzeResumeDetailed({
      extractedText,
      persistedAnalysis: normalizedAnalysis,
      targetRole,
      canonicalSkills,
      studentContext,
      mode: analysisMode,
    });

    return NextResponse.json(
      {
        analysis: normalizedAnalysis,
        detailedAnalysis,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (claimedResumeId) {
      await prisma.resume.updateMany({
        where: { id: claimedResumeId, status: "PROCESSING" },
        data: { status: "FAILED" },
      }).catch(() => undefined);
    }
    console.error(JSON.stringify({
      event: "resume_analyze_error",
      correlationId,
      error: error instanceof Error ? error.message : "Unknown error",
    }));
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
