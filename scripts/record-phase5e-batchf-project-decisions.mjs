#!/usr/bin/env node
/** Record the explicitly owner-approved Phase 5E Batch F project decisions. */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const base = join(root, "prisma/data/reconciliation");
const file = (relative) => join(root, relative);
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const fail = (message) => { throw new Error(message); };
const ids = [
  "P5E-PROJECT-project-backend-api-platform",
  "P5E-PROJECT-project-cloud-engineer-deployment",
  "P5E-PROJECT-project-cybersecurity-security-audit",
  "P5E-PROJECT-project-devops-ci-pipeline",
  "P5E-PROJECT-project-frontend-accessible-dashboard",
  "P5E-PROJECT-project-full-stack-job-tracker",
  "P5E-PROJECT-project-ml-engineer-model-service",
];

function parseCsv(text, label) {
  const rows = []; let row = []; let cell = ""; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (quoted) fail(`${label}: unclosed CSV quote`);
  if (cell.length || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  return rows.filter((r) => !(r.length === 1 && r[0] === ""));
}
const quote = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
const serializeCsv = (headers, rows) => `\uFEFF${[headers, ...rows.map((row) => headers.map((header) => row[header] ?? ""))].map((row) => row.map(quote).join(",")).join("\r\n")}\r\n`;

const registerPath = "prisma/data/reconciliation/phase5e-owner-decision-register.json";
const registerBytesBefore = readFileSync(file(registerPath));
const register = JSON.parse(registerBytesBefore.toString("utf8"));
if (register.records.length !== 1133 || new Set(register.records.map((row) => row.decisionId)).size !== 1133) fail("Consolidated register must have 1,133 unique decision IDs.");
const before = structuredClone(register.records);
const batchPath = "prisma/data/reconciliation/owner-review/batch-f-unresolved-records.csv";
const parsed = parseCsv(readFileSync(file(batchPath), "utf8").replace(/^\uFEFF/, ""), batchPath);
const headers = parsed.shift();
for (const column of ["Decision ID", "Entity type", "Proposed owner decision", "Proposed rationale", "Owner decision", "Owner rationale"]) if (!headers.includes(column)) fail(`Batch F worksheet lacks ${column}.`);
const rows = parsed.map((values, index) => {
  if (values.length !== headers.length) fail(`Batch F row ${index + 2} has ${values.length} fields; expected ${headers.length}.`);
  return Object.fromEntries(headers.map((header, column) => [header, values[column]]));
});
if (rows.length !== 834 || new Set(rows.map((row) => row["Decision ID"])).size !== 834) fail("Batch F must contain 834 unique decision rows.");
const registerById = new Map(register.records.map((row) => [row.decisionId, row]));
const rowsById = new Map(rows.map((row) => [row["Decision ID"], row]));
const priorRecordedCount = register.records.filter((row) => row.ownerDecision !== "PENDING_OWNER_REVIEW").length;
if (priorRecordedCount !== 83) fail(`Expected the prior 83 owner decisions before recording Batch F; found ${priorRecordedCount}.`);

for (const id of ids) {
  const record = registerById.get(id);
  const row = rowsById.get(id);
  if (!record || !row) fail(`Stable ID missing from register or Batch F: ${id}`);
  if (record.entityType !== "PROJECT" || record.productionProjectId !== id.slice("P5E-PROJECT-".length)) fail(`Stable-ID/project identity mismatch: ${id}`);
  if (row["Entity type"] !== "PROJECT" || row["Production ID"] !== record.productionProjectId) fail(`Worksheet identity mismatch: ${id}`);
  if (row["Proposed owner decision"] !== "KEEP_LEGACY" || !row["Proposed rationale"]?.trim()) fail(`Missing approved proposal/rationale: ${id}`);
  if (!record.allowedOwnerDecisions.includes("KEEP_LEGACY")) fail(`KEEP_LEGACY is not allowed for ${id}`);
  if (record.ownerDecision !== "PENDING_OWNER_REVIEW" || record.reviewStatus !== "PENDING_OWNER_REVIEW" || record.decisionRationale !== "") fail(`Refusing to overwrite a previously recorded decision: ${id}`);
  if (row["Owner decision"] !== "PENDING_OWNER_REVIEW" || row["Owner rationale"] !== "") fail(`Refusing to overwrite a previously recorded worksheet decision: ${id}`);
  record.ownerDecision = "KEEP_LEGACY";
  record.reviewStatus = "KEEP_LEGACY";
  record.decisionRationale = row["Proposed rationale"];
  row["Owner decision"] = "KEEP_LEGACY";
  row["Owner rationale"] = row["Proposed rationale"];
}

const targetIds = new Set(ids);
for (let i = 0; i < before.length; i++) {
  if (!targetIds.has(before[i].decisionId) && JSON.stringify(before[i]) !== JSON.stringify(register.records[i])) fail(`Non-target register record changed: ${before[i].decisionId}`);
}
const statusCounts = register.records.reduce((counts, row) => { counts[row.ownerDecision] = (counts[row.ownerDecision] || 0) + 1; return counts; }, {});
if (register.records.filter((row) => row.ownerDecision !== "PENDING_OWNER_REVIEW").length !== 90 || statusCounts.PENDING_OWNER_REVIEW !== 1043) fail("Unexpected consolidated register decision counts after recording.");

const registerBytes = Buffer.from(`${JSON.stringify(register, null, 2)}\n`, "utf8");
const batchBytes = Buffer.from(serializeCsv(headers, rows), "utf8");
const progressPath = "prisma/data/reconciliation/owner-review/owner-review-progress.csv";
const progressRows = parseCsv(readFileSync(file(progressPath), "utf8").replace(/^\uFEFF/, ""), progressPath);
if (JSON.stringify(progressRows[0]) !== JSON.stringify(["Metric", "Value"])) fail("Unexpected progress CSV schema.");
const progress = new Map(progressRows.slice(1).map(([metric, value]) => [metric, value]));
const approved = register.records.filter((row) => row.ownerDecision.startsWith("APPROVE_") || row.ownerDecision.startsWith("KEEP_")).length;
const rejected = register.records.filter((row) => row.ownerDecision.startsWith("REJECT_")).length;
progress.set("Total decisions", String(register.records.length));
progress.set("Pending decisions", String(statusCounts.PENDING_OWNER_REVIEW));
progress.set("Approved decisions", String(approved));
progress.set("Rejected decisions", String(rejected));
progress.set("Deferred decisions", String(statusCounts.DEFER_REVIEW || 0));
progress.set("Owner decisions needing more evidence", String(statusCounts.NEEDS_MORE_EVIDENCE || 0));
progress.set("Completion percentage", `${((register.records.length - statusCounts.PENDING_OWNER_REVIEW) / register.records.length * 100).toFixed(1)}%`);
const progressBytes = Buffer.from(`\uFEFF${[["Metric", "Value"], ...[...progress].map(([metric, value]) => [metric, value])].map((row) => row.map(quote).join(",")).join("\r\n")}\r\n`, "utf8");

writeFileSync(file(registerPath), registerBytes);
writeFileSync(file(batchPath), batchBytes);
writeFileSync(file(progressPath), progressBytes);
const phaseEManifestPath = "prisma/data/reconciliation/phase5e-review-checksums.json";
const phaseEManifest = JSON.parse(readFileSync(file(phaseEManifestPath), "utf8"));
phaseEManifest.files[registerPath] = { sha256: sha(registerBytes), bytes: registerBytes.length };
writeFileSync(file(phaseEManifestPath), `${JSON.stringify(phaseEManifest, null, 2)}\n`);
const workbookManifestPath = "prisma/data/reconciliation/owner-review/owner-review-checksums.json";
const workbookManifest = JSON.parse(readFileSync(file(workbookManifestPath), "utf8"));
workbookManifest.files[batchPath] = { sha256: sha(batchBytes), bytes: batchBytes.length, decisions: 834 };
workbookManifest.files[progressPath] = { sha256: sha(progressBytes), bytes: progressBytes.length, decisions: 0 };
writeFileSync(file(workbookManifestPath), `${JSON.stringify(workbookManifest, null, 2)}\n`);

console.log(JSON.stringify({ status: "PASS", recorded: ids.length, decisions: ids.map((id) => ({ decisionId: id, ownerDecision: registerById.get(id).ownerDecision, ownerRationale: registerById.get(id).decisionRationale })), preservedPriorDecisions: priorRecordedCount, pendingAfter: statusCounts.PENDING_OWNER_REVIEW, decisionCounts: statusCounts }, null, 2));
