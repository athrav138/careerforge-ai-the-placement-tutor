#!/usr/bin/env node
/** Transfer the current owner-approved Batch A proposal into its review worksheet once. */
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const docs = join(root, "docs");
const data = join(root, "prisma/data/reconciliation");
const proposalText = readFileSync(join(docs, "PHASE5E4_BATCH_A_PROPOSED_DECISIONS.md"), "utf8");
const proposals = [];
for (const line of proposalText.split(/\r?\n/)) {
  if (!/^\|\s*`P5E-/.test(line)) continue;
  const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
  if (cells.length !== 3) throw new Error(`Malformed proposed decision row: ${line}`);
  const unwrap = (value) => value.startsWith("`") && value.endsWith("`") ? value.slice(1, -1) : value;
  proposals.push({ decisionId: unwrap(cells[0]), value: unwrap(cells[1]), rationale: cells[2] });
}
if (proposals.length !== 25 || new Set(proposals.map((row) => row.decisionId)).size !== 25) {
  throw new Error(`Expected 25 unique proposed decisions, found ${proposals.length}.`);
}
if (proposals.some((row) => row.value !== "DEFER_REVIEW" || row.rationale.length < 30)) {
  throw new Error("Every proposal must be DEFER_REVIEW with a meaningful rationale.");
}

const sourceFiles = ["phase5e-project-decisions.json", "phase5e-role-decisions.json", "phase5e-skill-decisions.json"];
const sourceRecords = sourceFiles.flatMap((filename) => JSON.parse(readFileSync(join(data, filename), "utf8")).records);
const sourceById = new Map(sourceRecords.map((row) => [row.decisionId, row]));
for (const row of proposals) {
  const source = sourceById.get(row.decisionId);
  if (!source) throw new Error(`No source decision record for ${row.decisionId}.`);
  if (!source.allowedOwnerDecisions.includes(row.value)) throw new Error(`Unsupported value for ${row.decisionId}.`);
}

let worksheet = readFileSync(join(docs, "PHASE5E4_BATCH_A_OWNER_DECISION_WORKSHEET.md"), "utf8");
for (const row of proposals) {
  const markers = [
    `- **Decision ID:** \`${row.decisionId}\``,
    `- **Decision ID / production ID:** \`${row.decisionId}\``,
  ];
  const marker = markers.find((value) => worksheet.includes(value));
  if (!marker || worksheet.indexOf(marker) !== worksheet.lastIndexOf(marker)) throw new Error(`Worksheet must contain one entry for ${row.decisionId}.`);
  const start = worksheet.indexOf(marker);
  const nextItem = worksheet.indexOf("\n### ", start + marker.length);
  const nextGroup = worksheet.indexOf("\n## ", start + marker.length);
  const ends = [nextItem, nextGroup].filter((offset) => offset >= 0);
  const end = ends.length ? Math.min(...ends) : worksheet.length;
  let block = worksheet.slice(start, end);
  const undecided = /- \*\*Owner decision:\*\* `UNDECIDED`(?:; \*\*rationale:\*\* \*\(blank\)\*)?/;
  if (!undecided.test(block)) throw new Error(`Worksheet entry is not undecided or was already recorded: ${row.decisionId}.`);
  block = block.replace(undecided, "- **Owner decision:** `DEFER_REVIEW`");
  const blankRationale = /- \*\*Owner rationale:\*\* \*\(blank\)\*/;
  if (blankRationale.test(block)) block = block.replace(blankRationale, `- **Owner rationale:** ${row.rationale}`);
  else block = block.replace("- **Owner decision:** `DEFER_REVIEW`", `- **Owner decision:** \`DEFER_REVIEW\`\n- **Owner rationale:** ${row.rationale}`);
  worksheet = worksheet.slice(0, start) + block + worksheet.slice(end);
}

const replacements = [
  ["**Status:** Owner decisions not yet provided. This is a review worksheet, not an approval record.", "**Status:** Owner-approved Batch A decisions recorded: 25 `DEFER_REVIEW` entries with individual rationales. No production action is authorized."],
  [
    "The project owner alone chooses a decision. The recommendations below are for review only; they have not been copied into the owner-decision field. Each owner-decision field is `UNDECIDED` and each rationale field is blank. `UNDECIDED` is a worksheet placeholder, not a supported decision enum.",
    "The project owner alone chooses decisions. In a direct owner instruction in this session, the owner explicitly approved `DEFER_REVIEW` for all 25 Batch A entries and approved the accompanying individual rationales. Those values and rationales are recorded below. The proposed-decision document still labels itself an unapproved draft; this update relies on the later explicit owner instruction, not on the draft status or any assistant recommendation. `UNDECIDED` is a worksheet placeholder, not a supported final decision value.",
  ],
  [
    "Before recording a choice, verify the exact decision ID, entity type, and allowed value in `prisma/data/reconciliation/phase5e-{project,role,skill}-decisions.json`. Add a rationale for every final choice to preserve an audit trail; the current builder/validator does not define or enforce a rationale requirement. Confirm that the choice does not discard or detach any source ID or relationship. A choice in this worksheet does not authorize a database write or migration.",
    "The 25 recorded decision IDs, entity types, and `DEFER_REVIEW` values were checked against `prisma/data/reconciliation/phase5e-{project,role,skill}-decisions.json`; each rationale was transferred from the owner-approved proposal table. Confirm that no source ID or relationship is discarded or detached. The current builder/validator does not enforce rationale requirements. Recording these choices in this worksheet does not authorize a database write or migration.",
  ],
  [
    "- Owner decisions in this worksheet: **25 `UNDECIDED` placeholders**; no choice recorded.\n- Owner rationales: **25 blank fields**.",
    "- Owner decisions in this worksheet: **25 `DEFER_REVIEW` entries**; no undecided Batch A entry.\n- Owner rationales: **25 present**, transferred from the owner-approved proposal table.",
  ],
  [
    "This worksheet is ready for the owner to review and fill outside the authoritative evidence manifests. When the owner returns explicit choices, validate each value and ID against its entity record before recording anything in a separate reviewed artifact.",
    "The owner-approved Batch A decisions are recorded in this worksheet. The original Phase 5E register and Phase 5E.2 CSV workbook remain unchanged and pending, as required by the instruction not to alter historical manifests. This worksheet records review decisions only; it does not apply them to production.",
  ],
  [
    "- **Other Skills:** preserve all 222 production Skill IDs and all relationships, including project-skill links (39 total), question, student, and professional-evidence references. Do not fix typos, split composite text, or delete an invalid-looking value from its label alone.",
    "- **Other Skills:** preserve all 222 production Skill IDs and all relationships, including project-skill links (39 total), question, student, professional-evidence, and other downstream references. Do not fix typos, split composite text, or delete an invalid-looking value from its label alone.",
  ],
];
for (const [before, after] of replacements) {
  if (!worksheet.includes(before)) throw new Error(`Expected worksheet text not found: ${before.slice(0, 90)}`);
  worksheet = worksheet.replace(before, after);
}

writeFileSync(join(docs, "PHASE5E4_BATCH_A_OWNER_DECISION_WORKSHEET.md"), worksheet, "utf8");
console.log(JSON.stringify({ recorded: proposals.length, decision: "DEFER_REVIEW", sourceEnumChecks: proposals.length, rationalesTransferred: proposals.length }, null, 2));
