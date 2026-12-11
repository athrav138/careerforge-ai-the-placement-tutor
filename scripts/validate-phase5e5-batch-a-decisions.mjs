#!/usr/bin/env node
/** Offline validation for explicitly owner-approved Phase 5E.5 Batch A decisions. */
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const docs = join(root, "docs");
const data = join(root, "prisma/data/reconciliation");
const readText = (path) => readFileSync(path, "utf8");
const readJson = (path) => JSON.parse(readText(path));
const errors = [];
const assert = (condition, message) => { if (!condition) errors.push(message); };

function parseDecisionTable(markdown, label) {
  const rows = [];
  for (const line of markdown.split(/\r?\n/)) {
    if (!/^\|\s*`P5E-/.test(line)) continue;
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    if (cells.length !== 3) { errors.push(`${label}: malformed decision row: ${line}`); continue; }
    const unwrap = (cell) => cell.replace(/^`|`$/g, "");
    const decisionId = unwrap(cells[0]);
    const value = unwrap(cells[1]);
    const rationale = cells[2];
    rows.push({ decisionId, value, rationale });
  }
  return rows;
}

function parseWorksheetEntries(markdown) {
  const lines = markdown.split(/\r?\n/);
  const entries = [];
  const itemHeading = /^### /;
  const idLine = /^- \*\*Decision ID(?: \/ production ID)?:\*\* `([^`]+)`/;
  for (let i = 0; i < lines.length; i++) {
    const idMatch = lines[i].match(idLine);
    if (!idMatch) continue;
    let start = i;
    while (start > 0 && !itemHeading.test(lines[start])) start--;
    let end = i + 1;
    while (end < lines.length && !itemHeading.test(lines[end]) && !/^## /.test(lines[end])) end++;
    const block = lines.slice(start, end).join("\n");
    const decision = block.match(/^- \*\*Owner decision:\*\* `([^`]+)`/m)?.[1] ?? "";
    const rationaleLine = block.match(/^- \*\*Owner rationale:\*\* (.*)$/m)?.[1]
      ?? block.match(/^- \*\*Owner decision:\*\* `[^`]+`; \*\*rationale:\*\* (.*)$/m)?.[1]
      ?? "";
    entries.push({ decisionId: idMatch[1], decision, rationale: rationaleLine, block });
  }
  return entries;
}

const proposedPath = join(docs, "PHASE5E4_BATCH_A_PROPOSED_DECISIONS.md");
const worksheetPath = join(docs, "PHASE5E4_BATCH_A_OWNER_DECISION_WORKSHEET.md");
const proposed = parseDecisionTable(readText(proposedPath), "proposed decisions");
const worksheet = parseWorksheetEntries(readText(worksheetPath));
const sourceFiles = ["phase5e-project-decisions.json", "phase5e-role-decisions.json", "phase5e-skill-decisions.json"];
const sourceRecords = sourceFiles.flatMap((name) => readJson(join(data, name)).records);
const sourceById = new Map(sourceRecords.map((row) => [row.decisionId, row]));

assert(proposed.length === 25, `Expected 25 proposed decisions, found ${proposed.length}.`);
assert(new Set(proposed.map((row) => row.decisionId)).size === 25, "Proposed decisions contain duplicate IDs.");
assert(worksheet.length === 25, `Expected 25 worksheet entries, found ${worksheet.length}.`);
assert(new Set(worksheet.map((row) => row.decisionId)).size === 25, "Worksheet contains duplicate IDs.");

const proposalById = new Map(proposed.map((row) => [row.decisionId, row]));
const worksheetById = new Map(worksheet.map((row) => [row.decisionId, row]));
let valid = 0;
let invalid = 0;
const decisionResults = [];
for (const proposal of proposed) {
  const source = sourceById.get(proposal.decisionId);
  const recorded = worksheetById.get(proposal.decisionId);
  const problems = [];
  if (!source) problems.push("ID not found in a source decision record");
  if (proposal.value !== "DEFER_REVIEW") problems.push("proposal is not DEFER_REVIEW");
  if (source && !source.allowedOwnerDecisions.includes(proposal.value)) problems.push("value is not allowed for this entity");
  if (!proposal.rationale || proposal.rationale.length < 30) problems.push("proposed rationale is missing or too short");
  if (!recorded) problems.push("worksheet entry missing");
  if (recorded && recorded.decision !== proposal.value) problems.push("worksheet value differs from approved value");
  if (recorded && recorded.rationale !== proposal.rationale) {
    let at = 0;
    while (at < proposal.rationale.length && proposal.rationale[at] === recorded.rationale[at]) at++;
    problems.push(`worksheet rationale differs from approved rationale (expected ${proposal.rationale.length} chars; found ${recorded.rationale.length}; first difference at ${at}: expected ${JSON.stringify(proposal.rationale.slice(at, at + 8))}, found ${JSON.stringify(recorded.rationale.slice(at, at + 8))})`);
  }
  if (recorded && !recorded.rationale) problems.push("worksheet rationale is blank");
  if (recorded && !source?.allowedOwnerDecisions.includes(recorded.decision)) problems.push("worksheet value is not source-permitted");
  const status = problems.length ? "INVALID" : "VALID";
  if (status === "VALID") valid++; else invalid++;
  decisionResults.push({ decisionId: proposal.decisionId, decision: recorded?.decision ?? "MISSING", rationaleStatus: recorded?.rationale ? "PRESENT" : "MISSING", result: status, issues: problems });
}
for (const row of worksheet) if (!proposalById.has(row.decisionId)) {
  invalid++;
  decisionResults.push({ decisionId: row.decisionId, decision: row.decision, rationaleStatus: row.rationale ? "PRESENT" : "MISSING", result: "INVALID", issues: ["worksheet ID not in approved proposal table"] });
}
const unresolved = decisionResults.filter((row) => row.decision === "DEFER_REVIEW" || row.decision === "UNDECIDED" || row.decision === "MISSING").length;
const validationIssues = decisionResults.filter((row) => row.result !== "VALID").length;

const originalBatch = readText(join(data, "owner-review/batch-a-high-impact-decisions.csv"));
for (const id of proposalById.keys()) assert(originalBatch.includes(id), `Original Batch A CSV does not contain ${id}.`);
const register = readJson(join(data, "phase5e-owner-decision-register.json"));
assert(register.records.length === 1133, `Expected 1,133 register rows, found ${register.records.length}.`);
assert(new Set(register.records.map((row) => row.decisionId)).size === 1133, "Consolidated Phase 5E register decision IDs are not unique.");
const registerById = new Map(register.records.map((row) => [row.decisionId, row]));
for (const proposal of proposed) {
  const worksheetRow = worksheetById.get(proposal.decisionId);
  const registerRow = registerById.get(proposal.decisionId);
  assert(Boolean(registerRow), `Consolidated register entry missing: ${proposal.decisionId}`);
  if (!registerRow || !worksheetRow) continue;
  assert(registerRow.ownerDecision === worksheetRow.decision && registerRow.reviewStatus === worksheetRow.decision, `Consolidated Batch A decision differs: ${proposal.decisionId}`);
  assert(registerRow.decisionRationale === worksheetRow.rationale, `Consolidated Batch A rationale differs: ${proposal.decisionId}`);
  assert(registerRow.allowedOwnerDecisions.includes(registerRow.ownerDecision), `Consolidated Batch A decision is not allowed: ${proposal.decisionId}`);
}
const pendingRegisterCount = register.records.filter((row) => row.ownerDecision === "PENDING_OWNER_REVIEW").length;

const entry = (id) => worksheetById.get(id);
const projects = proposed.filter((row) => row.decisionId.startsWith("P5E-PROJECT-"));
const roles = proposed.filter((row) => row.decisionId.startsWith("P5E-ROLE-"));
const skills = proposed.filter((row) => row.decisionId.startsWith("P5E-SKILL-"));
assert(projects.length === 3 && projects.every((row) => row.rationale.includes("legacy-fixture provenance, not canonical project identity")), "Project provenance/identity distinction missing from approved rationales.");
assert(roles.length === 5 && roles.every((row) => row.value === "DEFER_REVIEW"), "CareerRole decisions are not all deferred.");
const excelIds = ["P5E-SKILL-cmuh4b9ye0002oe0wid11ubr9", "P5E-SKILL-seed-skill-4172da3f-c5b2-48f7-adf1-2dc4c195c968"];
assert(excelIds.every((id) => proposalById.has(id) && proposalById.get(id).value === "DEFER_REVIEW"), "Both Excel decisions must be deferred.");
assert(excelIds.every((id) => /joint|second Excel|first Excel|same canonical key/i.test(proposalById.get(id)?.rationale ?? "")), "Excel rationales do not explain joint deferral.");
assert(skills.length === 17 && skills.every((row) => row.value === "DEFER_REVIEW"), "Skill decisions are not all deferred.");

const worksheetText = readText(worksheetPath);
for (const phrase of ["Project-Skill", "recommendation", "role-skill", "downstream references", "no mapping is applied", "no data operation runs"]) {
  assert(worksheetText.toLowerCase().includes(phrase.toLowerCase()), `Preservation/effect documentation missing: ${phrase}`);
}
const effectsPreserved = /does not implement database effects|no mapping is applied|no data operation runs/i.test(worksheetText);
assert(effectsPreserved, "Decision labels are not distinguished from implemented database effects.");

console.log(JSON.stringify({ status: errors.length || invalid ? "FAIL" : "PASS", total: worksheet.length, valid, invalid, unresolved, validationIssues, sourceAllowedValueChecks: proposed.length, projects: projects.length, careerRoles: roles.length, skills: skills.length, allDeferred: decisionResults.filter((row) => row.decision === "DEFER_REVIEW").length === 25, batchASynchronizedToRegister: proposed.every((row) => registerById.get(row.decisionId)?.ownerDecision === "DEFER_REVIEW"), pendingRegisterCount, decisions: decisionResults, errors }, null, 2));
if (errors.length || invalid) process.exitCode = 1;
