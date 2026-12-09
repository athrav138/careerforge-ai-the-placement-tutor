import { deflateRawSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import {
  createResumeObjectProcessor,
  createResumeProcessor,
  type ResumeProcessorDeps,
  type ResumeRow,
} from "@/functions/resume-processor";
import { ResumeExtractionError } from "@/lib/resume-extraction";
import { scoreResumeText } from "@/lib/resume-analysis";
import { createResumeObjectKey, parseResumeObjectKey } from "@/lib/resume-object-key";

function makeDocxBuffer(text: string): Buffer {
  const xml = `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`;
  const content = Buffer.from(xml, "utf8");
  const name = Buffer.from("word/document.xml", "utf8");
  const compressed = deflateRawSync(content);

  let crc = 0xffffffff;
  for (const byte of content) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
  }
  crc = (crc ^ 0xffffffff) >>> 0;

  const local = Buffer.alloc(30 + name.length);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(compressed.length, 18);
  local.writeUInt32LE(content.length, 22);
  local.writeUInt16LE(name.length, 26);
  name.copy(local, 30);

  const central = Buffer.alloc(46 + name.length);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0x0800, 8);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(compressed.length, 20);
  central.writeUInt32LE(content.length, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt32LE(0, 42);
  name.copy(central, 46);

  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(local.length + compressed.length, 16);

  return Buffer.concat([local, compressed, central, end]);
}

function makeDeps(overrides: Partial<ResumeProcessorDeps> = {}): ResumeProcessorDeps & {
  calls: {
    completed: Array<{ resumeId: string; status: string; sectionScore: number | undefined }>;
    failed: string[];
    released: string[];
  };
} {
  const calls = {
    completed: [] as Array<{ resumeId: string; status: string; sectionScore: number | undefined }>,
    failed: [] as string[],
    released: [] as string[],
  };
  const defaultRow: ResumeRow = {
    id: "resume_456",
    studentProfileId: "student_123",
    fileName: "resume.docx",
    fileType: "DOCX",
    fileSize: null,
    targetCareerId: "role_1",
  };

  return {
    calls,
    claimResume: async () => ({ kind: "claimed", resume: defaultRow }),
    loadSkills: async (careerRoleId) => ({
      required: careerRoleId ? ["TypeScript", "SQL"] : [],
      available: ["TypeScript", "SQL", "React", "Docker"],
    }),
    completeResume: async (resumeId, _key, _text, status, analysis) => {
      calls.completed.push({ resumeId, status, sectionScore: analysis?.sectionScore });
      return true;
    },
    markResumeFailed: async (resumeId) => {
      calls.failed.push(resumeId);
    },
    releaseResumeToPending: async (resumeId) => {
      calls.released.push(resumeId);
    },
    downloadObject: async () => {
      const bytes = makeDocxBuffer("Education Experience Projects Skills Summary TypeScript SQL");
      return { contentLength: bytes.length, body: bytes };
    },
    extractText: async (fileName, bytes) => {
      const { extractResumeText } = await import("@/lib/resume-extraction");
      return extractResumeText(fileName, bytes);
    },
    ...overrides,
  };
}

test("resume object keys retain owner and resume identity without accepting traversal", () => {
  const key = createResumeObjectKey("student_123", "resume_456", "resume.pdf");

  expect(parseResumeObjectKey(key)).toEqual({
    studentProfileId: "student_123",
    resumeId: "resume_456",
    fileName: "resume.pdf",
  });
  expect(parseResumeObjectKey("resumes/student_123/../resume.pdf")).toBeNull();
  expect(parseResumeObjectKey("other/student_123/resume_456/resume.pdf")).toBeNull();
});

test("shared resume scoring preserves the current ATS weighting and recommendations", () => {
  const result = scoreResumeText(
    "Education Experience Projects Skills Summary TypeScript SQL",
    ["TypeScript", "SQL", "Go"],
    ["TypeScript", "SQL", "Go", "React"],
  );

  expect(result).toEqual({
    atsScore: 80,
    matchedSkills: ["TypeScript", "SQL"],
    missingSkills: ["Go"],
    detectedSkills: ["TypeScript", "SQL"],
    keywords: ["TypeScript", "SQL"],
    recommendations: ["Add the following critical skills if you possess them: Go."],
    sectionScore: 100,
  });
});

test("resume processor accepts verified storage deliveries and rejects missing provenance", async () => {
  const processObject = async (bucketName: string, objectKey: string) =>
    Response.json({ bucketName, objectKey }, { status: 202 });
  const processor = createResumeProcessor(processObject);
  const invocationId = "local-resume-upload-test";
  const body = JSON.stringify({
    version: 1,
    invocation_id: invocationId,
    trigger: { type: "storage_object_created", id: "trigger-test", name: "resume-upload-created" },
    data: { bucket_name: "uploads", object_key: "resumes/student_123/resume_456/resume.pdf" },
  });

  const accepted = await processor.fetch(new Request("https://function.test/", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-neon-trigger-invocation-id": invocationId,
    },
    body,
  }));
  expect(accepted.status).toBe(202);
  await expect(accepted.json()).resolves.toEqual({
    bucketName: "uploads",
    objectKey: "resumes/student_123/resume_456/resume.pdf",
  });

  const rejected = await processor.fetch(new Request("https://function.test/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  }));
  expect(rejected.status).toBe(401);
});

test("processor rejects unexpected buckets, invalid prefixes, missing resumes, duplicates, and concurrent claims", async () => {
  const deps = makeDeps();
  const processObject = createResumeObjectProcessor(deps);

  const badBucket = await processObject("public-assets", "resumes/student_123/resume_456/resume.docx");
  await expect(badBucket.json()).resolves.toEqual({ ignored: true, reason: "unexpected_bucket" });

  const badKey = await processObject("uploads", "other/student_123/resume_456/resume.docx");
  await expect(badKey.json()).resolves.toEqual({ ignored: true, reason: "invalid_object_key" });

  const missing = await createResumeObjectProcessor(
    makeDeps({ claimResume: async () => ({ kind: "missing" }) }),
  )("uploads", "resumes/student_123/resume_456/resume.docx");
  await expect(missing.json()).resolves.toEqual({ ignored: true, reason: "resume_not_found" });

  const duplicate = await createResumeObjectProcessor(
    makeDeps({ claimResume: async () => ({ kind: "complete" }) }),
  )("uploads", "resumes/student_123/resume_456/resume.docx");
  await expect(duplicate.json()).resolves.toEqual({ duplicate: true });

  const busy = await createResumeObjectProcessor(
    makeDeps({ claimResume: async () => ({ kind: "busy" }) }),
  )("uploads", "resumes/student_123/resume_456/resume.docx");
  expect(busy.status).toBe(503);
  expect(busy.headers.get("Retry-After")).toBe("60");
});

test("processor completes DOCX and General ATS (null targetCareerId) with non-null sectionScore", async () => {
  const targetDeps = makeDeps();
  const targetRes = await createResumeObjectProcessor(targetDeps)(
    "uploads",
    "resumes/student_123/resume_456/resume.docx",
  );
  expect(targetRes.status).toBe(200);
  await expect(targetRes.json()).resolves.toEqual({ processed: true, status: "ANALYZED", mode: "TARGET_ROLE" });
  expect(targetDeps.calls.completed[0]).toEqual({ resumeId: "resume_456", status: "ANALYZED", sectionScore: 100 });

  const generalDeps = makeDeps({
    claimResume: async () => ({
      kind: "claimed",
      resume: {
        id: "resume_gen",
        studentProfileId: "student_123",
        fileName: "resume.docx",
        fileType: "DOCX",
        fileSize: null,
        targetCareerId: null,
      },
    }),
  });
  const generalRes = await createResumeObjectProcessor(generalDeps)(
    "uploads",
    "resumes/student_123/resume_gen/resume.docx",
  );
  expect(generalRes.status).toBe(200);
  await expect(generalRes.json()).resolves.toEqual({ processed: true, status: "ANALYZED", mode: "GENERAL" });
  expect(generalDeps.calls.completed[0]?.sectionScore).toBe(100);
});

test("processor keeps transient storage/DB outages retryable and marks terminal extraction/404 errors FAILED", async () => {
  const transientStorageDeps = makeDeps({
    downloadObject: async () => {
      throw Object.assign(new Error("S3 temporary outage"), { $metadata: { httpStatusCode: 503 } });
    },
  });
  const transientRes = await createResumeObjectProcessor(transientStorageDeps)(
    "uploads",
    "resumes/student_123/resume_456/resume.docx",
  );
  expect(transientRes.status).toBe(503);
  expect(transientStorageDeps.calls.failed).toEqual([]);
  expect(transientStorageDeps.calls.released).toEqual(["resume_456"]);

  const transientDbDeps = makeDeps({
    loadSkills: async () => {
      throw new Error("Connection terminated unexpectedly");
    },
  });
  const dbOutageRes = await createResumeObjectProcessor(transientDbDeps)(
    "uploads",
    "resumes/student_123/resume_456/resume.docx",
  );
  expect(dbOutageRes.status).toBe(503);
  expect(transientDbDeps.calls.failed).toEqual([]);
  expect(transientDbDeps.calls.released).toEqual(["resume_456"]);

  const terminalExtractionDeps = makeDeps({
    extractText: async () => {
      throw new ResumeExtractionError("scanned_pdf");
    },
  });
  const terminalRes = await createResumeObjectProcessor(terminalExtractionDeps)(
    "uploads",
    "resumes/student_123/resume_456/resume.docx",
  );
  expect(terminalRes.status).toBe(200);
  await expect(terminalRes.json()).resolves.toEqual({ processed: false, status: "FAILED", code: "scanned_pdf" });
  expect(terminalExtractionDeps.calls.failed).toEqual(["resume_456"]);
  expect(terminalExtractionDeps.calls.released).toEqual([]);

  const missingObjectDeps = makeDeps({
    downloadObject: async () => {
      throw Object.assign(new Error("Not found"), { name: "NoSuchKey", $metadata: { httpStatusCode: 404 } });
    },
  });
  const missingObjRes = await createResumeObjectProcessor(missingObjectDeps)(
    "uploads",
    "resumes/student_123/resume_456/resume.docx",
  );
  await expect(missingObjRes.json()).resolves.toEqual({ processed: false, status: "FAILED", code: "missing_object" });
  expect(missingObjectDeps.calls.failed).toEqual(["resume_456"]);
});

test("processor ignores delayed completion if resume was deleted during processing", async () => {
  const deps = makeDeps({
    completeResume: async () => false,
  });
  const response = await createResumeObjectProcessor(deps)(
    "uploads",
    "resumes/student_123/resume_456/resume.docx",
  );
  await expect(response.json()).resolves.toEqual({
    ignored: true,
    reason: "resume_changed_during_processing",
  });
});
