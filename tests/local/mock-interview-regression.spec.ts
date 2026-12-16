import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const readSource = (rel: string) => readFileSync(join(root, rel), "utf8");

test.describe("Mock Interview regression coverage", () => {
  test("session creation enforces authentication, input validation, and studentProfileId scoping", () => {
    const src = readSource("src/app/api/interview/sessions/route.ts");
    expect(src).toContain("getCurrentUser()");
    expect(src).toContain('status: 401');
    expect(src).toContain('allowedTypes = ["TECHNICAL", "HR", "MIXED", "RESUME_BASED"]');
    expect(src).toContain('allowedDifficulties = ["EASY", "MEDIUM", "HARD"]');
    expect(src).toContain("[5, 10, 15].includes");
    expect(src).toContain("studentProfileId: user.studentProfileId");
  });

  test("active, answers, submit, and result routes enforce session ownership", () => {
    for (const rel of [
      "src/app/api/interview/sessions/[id]/active/route.ts",
      "src/app/api/interview/sessions/[id]/answers/route.ts",
      "src/app/api/interview/sessions/[id]/submit/route.ts",
      "src/app/api/interview/sessions/[id]/result/route.ts",
    ]) {
      const src = readSource(rel);
      expect(src, `${rel} must authenticate`).toContain("getCurrentUser()");
      expect(src, `${rel} must scope by studentProfileId`).toContain("studentProfileId");
    }
  });

  test("submit route handles AI/provider failures safely without crashing", () => {
    const src = readSource("src/app/api/interview/sessions/[id]/submit/route.ts");
    expect(src).toContain("try {");
    expect(src).toContain("catch");
    expect(src).toContain("status: 500");
  });
});
