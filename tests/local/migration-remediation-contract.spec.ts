import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";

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

function sha256(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

test("Phase 4 original migration is restored with production checksum", () => {
  const expectedChecksum = "ba38ef984ee46bb5c86279fbdd8f61439b5d73a48e6aaad35015e52f9a35845c";
  // Normalize CRLF to LF so Windows core.autocrlf=true checkouts match the committed LF migration blob.
  const actualChecksum = sha256(assessment.replace(/\r\n/g, "\n"));
  expect(actualChecksum).toBe(expectedChecksum);
  expect(assessment).toContain("DROP COLUMN \"contentScore\"");
  expect(assessment).toContain("DROP COLUMN \"feedback\"");
  expect(assessment).toContain("DROP COLUMN \"keywordScore\"");
  expect(assessment).toContain("DROP COLUMN \"overallScore\"");
  expect(assessment).toContain("DROP COLUMN \"readabilityScore\"");
  expect(assessment).toContain("DROP COLUMN \"skillsScore\"");
  expect(assessment).toContain("DROP COLUMN \"structureScore\"");
  expect(assessment).toMatch(/ADD COLUMN\s+"sectionScore" INTEGER NOT NULL/);
  expect(assessment).toMatch(/ADD COLUMN\s+"updatedAt" TIMESTAMP\(3\) NOT NULL/);
});

test("ResumeAnalysis compatibility migration reconciles schema to match Prisma", () => {
  expect(resumeRepair).toContain('ALTER COLUMN "sectionScore" DROP NOT NULL');
  expect(resumeRepair).not.toMatch(/UPDATE\s+"ResumeAnalysis"[\s\S]*"sectionScore"\s*=/i);
  expect(resumeRepair).toContain('COALESCE("matchedSkills", ARRAY[]::TEXT[])');
  expect(resumeRepair).toContain('COALESCE("missingSkills", ARRAY[]::TEXT[])');
  expect(resumeRepair).toContain('COALESCE("detectedSkills", ARRAY[]::TEXT[])');
  expect(resumeRepair).toContain('COALESCE("keywords", ARRAY[]::TEXT[])');
  expect(resumeRepair).toContain('COALESCE("recommendations", ARRAY[]::TEXT[])');
  expect(resumeRepair).toContain('ALTER COLUMN "matchedSkills" SET NOT NULL');
  expect(resumeRepair).toContain('ALTER COLUMN "missingSkills" SET NOT NULL');
  expect(resumeRepair).toContain('ALTER COLUMN "detectedSkills" SET NOT NULL');
  expect(resumeRepair).toContain('ALTER COLUMN "keywords" SET NOT NULL');
  expect(resumeRepair).toContain('ALTER COLUMN "recommendations" SET NOT NULL');
  expect(resumeRepair).toMatch(/BEGIN;[\s\S]*COMMIT;\s*$/);
  expect(schema.match(/model ResumeAnalysis \{[\s\S]*?\n\}/)?.[0]).toContain("sectionScore      Int?");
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
  expect(historyStrategy).toContain("Never resolve a checksum mismatch");
});

test("Phase 4 checksum now matches production - no owner acceptance required", async () => {
  const { APPLIED_CHECKSUM_ALLOWLIST, evaluateAppliedChecksums } = await import("../../scripts/migration-preflight.mjs");
  const expectedChecksum = "ba38ef984ee46bb5c86279fbdd8f61439b5d73a48e6aaad35015e52f9a35845c";

  expect(Object.keys(APPLIED_CHECKSUM_ALLOWLIST)).toEqual([]);

  const matching = evaluateAppliedChecksums(
    [["20260926150140_phase4_assessment_engine", { checksum: expectedChecksum }]],
    () => expectedChecksum,
  );
  expect(matching.checksumMismatches).toEqual([]);
  expect(matching.allowlistedMatches).toEqual([]);
  expect(matching.ownerAcceptanceRequired).toEqual([]);
  expect(matching.ownerAcceptanceInvalid).toEqual([]);

  const mismatched = evaluateAppliedChecksums(
    [["20260926150140_phase4_assessment_engine", { checksum: "0".repeat(64) }]],
    () => expectedChecksum,
  );
  expect(mismatched.checksumMismatches).toEqual(["20260926150140_phase4_assessment_engine"]);
  expect(mismatched.allowlistedMatches).toEqual([]);
  expect(mismatched.ownerAcceptanceRequired).toEqual([]);
  expect(mismatched.ownerAcceptanceInvalid).toEqual([]);
});

test("owner acceptance mechanism validates approval record contents", async () => {
  const { evaluateAppliedChecksums } = await import("../../scripts/migration-preflight.mjs");

  const testAllowlist = {
    "test_migration": {
      ledgerChecksum: "a".repeat(64),
      repoChecksum: "b".repeat(64),
      requiresOwnerAcceptance: true,
      ownerDecisionDoc: "docs/TEST_DECISION.md",
    },
  };

  const validAcceptance = {
    migration: "test_migration",
    ledgerChecksum: "a".repeat(64),
    repoChecksum: "b".repeat(64),
    decision: "ACCEPT_HISTORICAL_DATA_LOSS",
    approvalRecordId: "TEST-2026-001",
    approvalDoc: "docs/TEST_DECISION.md",
    approver: "owner@example.com",
    approvalDate: "2026-12-15",
    scope: "migration_deployment",
  };

  const withValidAcceptance = evaluateAppliedChecksums(
    [["test_migration", { checksum: "a".repeat(64) }]],
    () => "b".repeat(64),
    { test_migration: validAcceptance },
    { database: "test_db", branch: "test_branch" },
    testAllowlist,
  );
  expect(withValidAcceptance.checksumMismatches).toEqual([]);
  expect(withValidAcceptance.allowlistedMatches).toEqual([
    {
      migration: "test_migration",
      ledgerChecksum: "a".repeat(64),
      repoChecksum: "b".repeat(64),
      ownerAccepted: true,
    },
  ]);
  expect(withValidAcceptance.ownerAcceptanceRequired).toEqual([]);
  expect(withValidAcceptance.ownerAcceptanceInvalid).toEqual([]);

  const invalidAcceptances = [
    { ...validAcceptance, migration: "wrong_migration" },
    { ...validAcceptance, ledgerChecksum: "c".repeat(64) },
    { ...validAcceptance, repoChecksum: "c".repeat(64) },
    { ...validAcceptance, decision: "WRONG_DECISION" },
    { ...validAcceptance, approvalRecordId: undefined },
    { ...validAcceptance, approvalDoc: undefined },
    { ...validAcceptance, approver: undefined },
    { ...validAcceptance, approvalDate: undefined },
    { ...validAcceptance, scope: "wrong_scope" },
    { ...validAcceptance, targetDatabase: "wrong_db" },
    { ...validAcceptance, targetBranch: "wrong_branch" },
  ];

  for (const invalidAcceptance of invalidAcceptances) {
    const result = evaluateAppliedChecksums(
      [["test_migration", { checksum: "a".repeat(64) }]],
      () => "b".repeat(64),
      { test_migration: invalidAcceptance },
      { database: "test_db", branch: "test_branch" },
      testAllowlist,
    );
    expect(result.checksumMismatches).toEqual([]);
    expect(result.allowlistedMatches).toEqual([]);
    expect(result.ownerAcceptanceRequired).toEqual([]);
    expect(result.ownerAcceptanceInvalid).toHaveLength(1);
    expect(result.ownerAcceptanceInvalid[0].migration).toBe("test_migration");
    expect(result.ownerAcceptanceInvalid[0].reason).toBeTruthy();
  }
});
