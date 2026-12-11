import { expect, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { renderPersonalDataExportPdf, sanitizePdfText } from "../../src/lib/pdf-report";
import type { UserExportData } from "../../src/lib/data-export";

const unavailable = { status: "unavailable" as const, reason: "test" };

function baseExport(overrides: Partial<UserExportData> = {}): UserExportData {
  return {
    exportId: "EXP-TEST1234",
    generatedAt: new Date().toISOString(),
    account: { status: "ok", data: { name: "अथर्व सूर्यवंशी", email: "atharva@example.com", createdAt: "2026-01-01T00:00:00.000Z", emailVerified: true } },
    profile: {
      status: "ok",
      data: { college: "Test College", degree: "B.Tech", graduationYear: 2027, cgpa: 8.5, targetCareer: { title: "Software Engineer", domain: "Engineering" } },
    },
    preferences: { mentorTone: "SUPPORTIVE", recommendationFrequency: "WEEKLY", portfolioVisibility: "PRIVATE", writable: true },
    studentSkills: { status: "ok", data: [{ level: "UNASSESSED", yearsOfExperience: null, createdAt: "2026-01-01", skill: { name: "TypeScript", category: "Programming", isTechnical: true } }] },
    skillPerformance: unavailable,
    careerAnalyses: { status: "ok", data: [{ matchPercentage: 82, matchedSkills: ["TypeScript"], missingSkills: ["Rust"], recommendations: [], createdAt: "2026-02-01", careerRole: { title: "SWE", domain: "Engineering" } }] },
    careerRecommendations: unavailable,
    skillGaps: unavailable,
    learningRoadmaps: unavailable,
    resumes: unavailable,
    aptitudeAttempts: unavailable,
    assessmentAttempts: unavailable,
    interviewSessions: unavailable,
    projectRecommendations: unavailable,
    readinessScores: unavailable,
    mentorConversations: unavailable,
    careerActions: unavailable,
    portfolioProjects: unavailable,
    opportunityApplications: unavailable,
    github: { status: "ok", data: null },
    linkedin: { status: "ok", data: null },
    professionalEvidence: unavailable,
    unavailableSections: ["skillPerformance", "skillGaps", "resumes", "aptitudeAttempts", "assessmentAttempts", "interviewSessions", "learningRoadmaps", "projectRecommendations", "readinessScores", "mentorConversations", "careerActions", "professionalEvidence"],
    ...overrides,
  };
}

test.describe("personal data export PDF", () => {
  test("produces a valid PDF document", async () => {
    const bytes = await renderPersonalDataExportPdf(baseExport());
    expect(Buffer.from(bytes.slice(0, 5)).toString("latin1")).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
  });

  test("renders with unicode (Devanagari) names without failing", async () => {
    const bytes = await renderPersonalDataExportPdf(baseExport());
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(0);
  });

  test("still produces a PDF when every section is unavailable", async () => {
    const empty = baseExport({
      account: unavailable,
      profile: unavailable,
      studentSkills: unavailable,
      careerAnalyses: unavailable,
      unavailableSections: ["account", "profile", "studentSkills", "careerAnalyses"],
    });
    const bytes = await renderPersonalDataExportPdf(empty);
    expect(Buffer.from(bytes.slice(0, 5)).toString("latin1")).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
  });

  test("sanitizePdfText preserves latin and Devanagari, drops unsupported glyphs", () => {
    expect(sanitizePdfText("Atharva Suryawanshi")).toBe("Atharva Suryawanshi");
    expect(sanitizePdfText("अथर्व")).toBe("अथर्व");
    expect(sanitizePdfText("café ₹100")).toBe("café ₹100");
    expect(sanitizePdfText("emoji 😀 test")).toBe("emoji ? test");
  });
});
