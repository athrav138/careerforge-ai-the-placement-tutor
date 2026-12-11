#!/usr/bin/env node
/** Record the explicit owner approval for the Phase 5E recommendation preservation policy. */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const base = join(root, "prisma/data/reconciliation");
const relative = (name) => join(base, name);
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const fail = (message) => { throw new Error(message); };
const rationale = "The project owner explicitly approved this preservation policy. Preserve all 25 existing recommendation IDs and their original project references; preserve their statuses, timestamps, and progress; keep both existing COMPLETED recommendations completed; and prevent duplicate recommendations.";

function parseCsv(text) {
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
  if (quoted) fail("Owner-review progress CSV has an unclosed quoted field.");
  if (cell.length || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  return rows.filter((r) => !(r.length === 1 && r[0] === ""));
}
const csvCell = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
const serializeCsv = (headers, rows) => `\uFEFF${[headers, ...rows.map((row) => headers.map((header) => row[header] ?? ""))].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;

const registerPath = relative("phase5e-owner-decision-register.json");
const register = JSON.parse(readFileSync(registerPath, "utf8"));
if (register.records.length !== 1133) fail(`Expected 1,133 owner-register rows; found ${register.records.length}.`);
const policies = register.records.filter((row) => row.entityType === "PRESERVATION_POLICY");
if (policies.length !== 1) fail(`Expected exactly one preservation-policy record; found ${policies.length}.`);
const policy = policies[0];
if (!policy.decisionId) fail("Preservation-policy record has no stable decision ID.");
if (!policy.allowedOwnerDecisions.includes("APPROVE_PRESERVATION_POLICY")) fail("Preservation policy does not allow the explicitly approved value.");
const priorRecorded = register.records.filter((row) => row.ownerDecision !== "PENDING_OWNER_REVIEW");
if (priorRecorded.length !== (policy.ownerDecision === "PENDING_OWNER_REVIEW" ? 82 : 83)) fail(`Unexpected pre-existing decision count: ${priorRecorded.length}.`);
if (policy.ownerDecision === "PENDING_OWNER_REVIEW") {
  if (policy.reviewStatus !== "PENDING_OWNER_REVIEW" || policy.decisionRationale !== "") fail("Pending policy record has an inconsistent status or rationale.");
  policy.ownerDecision = "APPROVE_PRESERVATION_POLICY";
  policy.reviewStatus = "APPROVE_PRESERVATION_POLICY";
  policy.decisionRationale = rationale;
} else if (policy.ownerDecision !== "APPROVE_PRESERVATION_POLICY" || policy.reviewStatus !== policy.ownerDecision || policy.decisionRationale !== rationale) {
  fail(`Preservation-policy record ${policy.decisionId} has a conflicting recorded outcome; refusing to overwrite it.`);
}
const unchangedOtherDecisions = register.records.filter((row) => row.decisionId !== policy.decisionId).every((row) => {
  const before = priorRecorded.find((old) => old.decisionId === row.decisionId);
  if (before) return JSON.stringify(row) === JSON.stringify(before);
  return row.ownerDecision === "PENDING_OWNER_REVIEW" && row.reviewStatus === "PENDING_OWNER_REVIEW" && row.decisionRationale === "";
});
if (!unchangedOtherDecisions) fail("A non-policy decision differs from the pre-update state or pending baseline.");

const progressPath = relative("owner-review/owner-review-progress.csv");
const progressRows = parseCsv(readFileSync(progressPath, "utf8").replace(/^\uFEFF/, ""));
if (JSON.stringify(progressRows[0]) !== JSON.stringify(["Metric", "Value"])) fail("Unexpected owner-review progress CSV header.");
const progress = new Map(progressRows.slice(1).map(([metric, value]) => [metric, value]));
const statusCounts = register.records.reduce((counts, row) => { counts[row.ownerDecision] = (counts[row.ownerDecision] || 0) + 1; return counts; }, {});
progress.set("Total decisions", String(register.records.length));
progress.set("Pending decisions", String(statusCounts.PENDING_OWNER_REVIEW || 0));
progress.set("Approved decisions", String(register.records.filter((row) => row.ownerDecision.startsWith("APPROVE_") || row.ownerDecision.startsWith("KEEP_")).length));
progress.set("Rejected decisions", String(register.records.filter((row) => row.ownerDecision.startsWith("REJECT_")).length));
progress.set("Deferred decisions", String(statusCounts.DEFER_REVIEW || 0));
progress.set("Owner decisions needing more evidence", String(statusCounts.NEEDS_MORE_EVIDENCE || 0));
progress.set("Completion percentage", `${((register.records.length - (statusCounts.PENDING_OWNER_REVIEW || 0)) / register.records.length * 100).toFixed(1)}%`);
const progressBytes = Buffer.from(`\uFEFF${[["Metric", "Value"], ...[...progress].map(([metric, value]) => [metric, value])].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`, "utf8");
const registerBytes = Buffer.from(`${JSON.stringify(register, null, 2)}\n`, "utf8");
const policyBatchRelative = "owner-review/batch-f-unresolved-records.csv";
const policyBatchPath = relative(policyBatchRelative);
const batchRows = parseCsv(readFileSync(policyBatchPath, "utf8").replace(/^\uFEFF/, ""));
if (JSON.stringify(batchRows[0]) !== JSON.stringify(["Decision ID", "Entity type", "Production ID", "Production name or relationship description", "Proposed canonical key", "Proposed canonical name", "Evidence summary", "Evidence reference", "Mapping confidence", "Existing relationship count", "Data preservation impact", "Recommended review action", "Owner decision", "Owner rationale", "Additional evidence required"])) fail("Phase 5E.2 Batch F columns do not match the validated workbook schema.");
const batchObjects = batchRows.slice(1).map((row) => Object.fromEntries(batchRows[0].map((header, index) => [header, row[index]])));
const policyRows = batchObjects.filter((row) => row["Decision ID"] === policy.decisionId);
if (policyRows.length !== 1) fail(`Expected exactly one Phase 5E.2 worksheet row for ${policy.decisionId}; found ${policyRows.length}.`);
const policyBatchRow = policyRows[0];
if (policyBatchRow["Owner decision"] === "PENDING_OWNER_REVIEW" && policyBatchRow["Owner rationale"] === "") {
  policyBatchRow["Owner decision"] = policy.ownerDecision;
  policyBatchRow["Owner rationale"] = policy.decisionRationale;
} else if (policyBatchRow["Owner decision"] !== policy.ownerDecision || policyBatchRow["Owner rationale"] !== policy.decisionRationale) {
  fail("Phase 5E.2 policy row conflicts with the consolidated owner decision; refusing to overwrite it.");
}
const batchBytes = Buffer.from(serializeCsv(batchRows[0], batchObjects), "utf8");
writeFileSync(registerPath, registerBytes);
writeFileSync(progressPath, progressBytes);
writeFileSync(policyBatchPath, batchBytes);

const reviewManifestPath = relative("phase5e-review-checksums.json");
const reviewManifest = JSON.parse(readFileSync(reviewManifestPath, "utf8"));
reviewManifest.files["prisma/data/reconciliation/phase5e-owner-decision-register.json"] = { sha256: sha(registerBytes), bytes: registerBytes.length };
writeFileSync(reviewManifestPath, `${JSON.stringify(reviewManifest, null, 2)}\n`, "utf8");

const workbookManifestPath = relative("owner-review/owner-review-checksums.json");
const workbookManifest = JSON.parse(readFileSync(workbookManifestPath, "utf8"));
workbookManifest.files["prisma/data/reconciliation/owner-review/owner-review-progress.csv"] = { sha256: sha(progressBytes), bytes: progressBytes.length, decisions: 0 };
workbookManifest.files[`prisma/data/reconciliation/${policyBatchRelative}`] = { sha256: sha(batchBytes), bytes: batchBytes.length, decisions: 834 };
writeFileSync(workbookManifestPath, `${JSON.stringify(workbookManifest, null, 2)}\n`, "utf8");

console.log(JSON.stringify({ status: "PASS", decisionId: policy.decisionId, ownerDecision: policy.ownerDecision, ownerRationale: policy.decisionRationale, previousBatchDecisionsPreserved: 82, pendingAfterRecording: statusCounts.PENDING_OWNER_REVIEW, decisionCounts: statusCounts, otherDecisionsUnchanged: true }, null, 2));
