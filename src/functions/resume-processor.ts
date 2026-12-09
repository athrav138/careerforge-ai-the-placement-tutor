import { randomUUID } from "node:crypto";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { attachDatabasePool } from "@neon/functions";
import { parseTriggerDelivery } from "@neon/functions/triggers";
import { Pool, type PoolClient } from "pg";
import { extractResumeText, ResumeExtractionError } from "../lib/resume-extraction";
import { scoreResumeText } from "../lib/resume-analysis";
import { MAX_RESUME_FILE_BYTES } from "../lib/resume-constants";
import { parseResumeObjectKey } from "../lib/resume-object-key";
import { UPLOADS_BUCKET } from "../lib/uploads-storage";

type ResumeRow = {
  id: string;
  studentProfileId: string;
  fileName: string;
  fileType: string;
  fileSize: number | null;
  targetCareerId: string | null;
};

type ClaimResult =
  | { kind: "claimed"; resume: ResumeRow }
  | { kind: "missing" }
  | { kind: "complete" }
  | { kind: "busy" };

type ProcessObject = (bucketName: string, objectKey: string) => Promise<Response>;

const storage = new S3Client({ forcePathStyle: true });
let pool: Pool | undefined;

function getPool(): Pool {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is required");
    pool = new Pool({ connectionString, max: 5 });
    attachDatabasePool(pool);
  }
  return pool;
}

async function claimResume(
  resumeId: string,
  studentProfileId: string,
  fileName: string,
  objectKey: string,
): Promise<ClaimResult> {
  const database = getPool();
  const claimed = await database.query<ResumeRow>(
    `UPDATE "Resume"
     SET "status" = 'PROCESSING', "updatedAt" = NOW()
     WHERE "id" = $1
       AND "studentProfileId" = $2
       AND "fileName" = $3
       AND "fileUrl" = $4
       AND (
         "status" IN ('PENDING', 'FAILED')
         OR ("status" = 'PROCESSING' AND "updatedAt" < NOW() - INTERVAL '16 minutes')
       )
     RETURNING "id", "studentProfileId", "fileName", "fileType", "fileSize", "targetCareerId"`,
    [resumeId, studentProfileId, fileName, objectKey],
  );

  if (claimed.rows[0]) return { kind: "claimed", resume: claimed.rows[0] };

  const existing = await database.query<{ status: string }>(
    `SELECT "status"
     FROM "Resume"
     WHERE "id" = $1 AND "studentProfileId" = $2 AND "fileUrl" = $3`,
    [resumeId, studentProfileId, objectKey],
  );
  const status = existing.rows[0]?.status;
  if (!status) return { kind: "missing" };
  if (status === "UPLOADED" || status === "ANALYZED") return { kind: "complete" };
  return { kind: "busy" };
}

async function loadSkills(careerRoleId: string): Promise<{ required: string[]; available: string[] }> {
  const database = getPool();
  const [required, available] = await Promise.all([
    database.query<{ name: string }>(
      `SELECT skill."name"
       FROM "_CareerRoleRequiredSkills" AS relation
       JOIN "Skill" AS skill ON skill."id" = relation."B"
       WHERE relation."A" = $1
       ORDER BY skill."name"`,
      [careerRoleId],
    ),
    database.query<{ name: string }>(`SELECT "name" FROM "Skill" ORDER BY "name"`),
  ]);
  return {
    required: required.rows.map((row) => row.name),
    available: available.rows.map((row) => row.name),
  };
}

async function completeResume(
  resumeId: string,
  objectKey: string,
  extractedText: string,
  status: "UPLOADED" | "ANALYZED",
  analysis: ReturnType<typeof scoreResumeText> | null,
): Promise<boolean> {
  const client: PoolClient = await getPool().connect();
  try {
    await client.query("BEGIN");
    const updated = await client.query(
      `UPDATE "Resume"
       SET "extractedText" = $3, "status" = $4, "updatedAt" = NOW()
       WHERE "id" = $1 AND "fileUrl" = $2 AND "status" = 'PROCESSING'
       RETURNING "id"`,
      [resumeId, objectKey, extractedText, status],
    );
    if (updated.rowCount !== 1) {
      await client.query("ROLLBACK");
      return false;
    }

    if (analysis) {
      await client.query(
        `INSERT INTO "ResumeAnalysis" (
           "id", "resumeId", "atsScore", "matchedSkills", "missingSkills",
           "detectedSkills", "keywords", "recommendations", "sectionScore",
           "createdAt", "updatedAt"
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())
         ON CONFLICT ("resumeId") DO UPDATE SET
           "atsScore" = EXCLUDED."atsScore",
           "matchedSkills" = EXCLUDED."matchedSkills",
           "missingSkills" = EXCLUDED."missingSkills",
           "detectedSkills" = EXCLUDED."detectedSkills",
           "keywords" = EXCLUDED."keywords",
           "recommendations" = EXCLUDED."recommendations",
           "sectionScore" = EXCLUDED."sectionScore",
           "updatedAt" = NOW()`,
        [
          randomUUID(),
          resumeId,
          analysis.atsScore,
          analysis.matchedSkills,
          analysis.missingSkills,
          analysis.detectedSkills,
          analysis.keywords,
          analysis.recommendations,
          analysis.sectionScore,
        ],
      );
    }

    await client.query("COMMIT");
    return true;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function markResumeFailed(resumeId: string, objectKey: string): Promise<void> {
  await getPool().query(
    `UPDATE "Resume"
     SET "status" = 'FAILED', "updatedAt" = NOW()
     WHERE "id" = $1 AND "fileUrl" = $2 AND "status" = 'PROCESSING'`,
    [resumeId, objectKey],
  );
}

function ignored(reason: string): Response {
  return Response.json({ ignored: true, reason });
}

function getHttpStatusCode(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("$metadata" in error)) return undefined;
  const metadata = error.$metadata;
  if (
    typeof metadata !== "object"
    || metadata === null
    || !("httpStatusCode" in metadata)
    || typeof metadata.httpStatusCode !== "number"
  ) {
    return undefined;
  }
  return metadata.httpStatusCode;
}

async function processResumeObject(bucketName: string, objectKey: string): Promise<Response> {
  if (bucketName !== UPLOADS_BUCKET) return ignored("unexpected_bucket");
  const identity = parseResumeObjectKey(objectKey);
  if (!identity) return ignored("invalid_object_key");

  let claimed: ClaimResult;
  try {
    claimed = await claimResume(
      identity.resumeId,
      identity.studentProfileId,
      identity.fileName,
      objectKey,
    );
  } catch (error) {
    console.error("Unable to claim resume for processing:", error);
    return new Response("Resume processing is temporarily unavailable.", {
      status: 503,
      headers: { "Retry-After": "60" },
    });
  }

  if (claimed.kind === "missing") {
    console.warn("Ignoring resume upload without a matching record.");
    return ignored("resume_not_found");
  }
  if (claimed.kind === "complete") return Response.json({ duplicate: true });
  if (claimed.kind === "busy") {
    return new Response("Resume processing is already in progress.", {
      status: 503,
      headers: { "Retry-After": "60" },
    });
  }

  const { resume } = claimed;
  try {
    const object = await storage.send(new GetObjectCommand({
      Bucket: UPLOADS_BUCKET,
      Key: objectKey,
    }));
    if (object.ContentLength !== undefined && object.ContentLength > MAX_RESUME_FILE_BYTES) {
      throw new ResumeExtractionError("too_large");
    }
    if (!object.Body) throw new Error("Stored resume object has no body");

    const bytes = Buffer.from(await object.Body.transformToByteArray());
    if (
      bytes.length > MAX_RESUME_FILE_BYTES
      || (resume.fileSize !== null && bytes.length !== resume.fileSize)
    ) {
      throw new ResumeExtractionError(bytes.length > MAX_RESUME_FILE_BYTES ? "too_large" : "size_mismatch");
    }

    const extracted = await extractResumeText(resume.fileName, bytes);
    if (extracted.fileType !== resume.fileType) {
      throw new ResumeExtractionError("unsupported");
    }

    let analysis: ReturnType<typeof scoreResumeText> | null = null;
    let status: "UPLOADED" | "ANALYZED" = "UPLOADED";
    if (resume.targetCareerId) {
      const skills = await loadSkills(resume.targetCareerId);
      analysis = scoreResumeText(extracted.extractedText, skills.required, skills.available);
      status = "ANALYZED";
    }

    const saved = await completeResume(
      resume.id,
      objectKey,
      extracted.extractedText,
      status,
      analysis,
    );
    if (!saved) return ignored("resume_changed_during_processing");
    return Response.json({ processed: true, status });
  } catch (error) {
    console.error("Resume processing failed:", {
      resumeId: resume.id,
      error: error instanceof Error ? error.message : "Unknown error",
    });

    try {
      await markResumeFailed(resume.id, objectKey);
    } catch (statusError) {
      console.error("Unable to record resume processing failure:", statusError);
    }

    if (error instanceof ResumeExtractionError) {
      return Response.json({ processed: false, status: "FAILED" });
    }

    if (getHttpStatusCode(error) === 404) {
      return Response.json({ processed: false, status: "FAILED" });
    }

    return new Response("Resume processing is temporarily unavailable.", {
      status: 503,
      headers: { "Retry-After": "60" },
    });
  }
}

export function createResumeProcessor(processObject: ProcessObject) {
  return {
    async fetch(request: Request): Promise<Response> {
      if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });

      const parsed = await parseTriggerDelivery(request);
      if (parsed.ok === false) {
        const status = parsed.error === "invalid_body" ? 400 : 401;
        return new Response(parsed.error, { status });
      }
      if (parsed.invocation.type !== "storage_object_created") {
        return new Response("Unsupported trigger type", { status: 400 });
      }

      return processObject(
        parsed.invocation.data.bucketName,
        parsed.invocation.data.objectKey,
      );
    },
  };
}

export default createResumeProcessor(processResumeObject);
