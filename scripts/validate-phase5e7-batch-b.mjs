#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8").replace(/^\uFEFF/, "");
const failures = [];
let checks = 0;
const assert = (ok, msg) => { checks++; if (!ok) failures.push(msg); };
function parseCsv(text) {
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
  return data.map((r) => ({ valid: r.length === headers.length, value: Object.fromEntries(headers.map((h, i) => [h, r[i]])) }));
}
const parsed = parseCsv(read("docs/PHASE5E7_BATCH_B_OWNER_REVIEW_READINESS.csv"));
const badRows = parsed.filter((r) => !r.valid);
const rows = parsed.filter((r) => r.valid).map((r) => r.value);
const sourceRoles = JSON.parse(read("prisma/data/reconciliation/phase5e-role-decisions.json"));
const phaseD = JSON.parse(read("prisma/data/reconciliation/phase5d-roles.json"));
const relationship = JSON.parse(read("prisma/data/reconciliation/phase5e-role-skill-decisions.json"));
const canonicalRoles = JSON.parse(read("prisma/data/roles/roles.json"));
const expected = new Map([
  ["P5E-ROLE-seed-network-administrator", ["PARTIAL_EVIDENCE", 10]],
  ["P5E-ROLE-seed-network-engineer", ["PARTIAL_EVIDENCE", 10]],
  ["P5E-ROLE-seed-qa-engineer", ["CONFLICTING_EVIDENCE", 9]],
  ["P5E-ROLE-seed-software-test-engineer", ["CONFLICTING_EVIDENCE", 9]],
  ["P5E-ROLE-seed-system-architect", ["PARTIAL_EVIDENCE", 7]],
  ["P5E-ROLE-seed-technical-writer", ["PARTIAL_EVIDENCE", 6]],
]);
assert(badRows.length === 0, "Readiness CSV has malformed rows (wrong field count or invalid quoting).");
assert(rows.length === 6, "Readiness CSV must contain six candidates.");
const ids = rows.map((r) => r["Decision ID"]);
assert(new Set(ids).size === 6 && ids.every((id) => expected.has(id)), "Candidate IDs must be the six expected unique Batch B IDs.");
assert(new Set(rows.map((r) => r["Production ID"])).size === 6, "Production IDs must be unique.");
for (const row of rows) {
  const source = sourceRoles.records.find((r) => r.decisionId === row["Decision ID"]);
  const production = phaseD.productionRecords.find((r) => r.productionCareerRoleId === row["Production ID"]);
  const canonical = canonicalRoles.find((r) => r.key === row["Proposed canonical key"]);
  const ref = `phase5e-role-decisions.json#/records/${sourceRoles.records.indexOf(source)}`;
  const links = relationship.records.filter((r) => r.productionCareerRoleId === row["Production ID"]);
  const [grade, count] = expected.get(row["Decision ID"]) || [];
  assert(Boolean(source && production && canonical), `Source, production evidence, or canonical key missing: ${row["Decision ID"]}`);
  if (!source || !production || !canonical) continue;
  assert(row["Record type"] === "CAREER_ROLE" && source.productionRoleId === row["Production ID"], `Stable production identity mismatch: ${row["Decision ID"]}`);
  assert(row["Proposed canonical key"] === source.proposedCanonicalRoleKey && canonical.title === source.canonicalTitle, `Canonical proposal mismatch: ${row["Decision ID"]}`);
  assert(row["Evidence classification"] === grade, `Evidence grade mismatch: ${row["Decision ID"]}`);
  assert(row["Source description available"].startsWith("No;") && source.productionDescriptionAvailable === false, `Raw production description must be marked unavailable: ${row["Decision ID"]}`);
  assert(row["Relationship count"] === `${count} role-skill links` && links.length === count, `Relationship count mismatch: ${row["Decision ID"]}`);
  assert(links.length === canonical.skills.length && links.every((l) => l.proposedCanonicalSkillKey && canonical.skills.some((s) => s.skill === l.proposedCanonicalSkillKey)), `Relationship skill-key evidence mismatch: ${row["Decision ID"]}`);
  assert(row["Owner decision"] === "NOT_RECORDED", `Audit must not record an owner decision: ${row["Decision ID"]}`);
  assert(row["Owner review readiness"].startsWith("NOT_READY"), `Candidate should remain not ready pending missing evidence: ${row["Decision ID"]}`);
  assert(row["Recommended next action"].length > 20 && !/APPROVE_MAPPING|REJECT_MAPPING|KEEP_PRODUCTION_ROLE/.test(row["Recommended next action"]), `Next action is missing or becomes an owner choice: ${row["Decision ID"]}`);
  assert(row["Downstream counts"].includes("studentTargetProfiles=0") && row["Downstream counts"].includes("resumeTargets=0"), `Downstream count evidence omitted: ${row["Decision ID"]}`);
  assert(row["Evidence classification"] !== "SUFFICIENT_FOR_OWNER_REVIEW", `No candidate can be sufficient without source descriptions: ${row["Decision ID"]}`);
}
const a = sourceRoles.records.find((r) => r.productionRoleId === "seed-qa-engineer");
const b = sourceRoles.records.find((r) => r.productionRoleId === "seed-software-test-engineer");
const dA = phaseD.productionRecords.find((r) => r.productionCareerRoleId === "seed-qa-engineer");
const dB = phaseD.productionRecords.find((r) => r.productionCareerRoleId === "seed-software-test-engineer");
assert(Boolean(a && b && dA && dB && dA.productionDescriptionSha256 === dB.productionDescriptionSha256), "QA/Test Engineer shared description hash must be documented from source.");
assert(rows.every((r) => r["Evidence classification"] !== "INSUFFICIENT_EVIDENCE"), "Unexpected insufficient-evidence classification; review audit report.");
if (failures.length) {
  console.error(`Phase 5E.7 audit validation: FAIL (${checks} checks, ${failures.length} failures)`);
  for (const x of failures) console.error(`- ${x}`);
  process.exitCode = 1;
} else console.log(`Phase 5E.7 audit validation: PASS (${checks} checks, 6 candidates; 4 partial, 2 conflicting; none decision-ready)`);
