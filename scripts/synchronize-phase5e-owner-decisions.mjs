#!/usr/bin/env node
/** Reconcile explicit Batch A/B owner worksheets into the consolidated Phase 5E register. */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const path = (relative) => join(root, relative);
const read = (relative) => readFileSync(path(relative), "utf8").replace(/^\uFEFF/, "");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const fail = (message) => { throw new Error(message); };

function parseCsv(input, label) {
  const rows = []; let row = []; let cell = ""; let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (quoted) fail(`Unclosed CSV quote: ${label}`);
  if (cell.length || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  const filtered = rows.filter((r) => !(r.length === 1 && r[0] === ""));
  const [headers, ...data] = filtered;
  if (!headers || new Set(headers).size !== headers.length) fail(`Invalid or duplicate CSV headers: ${label}`);
  return { headers, rows: data.map((r, index) => {
    if (r.length !== headers.length) fail(`${label} row ${index + 2}: expected ${headers.length} columns, got ${r.length}`);
    return Object.fromEntries(headers.map((key, i) => [key, r[i]]));
  }) };
}

const escapeCsv = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
const serializeCsv = (headers, rows) => `\uFEFF${[headers, ...rows.map((r) => headers.map((h) => r[h] ?? ""))].map((row) => row.map(escapeCsv).join(",")).join("\r\n")}\r\n`;

function parseBatchAWorksheet(markdown) {
  const lines = markdown.split(/\r?\n/); const rows = [];
  const idPattern = /^- \*\*Decision ID(?: \/ production ID)?:\*\* `([^`]+)`/;
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(idPattern);
    if (!match) continue;
    let start = i; while (start > 0 && !/^### /.test(lines[start])) start--;
    let end = i + 1; while (end < lines.length && !/^### /.test(lines[end]) && !/^## /.test(lines[end])) end++;
    const block = lines.slice(start, end).join("\n");
    const decision = block.match(/^- \*\*Owner decision:\*\* `([^`]+)`/m)?.[1] ?? "";
    const rationale = block.match(/^- \*\*Owner rationale:\*\* (.*)$/m)?.[1]
      ?? block.match(/^- \*\*Owner decision:\*\* `[^`]+`; \*\*rationale:\*\* (.*)$/m)?.[1]
      ?? "";
    rows.push({ decisionId: match[1], decision, rationale });
  }
  return rows;
}

const batchA = parseBatchAWorksheet(read("docs/PHASE5E4_BATCH_A_OWNER_DECISION_WORKSHEET.md"));
const batchBRoleCsv = parseCsv(read("docs/PHASE5E12_BATCH_B_OWNER_DECISIONS.csv"), "Batch B role worksheet");
const batchBLinkCsv = parseCsv(read("docs/PHASE5E12_BATCH_B_RELATIONSHIP_DECISIONS.csv"), "Batch B relationship worksheet");
const batchBRoles = batchBRoleCsv.rows;
const batchBLinks = batchBLinkCsv.rows;
if (batchA.length !== 25 || new Set(batchA.map((r) => r.decisionId)).size !== 25) fail("Batch A worksheet must have 25 unique decisions.");
if (batchBRoles.length !== 6 || new Set(batchBRoles.map((r) => r.production_role_id)).size !== 6) fail("Batch B role worksheet must have six unique role rows.");
if (batchBLinks.length !== 51 || new Set(batchBLinks.map((r) => `${r.production_role_id}|${r.production_skill_id}`)).size !== 51) fail("Batch B relationship worksheet must have 51 unique pairs.");

const decisions = new Map();
function addDecision(id, value, rationale, source, expectedEntity, identityCheck) {
  if (!id || decisions.has(id)) fail(`Blank or duplicate worksheet decision ID: ${id}`);
  if (!rationale?.trim()) fail(`Missing owner rationale for ${id}`);
  if (!value || value === "PENDING" || value === "PENDING_OWNER_REVIEW") fail(`Non-final owner value for ${id}`);
  if (identityCheck) identityCheck();
  decisions.set(id, { id, value, rationale, source, expectedEntity });
}
for (const r of batchA) addDecision(r.decisionId, r.decision, r.rationale, "Batch A approved worksheet", null);
for (const r of batchBRoles) {
  const id = `P5E-ROLE-${r.production_role_id}`;
  addDecision(id, r.owner_decision, r.owner_rationale, "Batch B role worksheet", "CAREER_ROLE", () => {
    if (r.owner_decision !== r.proposed_decision || r.owner_decision !== "DEFER_REVIEW" && r.owner_decision !== "NEEDS_MORE_EVIDENCE") fail(`Role outcome differs from approved proposal: ${id}`);
    if (!r.owner_rationale.includes(r.proposed_decision_rationale)) fail(`Role rationale does not retain its approved recommendation rationale: ${id}`);
  });
}
for (const r of batchBLinks) {
  const id = `P5E-ROLE-SKILL-${r.production_role_id}--${r.production_skill_id}`;
  addDecision(id, r.owner_decision, r.owner_rationale, "Batch B relationship worksheet", "CAREER_ROLE_SKILL_RELATIONSHIP", () => {
    if (r.owner_decision !== r.proposed_decision || !["DEFER_REVIEW", "NEEDS_MORE_EVIDENCE"].includes(r.owner_decision)) fail(`Relationship outcome differs from approved proposal: ${id}`);
    if (!r.owner_rationale.includes(r.proposed_rationale)) fail(`Relationship rationale does not retain its approved recommendation rationale: ${id}`);
  });
}
if (decisions.size !== 82) fail(`Expected 82 approved worksheet decisions, found ${decisions.size}`);

const registerPath = "prisma/data/reconciliation/phase5e-owner-decision-register.json";
const register = JSON.parse(read(registerPath));
if (register.records.length !== 1133 || new Set(register.records.map((r) => r.decisionId)).size !== 1133) fail("Consolidated register must contain 1,133 unique stable IDs.");
const recordById = new Map(register.records.map((r) => [r.decisionId, r]));
let enumExtensions = 0; let alreadySynced = 0;
for (const decision of decisions.values()) {
  const record = recordById.get(decision.id);
  if (!record) fail(`No consolidated register record matches stable ID ${decision.id}`);
  if (decision.expectedEntity && record.entityType !== decision.expectedEntity) fail(`Entity type mismatch for ${decision.id}: ${record.entityType}`);
  if (decision.id.startsWith("P5E-ROLE-" ) && !decision.id.startsWith("P5E-ROLE-SKILL-")) {
    const productionId = decision.id.slice("P5E-ROLE-".length);
    if (record.productionRoleId !== productionId) fail(`CareerRole ID mismatch for ${decision.id}`);
  }
  if (decision.id.startsWith("P5E-ROLE-SKILL-")) {
    const relationshipId = decision.id.slice("P5E-ROLE-SKILL-".length).replace("--", "::");
    if (record.relationshipId !== relationshipId) fail(`RoleSkill endpoints mismatch for ${decision.id}`);
  }
  if (!Array.isArray(record.allowedOwnerDecisions)) fail(`Missing decision enum for ${decision.id}`);
  if (!record.allowedOwnerDecisions.includes(decision.value)) {
    if (decision.value !== "NEEDS_MORE_EVIDENCE" || !["CAREER_ROLE", "CAREER_ROLE_SKILL_RELATIONSHIP"].includes(record.entityType)) fail(`Unsupported decision value ${decision.value} for ${decision.id}`);
    record.allowedOwnerDecisions.push("NEEDS_MORE_EVIDENCE"); enumExtensions++;
  }
  const isPending = record.ownerDecision === "PENDING_OWNER_REVIEW" && record.reviewStatus === "PENDING_OWNER_REVIEW" && record.decisionRationale === "";
  const isSame = record.ownerDecision === decision.value && record.reviewStatus === decision.value && record.decisionRationale === decision.rationale;
  if (isPending) {
    record.ownerDecision = decision.value;
    record.reviewStatus = decision.value;
    record.decisionRationale = decision.rationale;
  } else if (isSame) alreadySynced++;
  else fail(`Conflicting pre-existing register outcome for ${decision.id}; refusing overwrite.`);
}
const matchedPending = register.records.filter((r) => r.ownerDecision === "PENDING_OWNER_REVIEW").length;
if (matchedPending !== 1133 - decisions.size) fail(`Unexpected pending count after synchronization: ${matchedPending}`);

function updateBatchFile(relative, expectedIds) {
  const parsed = parseCsv(read(relative), relative);
  if (!parsed.headers.includes("Decision ID") || !parsed.headers.includes("Owner decision") || !parsed.headers.includes("Owner rationale")) fail(`Missing synchronization columns in ${relative}`);
  const rowsById = new Map();
  for (const row of parsed.rows) {
    if (rowsById.has(row["Decision ID"])) fail(`Duplicate review CSV decision ID ${row["Decision ID"]} in ${relative}`);
    rowsById.set(row["Decision ID"], row);
  }
  for (const id of expectedIds) {
    const decision = decisions.get(id); const row = rowsById.get(id);
    if (!decision || !row) fail(`Cannot match ${id} to ${relative}`);
    const pending = row["Owner decision"] === "PENDING_OWNER_REVIEW" && row["Owner rationale"] === "";
    const same = row["Owner decision"] === decision.value && row["Owner rationale"] === decision.rationale;
    if (pending) { row["Owner decision"] = decision.value; row["Owner rationale"] = decision.rationale; }
    else if (!same) fail(`Conflicting review CSV outcome for ${id}; refusing overwrite.`);
  }
  writeFileSync(path(relative), serializeCsv(parsed.headers, parsed.rows), "utf8");
}
const aIds = batchA.map((r) => r.decisionId);
const bRoleIds = batchBRoles.map((r) => `P5E-ROLE-${r.production_role_id}`);
const bLinkIds = batchBLinks.map((r) => `P5E-ROLE-SKILL-${r.production_role_id}--${r.production_skill_id}`);
updateBatchFile("prisma/data/reconciliation/owner-review/batch-a-high-impact-decisions.csv", aIds);
updateBatchFile("prisma/data/reconciliation/owner-review/batch-b-exact-role-decisions.csv", bRoleIds);
updateBatchFile("prisma/data/reconciliation/owner-review/batch-f-unresolved-records.csv", bLinkIds);

const allRows = Object.values({ a: aIds, b: bRoleIds, f: bLinkIds }).flat();
const statuses = register.records.reduce((counts, r) => { counts[r.ownerDecision] = (counts[r.ownerDecision] || 0) + 1; return counts; }, {});
const approved = register.records.filter((r) => /^APPROVE_/.test(r.ownerDecision)).length;
const rejected = register.records.filter((r) => /^REJECT_/.test(r.ownerDecision)).length;
const deferred = statuses.DEFER_REVIEW || 0;
const needsEvidence = statuses.NEEDS_MORE_EVIDENCE || 0;
const pending = statuses.PENDING_OWNER_REVIEW || 0;
const additionalEvidence = register.records.filter((r) => Array.isArray(r.additionalEvidenceNeeded) && r.additionalEvidenceNeeded.length > 0).length;
const percent = `${((decisions.size / register.records.length) * 100).toFixed(1)}%`;
const progressRows = [
  ["Metric", "Value"], ["Total decisions", String(register.records.length)], ["Pending decisions", String(pending)],
  ["Approved decisions", String(approved)], ["Rejected decisions", String(rejected)], ["Deferred decisions", String(deferred)],
  ["Owner decisions needing more evidence", String(needsEvidence)], ["Decisions awaiting additional evidence", String(additionalEvidence)],
  ["Completion percentage", percent],
];
writeFileSync(path("prisma/data/reconciliation/owner-review/owner-review-progress.csv"), serializeCsv(progressRows[0], progressRows.slice(1).map(([Metric, Value]) => ({ Metric, Value }))), "utf8");
writeFileSync(path(registerPath), `${JSON.stringify(register, null, 2)}\n`, "utf8");

const reviewManifestPath = "prisma/data/reconciliation/phase5e-review-checksums.json";
const reviewManifest = JSON.parse(read(reviewManifestPath));
const registerBytes = readFileSync(path(registerPath));
reviewManifest.files[registerPath] = { sha256: sha(registerBytes), bytes: registerBytes.length };
writeFileSync(path(reviewManifestPath), `${JSON.stringify(reviewManifest, null, 2)}\n`, "utf8");

const workbookManifestPath = "prisma/data/reconciliation/owner-review/owner-review-checksums.json";
const workbookManifest = JSON.parse(read(workbookManifestPath));
for (const [relative, count] of [
  ["prisma/data/reconciliation/owner-review/batch-a-high-impact-decisions.csv", 25],
  ["prisma/data/reconciliation/owner-review/batch-b-exact-role-decisions.csv", 6],
  ["prisma/data/reconciliation/owner-review/batch-f-unresolved-records.csv", 834],
  ["prisma/data/reconciliation/owner-review/owner-review-progress.csv", 0],
]) {
  const bytes = readFileSync(path(relative));
  workbookManifest.files[relative] = { sha256: sha(bytes), bytes: bytes.length, decisions: count };
}
writeFileSync(path(workbookManifestPath), `${JSON.stringify(workbookManifest, null, 2)}\n`, "utf8");

console.log(JSON.stringify({ status: "PASS", matchedAndSynchronized: decisions.size, batchA: aIds.length, batchBRoles: bRoleIds.length, batchBRelationships: bLinkIds.length, enumExtensions, alreadySynchronized: alreadySynced, pendingAfterSync: pending, decisionCounts: statuses, approved, rejected, unmatched: 0, duplicateRegisterIds: 0, duplicateWorksheetIds: 0 }, null, 2));
