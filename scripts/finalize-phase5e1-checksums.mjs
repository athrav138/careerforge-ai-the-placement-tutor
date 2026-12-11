#!/usr/bin/env node
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const output = join(root, "prisma/data/reconciliation/phase5e1-evidence-checksums.json");
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const files = [
  "docs/PHASE5E1_PROJECT_MAPPING_EVIDENCE.md",
  "docs/PHASE5E1_EXCEL_SKILL_IDENTITY_ANALYSIS.md",
  "docs/PHASE5E1_PHASE5D_METADATA_RECONCILIATION.md",
  "docs/PHASE5E1_VALIDATION_HISTORY.md",
  "docs/PHASE5E1_OWNER_REGISTER_INTEGRITY.md",
  "docs/PHASE5E1_REMAINING_EVIDENCE_REQUEST.md",
  "prisma/data/reconciliation/phase5e1-project-evidence.json",
  "prisma/data/reconciliation/phase5e1-excel-skill-analysis.json",
  "prisma/data/reconciliation/phase5e1-validation-history.json",
];
const checksums = {};
for (const name of files) {
  const bytes = readFileSync(join(root, name));
  checksums[name] = { sha256: digest(bytes), bytes: bytes.length };
}
const bytes = Buffer.from(JSON.stringify({ algorithm: "SHA-256", files: checksums, selfChecksum: "Omitted; report separately." }, null, 2) + "\n", "utf8");
writeFileSync(output, bytes);
console.log(JSON.stringify({ file: "prisma/data/reconciliation/phase5e1-evidence-checksums.json", files: checksums, selfChecksum: digest(bytes) }, null, 2));
