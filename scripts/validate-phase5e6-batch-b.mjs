#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8").replace(/^\uFEFF/, "");
const failures = [];
let checks = 0;
const assert = (ok, message) => { checks++; if (!ok) failures.push(message); };
const parseCsv = (text) => {
  const rows = []; let row = []; let field = ""; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = ""; }
    else field += c;
  }
  if (field || row.length) { row.push(field.replace(/\r$/, "")); rows.push(row); }
  const [headers, ...data] = rows;
  return data.filter((r) => r.length === headers.length).map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i]])));
};
const candidates = parseCsv(read("docs/PHASE5E6_BATCH_B_CANDIDATES.csv"));
const batchBSource = parseCsv(read("prisma/data/reconciliation/owner-review/batch-b-exact-role-decisions.csv"));
const roles = JSON.parse(read("prisma/data/reconciliation/phase5e-role-decisions.json")).records;
const canonicalRoles = JSON.parse(read("prisma/data/roles/roles.json"));
const batchAWorksheet = read("docs/PHASE5E4_BATCH_A_OWNER_DECISION_WORKSHEET.md");
const batchAValidation = JSON.parse(read("prisma/data/reconciliation/phase5e-owner-decision-register.json"));
const batchBOwnerRoles = parseCsv(read("docs/PHASE5E12_BATCH_B_OWNER_DECISIONS.csv"));
const batchBOwnerLinks = parseCsv(read("docs/PHASE5E12_BATCH_B_RELATIONSHIP_DECISIONS.csv"));
const ids = candidates.map((r) => r["Decision ID"]);
const productionIds = candidates.map((r) => r["Production ID"]);
assert(candidates.length === 6, "Batch B must contain exactly six candidate rows.");
assert(new Set(ids).size === ids.length, "Batch B decision IDs must be unique.");
assert(new Set(productionIds).size === productionIds.length, "Batch B production IDs must be unique.");
assert(candidates.every((r) => r["Owner decision status"] === "PENDING_OWNER_REVIEW"), "Candidates must remain pending; no owner decision may be preselected.");
assert(candidates.every((r) => r["Record type"] === "CAREER_ROLE"), "Batch B candidates must be CareerRoles.");
const allowedExpected = "APPROVE_MAPPING|REJECT_MAPPING|KEEP_PRODUCTION_ROLE|DEFER_REVIEW";
for (const row of candidates) {
  const source = roles.find((r) => r.decisionId === row["Decision ID"]);
  const sourceBatch = batchBSource.find((r) => r["Decision ID"] === row["Decision ID"]);
  const ref = row["Source evidence"].match(/phase5e-role-decisions\.json#\/records\/(\d+)/)?.[1];
  assert(Boolean(source && sourceBatch && ref !== undefined), `Missing source/reference: ${row["Decision ID"]}`);
  if (!source || !sourceBatch || ref === undefined) continue;
  assert(roles[Number(ref)]?.decisionId === row["Decision ID"], `JSON pointer does not resolve: ${row["Decision ID"]}`);
  assert(source.productionRoleId === row["Production ID"] && source.productionTitle === row["Production title"], `Production identity mismatch: ${row["Decision ID"]}`);
  assert(source.proposedCanonicalRoleKey === row["Proposed canonical key"] && source.canonicalTitle === row["Canonical title"], `Canonical proposal mismatch: ${row["Decision ID"]}`);
  const canonical = canonicalRoles.find((r) => r.key === row["Proposed canonical key"]);
  assert(Boolean(canonical && row["Available description and metadata"].includes(canonical.description)), `Canonical description is missing or unsupported: ${row["Decision ID"]}`);
  assert(source.classification === "EXACT_MATCH" && source.confidence === "HIGH", `Source classification/confidence mismatch: ${row["Decision ID"]}`);
  assert(source.allowedOwnerDecisions.join("|") === allowedExpected && row["Supported decision enum values"] === allowedExpected, `Unsupported enum values: ${row["Decision ID"]}`);
  assert(source.ownerDecision === "PENDING_OWNER_REVIEW" && source.reviewStatus === "PENDING_OWNER_REVIEW", `Source decision is not pending: ${row["Decision ID"]}`);
  assert(row["Proposed canonical key"] && row["Canonical title"], `Unsupported/empty canonical proposal: ${row["Decision ID"]}`);
}
assert(batchBSource.length === 6 && batchBSource.every((r) => ids.includes(r["Decision ID"])), "Candidate set must match the six existing Batch B source records.");
const batchAIds = [
  "P5E-PROJECT-project-data-analyst-sales-dashboard", "P5E-PROJECT-project-data-engineer-etl-pipeline", "P5E-PROJECT-project-data-scientist-churn-model",
  "P5E-ROLE-seed-business-intelligence-analyst", "P5E-ROLE-seed-cloud-security-engineer", "P5E-ROLE-seed-fintech-engineer", "P5E-ROLE-seed-game-developer", "P5E-ROLE-seed-robotics-software-engineer",
  ...["cmuh37vd90003basocg5ehkmw","cmuh4b9ye0002oe0wid11ubr9","cmuh4bs8c000goe0wbife4425","cmuh4c1m9000moe0wtk7dmhoc","cmuh4cj9i000yoe0w4dowf5qp","cmuh4cvw50016oe0whqq52eyl","cmuh5473i0037nikgge55pexn","cmuh5483c003anikgbv0jxstw","cmuh54934003dnikgwl2gm6fc","cmuh549yt003gnikgml8x48x2","cmuh54c54003mnikgyxoluejg","cmuh54fwt003ynikgsab5bejk","cmuh54h7a0041nikgrujyz8z5","cmuiiu91400172cxncp0lb7l2","cmuiiucoo001a2cxnkq9ovqzd","cmuyfro8b0003v2o1mubs6rp2","seed-skill-4172da3f-c5b2-48f7-adf1-2dc4c195c968"].map((id) => `P5E-SKILL-${id}`),
];
assert(batchAIds.every((id) => (batchAWorksheet.match(new RegExp(`\\b${id}\\b`, "g")) || []).length === 1), "Batch A worksheet must retain each of the 25 IDs exactly once.");
assert(batchAIds.every((id) => batchAWorksheet.includes(`- **Owner decision:** \`DEFER_REVIEW\``) || batchAWorksheet.includes("25 `DEFER_REVIEW`")), "Batch A worksheet must show owner-approved deferred values.");
assert(batchAValidation.records.length === 1133 && new Set(batchAValidation.records.map((r) => r.decisionId)).size === 1133, "Consolidated decision register count or IDs are invalid.");
const consolidatedById = new Map(batchAValidation.records.map((r) => [r.decisionId, r]));
assert(batchBOwnerRoles.length === 6 && batchBOwnerLinks.length === 51, "Approved Batch B owner worksheets must contain six roles and 51 relationships.");
assert(new Set(batchBOwnerRoles.map((r) => r.production_role_id)).size === 6, "Batch B role owner worksheet has duplicate production IDs.");
assert(new Set(batchBOwnerLinks.map((r) => `${r.production_role_id}|${r.production_skill_id}`)).size === 51, "Batch B relationship owner worksheet has duplicate pairs.");
for (const row of batchBOwnerRoles) {
  const id = `P5E-ROLE-${row.production_role_id}`;
  const record = consolidatedById.get(id);
  assert(Boolean(record), `Batch B role is missing from consolidated register: ${id}`);
  if (!record) continue;
  assert(record.entityType === "CAREER_ROLE" && record.productionRoleId === row.production_role_id, `Batch B role stable-ID mismatch: ${id}`);
  assert(row.owner_decision === row.proposed_decision && record.ownerDecision === row.owner_decision && record.reviewStatus === row.owner_decision, `Batch B role decision mismatch: ${id}`);
  assert(record.decisionRationale === row.owner_rationale && row.owner_rationale.includes(row.proposed_decision_rationale), `Batch B role rationale mismatch: ${id}`);
  assert(record.allowedOwnerDecisions.includes(row.owner_decision), `Batch B role outcome is outside its register enum: ${id}`);
}
for (const row of batchBOwnerLinks) {
  const id = `P5E-ROLE-SKILL-${row.production_role_id}--${row.production_skill_id}`;
  const record = consolidatedById.get(id);
  assert(Boolean(record), `Batch B relationship is missing from consolidated register: ${id}`);
  if (!record) continue;
  assert(record.entityType === "CAREER_ROLE_SKILL_RELATIONSHIP" && record.relationshipId === `${row.production_role_id}::${row.production_skill_id}`, `Batch B relationship stable-ID mismatch: ${id}`);
  assert(row.owner_decision === row.proposed_decision && record.ownerDecision === row.owner_decision && record.reviewStatus === row.owner_decision, `Batch B relationship decision mismatch: ${id}`);
  assert(record.decisionRationale === row.owner_rationale && row.owner_rationale.includes(row.proposed_rationale), `Batch B relationship rationale mismatch: ${id}`);
  assert(record.allowedOwnerDecisions.includes(row.owner_decision), `Batch B relationship outcome is outside its register enum: ${id}`);
}
const pendingRegisterCount = batchAValidation.records.filter((r) => r.ownerDecision === "PENDING_OWNER_REVIEW").length;
assert(pendingRegisterCount === 106, `Expected 106 unrelated/unresolved decisions to remain pending after Batches C/D/E and the 669 Batch F RoleSkill decisions, found ${pendingRegisterCount}.`);
const batchAApprovedCount = batchAValidation.records.filter((r) => r.decisionId.startsWith("P5E-") && r.ownerDecision === "DEFER_REVIEW").length;
assert(batchAApprovedCount >= 25, "Approved Batch A deferrals are missing from the consolidated register.");
assert(!candidates.some((r) => batchAIds.includes(r["Decision ID"])), "Batch A decisions must not be reintroduced as Batch B candidates.");
assert(candidates.every((r) => !/APPROVE_MAPPING|REJECT_MAPPING|KEEP_PRODUCTION_ROLE|DEFER_REVIEW/.test(r["Owner decision status"])), "No owner outcome may be recorded in the candidate status field.");

if (failures.length) {
  console.error(`Phase 5E.6 candidate validation: FAIL (${checks} checks, ${failures.length} failures)`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`Phase 5E.6/Batch B decision validation: PASS (${checks} checks, ${candidates.length} role candidates, 6 Batch B role decisions, 51 Batch B relationship decisions, ${pendingRegisterCount} other register decisions pending)`);
}
