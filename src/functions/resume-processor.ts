import { randomUUID } from "node:crypto";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { attachDatabasePool } from "@neon/functions";
import { parseTriggerDelivery } from "@neon/functions/triggers";
import { Pool, type PoolClient } from "pg";
import { extractResumeText, ResumeExtractionError } from "../lib/resume-extraction";
import { buildPersistedResumeAnalysis } from "../lib/resume-analysis";
import { MAX_RESUME_FILE_BYTES, STALE_PROCESSING_TIMEOUT_MINUTES } from "../lib/resume-constants";
import { parseResumeObjectKey } from "../lib/resume-object-key";
import { UPLOADS_BUCKET } from "../lib/uploads-storage";

export type ResumeRow = {
  id: string;
  studentProfileId: string;
  fileName: string;
  fileType: string;
  fileSize: number | null;
  targetCareerId: string | null;
};

export type ClaimResult =
  | { kind: "claimed"; resume: ResumeRow }
  | { kind: "missing" }
  | { kind: "complete" }
  | { kind: "busy" };

export type PersistedAnalysisWrite = ReturnType<typeof buildPersistedResumeAnalysis>;

export type ResumeProcessorDeps = {
  claimResume: (
    resumeId: string,
    studentProfileId: string,
    fileName: string,
    objectKey: string,
  ) => Promise<ClaimResult>;
  loadSkills: (careerRoleId: string | null) => Promise<{ required: string[]; available: string[] }>;
  completeResume: (
    resumeId: string,
    objectKey: string,
    extractedText: string,
    status: "UPLOADED" | "ANALYZED",
    analysis: PersistedAnalysisWrite | null,
  ) => Promise<boolean>;
  markResumeFailed: (resumeId: string, objectKey: string) => Promise<void>;
  releaseResumeToPending: (resumeId: string, objectKey: string) => Promise<void>;
  downloadObject: (bucketName: string, objectKey: string) => Promise<{
    contentLength?: number;
    body: Uint8Array | null;
  }>;
  extractText: (fileName: string, bytes: Buffer) => Promise<{ fileType: string; extractedText: string }>;
};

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

function createDefaultDeps(): ResumeProcessorDeps {
  return {
    async claimResume(resumeId, studentProfileId, fileName, objectKey) {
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
             OR ("status" = 'PROCESSING' AND "updatedAt" < NOW() - ($5 || ' minutes')::INTERVAL)
           )
         RETURNING "id", "studentProfileId", "fileName", "fileType", "fileSize", "targetCareerId"`,
        [resumeId, studentProfileId, fileName, objectKey, String(STALE_PROCESSING_TIMEOUT_MINUTES)],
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
    },

    async loadSkills(careerRoleId) {
      const database = getPool();
      const [required, available] = await Promise.all([
        careerRoleId
          ? database.query<{ name: string }>(
              `SELECT skill."name"
               FROM "_CareerRoleRequiredSkills" AS relation
               JOIN "Skill" AS skill ON skill."id" = relation."B"
               WHERE relation."A" = $1
               ORDER BY skill."name"`,
              [careerRoleId],
            )
          : Promise.resolve({ rows: [] as Array<{ name: string }> }),
        database.query<{ name: string }>(`SELECT "name" FROM "Skill" ORDER BY "name"`),
      ]);
      return {
        required: required.rows.map((row) => row.name),
        available: available.rows.map((row) => row.name),
      };
    },

    async completeResume(resumeId, objectKey, extractedText, status, analysis) {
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
               "detectedSkills", "keywords", "recommendations",
               "educationSummary", "experienceSummary", "projectSummary",
               "sectionScore", "createdAt", "updatedAt"
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW(), NOW())
             ON CONFLICT ("resumeId") DO UPDATE SET
               "atsScore" = EXCLUDED."atsScore",
               "matchedSkills" = EXCLUDED."matchedSkills",
               "missingSkills" = EXCLUDED."missingSkills",
               "detectedSkills" = EXCLUDED."detectedSkills",
               "keywords" = EXCLUDED."keywords",
               "recommendations" = EXCLUDED."recommendations",
               "educationSummary" = EXCLUDED."educationSummary",
               "experienceSummary" = EXCLUDED."experienceSummary",
               "projectSummary" = EXCLUDED."projectSummary",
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
              analysis.educationSummary,
              analysis.experienceSummary,
              analysis.projectSummary,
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
    },

    async markResumeFailed(resumeId, objectKey) {
      await getPool().query(
        `UPDATE "Resume"
         SET "status" = 'FAILED', "updatedAt" = NOW()
         WHERE "id" = $1 AND "fileUrl" = $2 AND "status" = 'PROCESSING'`,
        [resumeId, objectKey],
      );
    },

    async releaseResumeToPending(resumeId, objectKey) {
      await getPool().query(
        `UPDATE "Resume"
         SET "status" = 'PENDING', "updatedAt" = NOW()
         WHERE "id" = $1 AND "fileUrl" = $2 AND "status" = 'PROCESSING'`,
        [resumeId, objectKey],
      );
    },

    async downloadObject(bucketName, objectKey) {
      const object = await storage.send(new GetObjectCommand({
        Bucket: bucketName,
        Key: objectKey,
      }));
      const body = object.Body ? await object.Body.transformToByteArray() : null;
      return {
        contentLength: object.ContentLength,
        body,
      };
    },

    extractText: extractResumeText,
  };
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

function isMissingObjectError(error: unknown): boolean {
  if (getHttpStatusCode(error) === 404) return true;
  if (typeof error === "object" && error !== null && "name" in error) {
    return error.name === "NoSuchKey" || error.name === "NotFound";
  }
  return false;
}

export function createResumeObjectProcessor(deps: ResumeProcessorDeps): ProcessObject {
  return async function processResumeObject(bucketName: string, objectKey: string): Promise<Response> {
    const correlationId = randomUUID();
    if (bucketName !== UPLOADS_BUCKET) return ignored("unexpected_bucket");
    const identity = parseResumeObjectKey(objectKey);
    if (!identity) return ignored("invalid_object_key");

    let claimed: ClaimResult;
    try {
      claimed = await deps.claimResume(
        identity.resumeId,
        identity.studentProfileId,
        identity.fileName,
        objectKey,
      );
    } catch (error) {
      console.error(JSON.stringify({
        event: "resume_claim_failed",
        correlationId,
        resumeId: identity.resumeId,
        error: error instanceof Error ? error.message : "Unknown error",
      }));
      return new Response("Resume processing is temporarily unavailable.", {
        status: 503,
        headers: { "Retry-After": "60" },
      });
    }

    if (claimed.kind === "missing") {
      console.warn(JSON.stringify({
        event: "resume_record_missing",
        correlationId,
        resumeId: identity.resumeId,
      }));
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
      const object = await deps.downloadObject(UPLOADS_BUCKET, objectKey);
      if (object.contentLength !== undefined && object.contentLength > MAX_RESUME_FILE_BYTES) {
        throw new ResumeExtractionError("too_large");
      }
      if (!object.body) throw new Error("Stored resume object has no body");

      const bytes = Buffer.from(object.body);
      if (
        bytes.length > MAX_RESUME_FILE_BYTES
        || (resume.fileSize !== null && bytes.length !== resume.fileSize)
      ) {
        throw new ResumeExtractionError(bytes.length > MAX_RESUME_FILE_BYTES ? "too_large" : "size_mismatch");
      }

      const extracted = await deps.extractText(resume.fileName, bytes);
      if (extracted.fileType !== resume.fileType) {
        throw new ResumeExtractionError("unsupported");
      }

      const skills = await deps.loadSkills(resume.targetCareerId);
      const analysisMode = resume.targetCareerId && skills.required.length > 0 ? "TARGET_ROLE" : "GENERAL";
      const analysis = buildPersistedResumeAnalysis(
        extracted.extractedText,
        skills.required,
        skills.available,
        analysisMode,
      );
      const status: "ANALYZED" = "ANALYZED";

      const saved = await deps.completeResume(
        resume.id,
        objectKey,
        extracted.extractedText,
        status,
        analysis,
      );
      if (!saved) return ignored("resume_changed_during_processing");
      return Response.json({ processed: true, status, mode: analysisMode });
    } catch (error) {
      const terminal = error instanceof ResumeExtractionError || isMissingObjectError(error);
      console.error(JSON.stringify({
        event: terminal ? "resume_processing_terminal_failure" : "resume_processing_transient_failure",
        correlationId,
        resumeId: resume.id,
        code: error instanceof ResumeExtractionError ? error.code : isMissingObjectError(error) ? "missing_object" : "transient_error",
      }));

      if (terminal) {
        try {
          await deps.markResumeFailed(resume.id, objectKey);
        } catch (statusError) {
          console.error(JSON.stringify({
            event: "resume_mark_failed_error",
            correlationId,
            resumeId: resume.id,
            error: statusError instanceof Error ? statusError.message : "Unknown error",
          }));
        }
        return Response.json({
          processed: false,
          status: "FAILED",
          code: error instanceof ResumeExtractionError ? error.code : "missing_object",
        });
      }

      // Keep transient Neon/storage outages retryable rather than locking into FAILED.
      try {
        await deps.releaseResumeToPending(resume.id, objectKey);
      } catch (releaseError) {
        console.error(JSON.stringify({
          event: "resume_release_claim_error",
          correlationId,
          resumeId: resume.id,
          error: releaseError instanceof Error ? releaseError.message : "Unknown error",
        }));
      }

      return new Response("Resume processing is temporarily unavailable.", {
        status: 503,
        headers: { "Retry-After": "60" },
      });
    }
  };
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

export default createResumeProcessor(createResumeObjectProcessor(createDefaultDeps()));
