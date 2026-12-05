import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..", "..");
const migration = (name: string) => readFileSync(join(root, "prisma", "migrations", name, "migration.sql"), "utf8");
const assessment = migration("20260926150140_phase4_assessment_engine");
const knowledgeBase = migration("20261203120000_career_intelligence_knowledge_base");
const cleanup = migration("20261205120000_remove_unlisted_job_and_notification_modules");
const indexes = migration("20261205130000_add_student_query_indexes");
const relationRepair = migration("20261205150000_reconcile_learning_resource_skill_relation");
const resumeRepair = migration("20261205151000_resume_analysis_legacy_compatibility");
const design = readFileSync(join(root, "docs", "MIGRATION_REMEDIATION_DESIGN.md"), "utf8");
const preflight = readFileSync(join(root, "scripts", "migration-preflight.mjs"), "utf8");
const schema = readFileSync(join(root, "prisma", "schema.prisma"), "utf8");
const historyStrategy = readFileSync(join(root, "docs", "MIGRATION_HISTORY_COMPATIBILITY_STRATEGY.md"), "utf8");

test("Phase 4 preserves legacy ResumeAnalysis values and leaves the new section score nullable", () => {
  for (const field of ["overallScore", "contentScore", "structureScore", "skillsScore", "keywordScore", "readabilityScore", "feedback"]) {
    expect(assessment).not.toContain(`DROP COLUMN "${field}"`);
  }
  expect(assessment).toMatch(/ADD COLUMN\s+"sectionScore" INTEGER([,;]|\s)/);
  expect(assessment).toContain('SET "updatedAt" = "createdAt"');
  expect(assessment).toMatch(/BEGIN;[\s\S]*COMMIT;\s*$/);
  expect(historyStrategy).toContain("Never map `structureScore` or `overallScore` into `sectionScore`");
  expect(historyStrategy).toContain("`sectionScore` remains `NULL` until");
});

test("KB relation table mismatch has a forward copy-and-verify plan", () => {
  expect(knowledgeBase).toContain('CREATE TABLE "_LearningResourceSkills"');
  expect(design).toContain('`_LearningResourceToSkill`');
  expect(design).toContain("Copies all `(A, B)` pairs");
  expect(design).toContain("Drops `_LearningResourceSkills` only after successful reconciliation");
});

test("removed-module archive conflicts are not treated as harmless duplicates", () => {
  expect(cleanup).toContain("to_jsonb(s) IS DISTINCT FROM to_jsonb(a)");
  expect(cleanup).toContain("Archive payload conflict");
  expect(cleanup).toContain("LOCK TABLE");
  expect(cleanup).toContain("Archive reconciliation failed");
  expect(cleanup).toMatch(/ON CONFLICT\s*\("id"\)\s*DO NOTHING/i);
  expect(cleanup.indexOf("Archive payload conflict")).toBeLessThan(cleanup.indexOf('DROP TABLE "JobApplication"'));
  expect(design).toContain("Any same-ID payload mismatch is a **hard stop**");
  expect(design).toContain("complete row payloads");
});

test("index recovery requires verified definitions and explicit failed-migration recovery", () => {
  expect(indexes.match(/CREATE INDEX/g)?.length).toBe(5);
  expect(indexes).toMatch(/CREATE INDEX IF NOT EXISTS/);
  expect(indexes).toContain("indisvalid");
  expect(indexes).toContain("indisready");
  expect(indexes).toContain("indoption");
  expect(indexes).toContain("opcdefault");
  expect(indexes).toContain("Index % is missing or has an incompatible definition");
  expect(preflight).toContain("INDEX_DEFINITION_MISMATCH_BEFORE_MIGRATION");
  expect(preflight).toContain("default_opclasses");
  expect(preflight).toContain("key_attribute_count");
  expect(design).toContain("pg_get_indexdef");
  expect(design).toContain("For a real failed migration");
  expect(design).toContain("migrate resolve --applied");
  expect(design).toContain("Do not blindly mark applied");
});

test("relation repair validates catalog definitions and verifies every copied pair before source removal", () => {
  expect(relationRepair).toContain("indisvalid");
  expect(relationRepair).toContain("indisunique");
  expect(relationRepair).toContain("conkey");
  expect(relationRepair).toContain("confkey");
  expect(relationRepair).toContain("LearningResource-Skill relation reconciliation failed");
  expect(relationRepair).toContain("DROP TABLE \"_LearningResourceSkills\"");
  expect(relationRepair.indexOf("relation reconciliation failed")).toBeLessThan(relationRepair.indexOf("DROP TABLE \"_LearningResourceSkills\""));
  expect(relationRepair).toMatch(/BEGIN;[\s\S]*COMMIT;\s*$/);
});

test("ResumeAnalysis compatibility leaves legacy score unmeasured and normalizes only nullable lists", () => {
  expect(resumeRepair).toContain('ALTER COLUMN "sectionScore" DROP NOT NULL');
  expect(resumeRepair).not.toMatch(/UPDATE\s+"ResumeAnalysis"[\s\S]*"sectionScore"\s*=/i);
  expect(resumeRepair).toContain('COALESCE("missingSkills", ARRAY[]::TEXT[])');
  expect(resumeRepair).toContain('ALTER COLUMN "matchedSkills" SET NOT NULL');
  expect(schema.match(/model ResumeAnalysis \{[\s\S]*?\n\}/)?.[0]).toContain("sectionScore      Int?");
});

test("migration preflight is read-only and refuses remote hosts by default", () => {
  expect(preflight).toContain("Refusing non-local database inspection");
  expect(preflight).toContain("CAREERFORGE_ALLOW_REMOTE_READONLY_PREFLIGHT");
  expect(preflight).toContain("deploymentPerformed: false");
  expect(preflight).toContain("orphanArchiveRows");
  expect(preflight).not.toMatch(/migrate\s+(?:deploy|resolve)/i);
});

test("populated Phase 4 targets and changed applied-migration checksums block before deployment", () => {
  expect(preflight).toContain("POPULATED_RESUME_ANALYSIS_BEFORE_PHASE4");
  expect(preflight).toContain("APPLIED_MIGRATION_CHECKSUM_MISMATCH");
  expect(historyStrategy).toContain("BA38EF984EE46BB5C86279FBDD8F61439B5D73A48E6AAAD35015E52F9A35845C");
  expect(historyStrategy).toContain("B6B497684AE2CDC9CF466B34359A1B05A7F001515DBC362947BA545B350C3689");
  expect(historyStrategy).toContain("Never resolve a checksum mismatch");
});
