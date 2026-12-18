import { expect, test } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const migration = readFileSync(
  join(__dirname, "..", "..", "prisma", "migrations", "20261203143000_module3_declared_skill_levels", "migration.sql"),
  "utf8",
);
const schema = readFileSync(join(__dirname, "..", "..", "prisma", "schema.prisma"), "utf8");
const migrationsDirectory = join(__dirname, "..", "..", "prisma", "migrations");

test("legacy levels remain unchanged while future declarations may be NULL", () => {
  expect(schema).toMatch(/model StudentSkill \{[\s\S]*?level\s+String\?/);
  expect(migration).toContain('ALTER TABLE "StudentSkill" ALTER COLUMN "level" DROP NOT NULL');
  expect(migration).not.toMatch(/\bUPDATE\s+"StudentSkill"/i);
  expect(migration).not.toMatch(/\bDELETE\s+FROM\s+"StudentSkill"/i);
  expect(migration).not.toMatch(/"level"\s*=\s*NULL/i);
});

test("the migration changes no StudentSkill rows or ownership and skill links", () => {
  expect(migration).not.toMatch(/\b(UPDATE|DELETE|INSERT)\s+(?:INTO\s+)?"StudentSkill"/i);
  expect(schema).toContain('@@unique([studentProfileId, skillId])');
  expect(schema).toContain('studentProfile StudentProfile @relation(fields: [studentProfileId], references: [id], onDelete: Cascade)');
  expect(schema).toContain('skill          Skill          @relation(fields: [skillId], references: [id], onDelete: Cascade)');
});

test("NULL and non-BEGINNER levels are unchanged because the migration performs no data update", () => {
  expect(migration).not.toMatch(/\bUPDATE\b/i);
  expect(migration).toContain("Existing BEGINNER values are preserved");
});

test("the schema change is wrapped in an explicit PostgreSQL transaction", () => {
  expect(migration.trimStart()).toMatch(/^--[\s\S]*?BEGIN\s*;/i);
  expect(migration.trimEnd()).toMatch(/COMMIT\s*;\s*$/i);
  expect(migration.indexOf("BEGIN;")).toBeLessThan(migration.indexOf('ALTER TABLE "StudentSkill"'));
  expect(migration.lastIndexOf("COMMIT;")).toBeGreaterThan(migration.indexOf('ALTER TABLE "StudentSkill"'));
});

test("replaying the only schema operation creates no duplicate student rows", () => {
  // ALTER COLUMN DROP NOT NULL is repeatable; the migration creates no rows or columns.
  expect(migration).toContain('ALTER TABLE "StudentSkill" ALTER COLUMN "level" DROP NOT NULL');
  expect(migration).not.toMatch(/ADD\s+COLUMN/i);
  expect(migration).not.toMatch(/\b(UPDATE|DELETE|INSERT)\b/i);
});

test("declared StudentSkill remains distinct from assessment-derived SkillPerformance", () => {
  const studentSkillDefinition = schema.match(/model StudentSkill \{[\s\S]*?\n\}/)?.[0] ?? "";
  const performanceDefinition = schema.match(/model SkillPerformance \{[\s\S]*?\n\}/)?.[0] ?? "";

  expect(studentSkillDefinition).toContain("level            String?");
  expect(studentSkillDefinition).not.toContain("SkillPerformance");
  expect(performanceDefinition).toContain("studentProfileId");
  expect(performanceDefinition).toContain("accuracy");
});

test("the Career Intelligence schema migration precedes Module 3 skill-level changes", () => {
  const directories = readdirSync(migrationsDirectory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  expect(directories.indexOf("20261203120000_career_intelligence_knowledge_base"))
    .toBeLessThan(directories.indexOf("20261203143000_module3_declared_skill_levels"));
});

test("integration preflight migration guard matches the checked-in migration inventory", () => {
  const migrationCount = readdirSync(migrationsDirectory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory()).length;
  const preflight = readFileSync(join(__dirname, "..", "integration", "verify-target.mjs"), "utf8");
  const guardCount = preflight.match(/expected\.length !== (\d+)/)?.[1];

  expect(guardCount).toBe("34");
  expect(migrationCount).toBe(34);
});

test("migration preflight pins the exact nine-migration tail and prior checksums", () => {
  const directories = readdirSync(migrationsDirectory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const preflight = readFileSync(join(__dirname, "..", "integration", "verify-target.mjs"), "utf8");
  const tail = [
    "20261205151000_resume_analysis_legacy_compatibility",
    "20261210120000_github_portfolio_intelligence",
    "20261211120000_career_portfolio_core",
    "20261212120000_job_matching_core",
    "20261212130000_career_analysis_evidence_snapshot",
    "20261212140000_roadmap_task_verification",
    "20261212150000_roadmap_sync_outbox",
    "20261213120000_linkedin_import_provenance",
    "20261214120000_github_app_public_auth",
  ];
  const migrationPreflight = preflight.slice(preflight.indexOf("if (stage === 'migration-before')"), preflight.indexOf("if (stage === 'before')"));

  expect(directories.slice(-9)).toEqual(tail);
  expect(migrationPreflight).toContain("expected.slice(-9)");
  expect(migrationPreflight).toContain("assertMigrationHistory(records, expected.slice(0, -1))");
  expect(preflight).toContain("checksumAccepted");
  expect(migrationPreflight).toContain('GROUP BY "connectionId", "repositoryId"');
});

test("GitHub portfolio migration is additive and atomic", () => {
  const migration = readFileSync(
    join(migrationsDirectory, "20261210120000_github_portfolio_intelligence", "migration.sql"),
    "utf8",
  );
  const sql = migration.replace(/^\s*--.*$/gm, "");

  expect(migration.trimStart()).toMatch(/^--[\s\S]*?BEGIN\s*;/i);
  expect(migration.trimEnd()).toMatch(/COMMIT\s*;\s*$/i);
  expect(migration).toContain('CREATE TABLE "GitHubFeaturedRepository"');
  expect(migration).toContain('CREATE UNIQUE INDEX "GitHubRepository_connectionId_repositoryId_key"');
  expect(sql).not.toMatch(/^\s*(DROP|UPDATE|DELETE|INSERT)\b/im);
});

test("removed-module migration archives existing records before dropping excluded persistence atomically", () => {
  const migration = readFileSync(
    join(migrationsDirectory, "20261205120000_remove_unlisted_job_and_notification_modules", "migration.sql"),
    "utf8",
  );
  const schema = readFileSync(join(__dirname, "..", "..", "prisma", "schema.prisma"), "utf8");

  expect(migration.trim().startsWith("--")).toBe(true);
  expect(migration.indexOf("BEGIN;")).toBeLessThan(migration.indexOf('CREATE TABLE IF NOT EXISTS "_RemovedModule_JobApplicationArchive"'));
  expect(migration.trim().endsWith("COMMIT;")).toBe(true);
  for (const model of ["JobOpportunity", "JobRecommendation", "JobApplication", "Notification"]) {
    expect(schema).not.toMatch(new RegExp(`model ${model}\\s*\\{`));
    expect(migration).toContain(`CREATE TABLE IF NOT EXISTS "_RemovedModule_${model}Archive"`);
    expect(migration).toContain(`INSERT INTO "_RemovedModule_${model}Archive"`);
    expect(migration).toContain(`DROP TABLE "${model}"`);
  }
  expect(migration).toContain('ON CONFLICT ("id") DO NOTHING');
});

test("Neon deploy path checks exact prior migration history and reports read-only archive row counts first", () => {
  const verifier = readFileSync(join(__dirname, "..", "integration", "verify-target.mjs"), "utf8");
  const runner = readFileSync(join(__dirname, "..", "run-neon-integration.ps1"), "utf8");
  const migrationPreflight = verifier.slice(verifier.indexOf("if (stage === 'migration-before')"), verifier.indexOf("if (stage === 'before')"));

  expect(runner).toContain("& $node 'tests/integration/verify-target.mjs' migrated");
  expect(runner).toContain("Read-only migrated-target verification failed");
  expect(runner).toContain("$preflightStage = if ($Task -eq 'deploy') { 'migration-before' } else { 'before' }");
  expect(migrationPreflight).toContain("assertMigrationHistory(records, expected.slice(0, -1))");
  expect(migrationPreflight).toContain('"JobApplication"');
  expect(migrationPreflight).toContain('"Notification"');
  expect(migrationPreflight).toContain('"CareerAction"');
  expect(migrationPreflight).toContain('console.log(JSON.stringify({');
  expect(migrationPreflight).not.toContain("applicationUserCount !== 0");
});

test("composite indexes match filtered sort orders used by student-facing modules", () => {
  const schema = readFileSync(join(__dirname, "..", "..", "prisma", "schema.prisma"), "utf8");
  const migration = readFileSync(
    join(migrationsDirectory, "20261205130000_add_student_query_indexes", "migration.sql"),
    "utf8",
  );
  const indexes = [
    ["CareerAnalysis", "CareerAnalysis_profile_role_created_idx"],
    ["LearningRoadmap", "LearningRoadmap_profile_role_status_updated_idx"],
    ["Resume", "Resume_profile_targetCareer_created_idx"],
    ["ProjectRecommendation", "ProjectRecommendation_profile_status_relevance_idx"],
    ["AssessmentAttempt", "AssessmentAttempt_profile_status_completed_idx"],
  ];

  for (const [model, indexName] of indexes) {
    expect(schema).toContain(`map: "${indexName}"`);
    expect(migration).toContain(`CREATE INDEX IF NOT EXISTS "${indexName}"`);
    expect(migration).toContain(`ON "${model}"`);
  }
});
