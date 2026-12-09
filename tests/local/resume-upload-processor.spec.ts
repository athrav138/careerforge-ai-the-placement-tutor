import { expect, test } from "@playwright/test";
import { createResumeProcessor } from "@/functions/resume-processor";
import { scoreResumeText } from "@/lib/resume-analysis";
import { createResumeObjectKey, parseResumeObjectKey } from "@/lib/resume-object-key";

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
