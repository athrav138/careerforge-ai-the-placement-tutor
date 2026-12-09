import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getSafeErrorDetails } from "../../src/lib/aptitude-submit-diagnostics";

const root = join(__dirname, "..", "..");
const route = readFileSync(join(root, "src/app/api/aptitude/attempts/[id]/submit/route.ts"), "utf8");

test("aptitude submit diagnostics redact credentials, URLs, answers, and student email", () => {
  const error = Object.assign(
    new Error('Failure for student@example.com selectedAnswer="secret-answer" password=secret-pass https://internal.example/path?token=abc'),
    {
      errorCode: "P2002",
      meta: {
        target: "studentProfileId",
        databaseUrl: "postgresql://user:password@host/db",
        email: "student@example.com",
        selectedAnswer: "secret-answer",
      },
    },
  );
  error.stack = `${error.name}: ${error.message}\n    at submit (D:\\app\\src\\app\\api\\aptitude\\route.ts:10:2)\n    at prisma (D:\\app\\node_modules\\@prisma\\client\\index.js:1:1)`;

  const details = getSafeErrorDetails(error, "attempt_lookup");
  const serialized = JSON.stringify(details);
  for (const sensitiveValue of [
    "student@example.com", "secret-answer", "secret-pass", "postgresql://user:password@host/db", "token=abc",
  ]) {
    expect(serialized).not.toContain(sensitiveValue);
  }
  expect(details.prismaCode).toBe("P2002");
  expect(details.message).toBe("Prisma operation failed (P2002).");
  expect(details.prismaMeta).toEqual({ target: "studentProfileId" });
  expect(details.firstApplicationFrame).toContain("src\\app\\api\\aptitude\\route.ts");
});

test("unknown exceptions log a controlled stage summary instead of the raw message", () => {
  const details = getSafeErrorDetails(
    new Error("Student Jane Doe selectedAnswer=private-response"),
    "answer_scoring",
  );
  expect(details.message).toBe("Request failed during answer_scoring.");
  expect(details.message).not.toContain("Jane Doe");
  expect(details.message).not.toContain("private-response");
});

test("aptitude submit uses one request ID for its failure log, response body, and header", () => {
  expect(route).toContain("const requestId = randomUUID();");
  expect(route).toMatch(/event: "aptitude_assessment_submit_failed",\s+requestId,/);
  expect(route).toContain('{ error: "Failed to submit assessment.", requestId }');
  expect(route).toContain('headers: { "x-request-id": requestId }');
});

test("aptitude submit failure stages identify the transaction and individual data operations", () => {
  expect(route).toContain('stage = "transaction_begin";');
  expect(route).toContain('stage = "transaction_commit";');
  const assessmentHelpers = readFileSync(join(root, "src/lib/aptitude-assessments.ts"), "utf8");
  expect(assessmentHelpers).toContain('onStage?.("attempt_row_lock")');
  expect(assessmentHelpers).toContain('onStage?.("attempt_lookup")');
  expect(assessmentHelpers).toContain('onStage?.("answer_scoring")');
  expect(assessmentHelpers).toContain('onStage?.("answer_result_persistence")');
  expect(assessmentHelpers).toContain('onStage?.("attempt_result_persistence")');
});
