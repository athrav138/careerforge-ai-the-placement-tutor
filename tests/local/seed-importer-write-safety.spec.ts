import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..", "..");
const seedSource = readFileSync(join(root, "prisma", "seed.mjs"), "utf8");
const importerSource = readFileSync(join(root, "scripts", "import-career-intelligence.mjs"), "utf8");

test("regular seed writes are atomic and preserve existing skill relationships", () => {
  expect(seedSource).toContain("await prisma.$transaction(async (tx) => {");
  expect(seedSource).toContain("isolationLevel: Prisma.TransactionIsolationLevel.Serializable");
  expect(seedSource).toContain("pg_advisory_xact_lock(hashtext('careerforge.catalog-write'))");
  expect(seedSource).toContain("skillRelations: { connect: skills.map((skill) => ({ id: skill.id })) }");
  expect(seedSource).not.toContain("skillRelations: { set:");
  expect(seedSource).toContain("Ambiguous case-insensitive Skill match");
});

test("catalog importer guards legacy identity collisions and records each batch idempotently", () => {
  expect(importerSource).toContain("pg_advisory_xact_lock(hashtext('careerforge.catalog-write'))");
  expect(importerSource).toContain("owner-verified stable-ID reconciliation");
  expect(importerSource).toContain("const BATCH_KEY = batchArg ? batchArg.split(\"=\")[1] : `career-intel-${contentHash}`");
  expect(importerSource).toContain("dataset-import-${createHash(\"sha256\").update(`${entityType}\\0${BATCH_KEY}`).digest(\"hex\")}");
  expect(importerSource).toContain("tx.datasetImport.upsert({");
  expect(importerSource).toContain("isolationLevel: Prisma.TransactionIsolationLevel.Serializable");
  expect(importerSource).toContain("Multiple provenance records already exist");
  expect(importerSource).toContain("skillRelations: { connect:");
  expect(importerSource).not.toContain("skillRelations: { set:");
  expect(importerSource).not.toContain("skills: { set:");
});
