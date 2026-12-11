#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8").replace(/^\uFEFF/, "");
let checks = 0;
const errors = [];
const assert = (condition, message) => { checks++; if (!condition) errors.push(message); };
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
  return { headers, rows: data.map((values) => ({ valid: values.length === headers.length, values, value: Object.fromEntries(headers.map((h, i) => [h, values[i]])) })) };
}
const parsed = parseCsv(read("docs/PHASE5E8_BATCH_B_EVIDENCE_MATRIX.csv"));
const rows = parsed.rows.filter((x) => x.valid).map((x) => x.value);
const sourceE = JSON.parse(read("prisma/data/reconciliation/phase5e-role-decisions.json"));
const sourceD = JSON.parse(read("prisma/data/reconciliation/phase5d-roles.json"));
const rels = JSON.parse(read("prisma/data/reconciliation/phase5e-role-skill-decisions.json")).records;
const canonical = JSON.parse(read("prisma/data/roles/roles.json"));
const expected = new Map([
  ["seed-network-administrator", [51, "PARTIAL_EVIDENCE", 10]],
  ["seed-network-engineer", [52, "PARTIAL_EVIDENCE", 10]],
  ["seed-qa-engineer", [59, "CONFLICTING_EVIDENCE", 9]],
  ["seed-software-test-engineer", [68, "CONFLICTING_EVIDENCE", 9]],
  ["seed-system-architect", [71, "PARTIAL_EVIDENCE", 7]],
  ["seed-technical-writer", [72, "PARTIAL_EVIDENCE", 6]],
]);
assert(parsed.rows.every((x) => x.valid), `Evidence matrix contains malformed CSV rows: ${parsed.rows.map((x, i) => x.valid ? null : `${i + 2}:${x.values.length}/${parsed.headers.length}`).filter(Boolean).join(", ")}`);
assert(rows.length === 6, "Evidence matrix must have exactly six candidate rows.");
assert(new Set(rows.map((x) => x["Production ID"])).size === 6, "Production IDs must be unique.");
for (const row of rows) {
  const roleId = row["Production ID"];
  const expectedRecord = expected.get(roleId);
  const eIndex = sourceE.records.findIndex((x) => x.productionRoleId === roleId);
  const e = sourceE.records[eIndex];
  const dIndex = sourceD.productionRecords.findIndex((x) => x.productionCareerRoleId === roleId);
  const d = sourceD.productionRecords[dIndex];
  const c = canonical.find((x) => x.key === row["Canonical taxonomy"].match(/Canonical key ([^;]+)/)?.[1]);
  const rel = rels.filter((x) => x.productionCareerRoleId === roleId);
  assert(Boolean(expectedRecord && e && d), `Unrecognized or untraceable candidate ${roleId}`);
  if (!expectedRecord || !e || !d) continue;
  const [expectedIndex, grade, count] = expectedRecord;
  assert(eIndex === expectedIndex && row["Phase 5E decision source"] === `prisma/data/reconciliation/phase5e-role-decisions.json#/records/${expectedIndex}; productionDescriptionAvailable=false`, `Phase 5E source pointer/status mismatch: ${roleId}`);
  assert(dIndex === expectedIndex && row["Phase 5D production snapshot source"].includes(`# /productionRecords/${expectedIndex}`.replace("# /", "#/")), `Phase 5D source pointer mismatch: ${roleId}`);
  assert(row["Original production description"] === "NOT_RECOVERED", `Missing original description must be explicit: ${roleId}`);
  assert(e.productionDescriptionAvailable === false, `Phase 5E source unexpectedly reports description available: ${roleId}`);
  assert(row["Production description evidence"].includes(d.productionDescriptionSha256), `Production hash provenance mismatch: ${roleId}`);
  assert(row["Production title and domain"] === `${d.title}; ${d.domain}`, `Production title/domain mismatch: ${roleId}`);
  assert(row["Evidence classification"] === grade, `Evidence grade mismatch: ${roleId}`);
  assert(row["Production skill ID and label pairs"].split("; ").length === count && rel.length === count, `Skill relationship count mismatch: ${roleId}`);
  assert(rel.every((link) => row["Production skill ID and label pairs"].includes(`${link.productionSkillId}=${link.productionSkillName}`)), `Production skill ID/name evidence missing: ${roleId}`);
  assert(row["Production relationships and downstream references"].includes(`${count} role-skill rows`), `Relationship count/source status missing: ${roleId}`);
  assert(row["Objectives and outcomes"].includes("No production objectives/outcomes"), `Production objectives must not be inferred: ${roleId}`);
  assert(row["Identity decision readiness"].startsWith("NOT_READY"), `Candidate must not be marked decision ready: ${roleId}`);
}
const qa = rows.find((r) => r["Production ID"] === "seed-qa-engineer");
const ste = rows.find((r) => r["Production ID"] === "seed-software-test-engineer");
const steCanonical = canonical.find((r) => r.key === "software-test-engineer");
assert(Boolean(qa && ste && steCanonical?.altTitles?.includes("QA Engineer")), "Joint QA conflict and canonical alternate-title overlap must be represented.");
if (qa && ste) {
  assert(qa["Production description evidence"].split(": ")[1]?.split(";")[0] === ste["Production description evidence"].split(": ")[1]?.split(";")[0], "QA pair must share the same production hash evidence.");
  assert(qa["Production skill ID and label pairs"] === ste["Production skill ID and label pairs"], "QA pair must be compared on their production Skill ID/label sets.");
  assert(qa["Evidence classification"] === "CONFLICTING_EVIDENCE" && ste["Evidence classification"] === "CONFLICTING_EVIDENCE", "QA pair must remain jointly conflict-classified.");
}
const phase5e8 = read("docs/PHASE5E8_QA_ROLE_CONFLICT_ANALYSIS.md");
assert(phase5e8.includes("inconclusive") && phase5e8.includes("alternate title") && phase5e8.includes("Do not merge"), "QA conflict analysis must explain uncertainty and preserve both roles.");
const aValidator = read("docs/PHASE5E5_BATCH_A_OWNER_DECISION_VALIDATION.md");
assert(aValidator.includes("25 valid, 0 invalid") && aValidator.includes("all explicitly deferred"), "Batch A boundary evidence must remain referenced.");
if (errors.length) {
  console.error(`Phase 5E.8 source recovery validation: FAIL (${checks} checks, ${errors.length} failures)`);
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else console.log(`Phase 5E.8 source recovery validation: PASS (${checks} checks, 6 candidates, descriptions NOT_RECOVERED, QA pair conflict documented)`);
