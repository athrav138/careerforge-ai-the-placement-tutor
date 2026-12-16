import { expect, test } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..", "..");
const migrations = join(root, "prisma", "migrations");
const original = readFileSync(join(migrations, "20260809173538_init", "migration.sql"), "utf8");
const phaseFour = readFileSync(join(migrations, "20260926150140_phase4_assessment_engine", "migration.sql"), "utf8");
const schema = readFileSync(join(root, "prisma", "schema.prisma"), "utf8");
const forwardPlan = readFileSync(join(root, "docs", "RESUME_ANALYSIS_FORWARD_MIGRATION_PLAN.md"), "utf8");
const proposedSql = forwardPlan.match(/```sql\r?\n([\s\S]*?)```/)?.[1] ?? "";
const model = schema.match(/model ResumeAnalysis \{[\s\S]*?\n\}/)?.[0] ?? "";

test("initial ResumeAnalysis records are linked to one resume with cascading deletion", () => {
  expect(original).toContain('"resumeId" TEXT NOT NULL');
  expect(original).toContain('CREATE UNIQUE INDEX "ResumeAnalysis_resumeId_key" ON "ResumeAnalysis"("resumeId")');
  expect(original).toMatch(/FOREIGN KEY \("resumeId"\) REFERENCES "Resume"\("id"\) ON DELETE CASCADE ON UPDATE CASCADE/);
});

test("Phase 4 original migration drops legacy columns as applied to production", () => {
  for (const field of ["contentScore", "feedback", "keywordScore", "overallScore", "readabilityScore", "skillsScore", "structureScore"]) {
    expect(phaseFour).toContain(`DROP COLUMN "${field}"`);
  }
  expect(phaseFour).toMatch(/ADD COLUMN\s+"sectionScore" INTEGER NOT NULL/);
  expect(phaseFour).toMatch(/ADD COLUMN\s+"updatedAt" TIMESTAMP\(3\) NOT NULL/);
});

test("Phase 4 compatibility migration reconciles schema to match Prisma", () => {
  const compatibility = readFileSync(join(migrations, "20261205151000_resume_analysis_legacy_compatibility", "migration.sql"), "utf8");
  expect(compatibility).toContain('ALTER COLUMN "sectionScore" DROP NOT NULL');
  expect(compatibility).toContain('ALTER COLUMN "matchedSkills" SET NOT NULL');
  expect(compatibility).toContain('ALTER COLUMN "missingSkills" SET NOT NULL');
  expect(compatibility).toContain('ALTER COLUMN "detectedSkills" SET NOT NULL');
  expect(compatibility).toContain('ALTER COLUMN "keywords" SET NOT NULL');
  expect(compatibility).toContain('ALTER COLUMN "recommendations" SET NOT NULL');
  expect(compatibility).toMatch(/BEGIN;[\s\S]*COMMIT;\s*$/);
});

test("Phase 4 migration sequence is ordered correctly for fresh and existing databases", () => {
  const directories = readdirSync(migrations, { withFileTypes: true })
    .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  expect(directories.indexOf("20260809173538_init")).toBeLessThan(directories.indexOf("20260926150140_phase4_assessment_engine"));
  expect(directories.indexOf("20260926150140_phase4_assessment_engine")).toBeLessThan(directories.indexOf("20261205151000_resume_analysis_legacy_compatibility"));
  const laterResumeAnalysisChanges = directories
    .filter((name) => name > "20260926150140_phase4_assessment_engine")
    .map((name) => readFileSync(join(migrations, name, "migration.sql"), "utf8"))
    .filter((sql) => /"ResumeAnalysis"/.test(sql));
  expect(laterResumeAnalysisChanges).toEqual([
    readFileSync(join(migrations, "20261205151000_resume_analysis_legacy_compatibility", "migration.sql"), "utf8"),
  ]);
});

test("current ResumeAnalysis API model expects the new representation and has no legacy fallback", () => {
  expect(model).toContain("atsScore");
  expect(model).toContain("sectionScore");
  expect(model).toContain("matchedSkills");
  expect(model).not.toContain("overallScore");
  expect(model).not.toContain("feedback");
  expect(model).not.toContain("contentScore");
});

test("forward migration proposal archives legacy values and does not drop or recreate source tables", () => {
  expect(proposedSql).toContain('CREATE TABLE "ResumeAnalysisLegacyArchive"');
  for (const field of ["overallScore", "atsScore", "contentScore", "structureScore", "skillsScore", "keywordScore", "readabilityScore", "feedback"]) {
    expect(proposedSql).toContain(`"${field}"`);
  }
  expect(proposedSql).toMatch(/REFERENCES "Resume"\("id"\)[\s\S]*ON DELETE CASCADE ON UPDATE CASCADE/);
  expect(proposedSql).not.toMatch(/\bDROP\s+(?:COLUMN|TABLE)\b/i);
  expect(proposedSql).not.toMatch(/\bTRUNCATE\b|\bDELETE\s+FROM\b/i);
  expect(proposedSql).not.toMatch(/CREATE\s+TABLE\s+"(?:Resume|ResumeAnalysis)"/i);
});

test("forward migration proposal validates archived rows and keeps unreconstructable section scores NULL", () => {
  expect(proposedSql).toContain("ResumeAnalysis archive count mismatch");
  expect(proposedSql).toContain("ResumeAnalysis archive payload mismatch");
  expect(proposedSql).toMatch(/ADD COLUMN "sectionScore" INTEGER[,\n]/);
  expect(proposedSql).toMatch(/ADD COLUMN "updatedAt" TIMESTAMP\(3\);/);
  expect(proposedSql).toContain('SET "updatedAt" = "createdAt"');
  expect(proposedSql).not.toMatch(/"sectionScore"\s*=\s*"structureScore"/);
  expect(proposedSql).toMatch(/BEGIN;[\s\S]*COMMIT;\s*$/);
});

test("migration plan explicitly blocks unsupported replay and states database status limits", () => {
  expect(forwardPlan).toContain("not safe for manual replay");
  expect(forwardPlan).toContain("migration history");
  expect(forwardPlan).toContain("live migration status");
  expect(forwardPlan).toContain("not a drop-in fix");
});

test("migration plan classifies fresh, pending-empty, pending-populated, failed, applied, and drifted states", () => {
  for (const state of [
    "Fresh database; migrations not applied",
    "Initial migration applied; Phase 4 pending; `ResumeAnalysis` empty",
    "Initial migration applied; Phase 4 pending; `ResumeAnalysis` populated",
    "Phase 4 failed/in progress",
    "Phase 4 marked applied and schema matches current Prisma model",
    "Ledger says applied but schema differs, or schema is manually ahead of ledger",
  ]) {
    expect(forwardPlan).toContain(state);
  }
  expect(forwardPlan).toContain("A new timestamped migration still cannot run before it");
  expect(forwardPlan).toContain("restore legacy values only from a verified backup/archive");
});

test("migration plan distinguishes completed local PostgreSQL cases from unverified recovery and restore", () => {
  expect(forwardPlan).toContain("full checked-in 24-migration history passed on a disposable PostgreSQL 18.6 database");
  expect(forwardPlan).toContain("one populated-row failure/rollback case on PostgreSQL 18.6");
  expect(forwardPlan).toContain("It did not test restore, the proposed custom recovery SQL");
  expect(forwardPlan).toContain("successful restore/retry procedures");
});
