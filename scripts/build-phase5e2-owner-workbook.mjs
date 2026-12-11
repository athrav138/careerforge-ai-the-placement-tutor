#!/usr/bin/env node
/** Build spreadsheet-safe Phase 5E.2 owner decision batches from immutable evidence. */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const base = join(root, "prisma/data/reconciliation");
const output = join(base, "owner-review");
const docsDir = join(root, "docs");
const read = (name) => JSON.parse(readFileSync(join(base, name), "utf8"));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const phase5d = {
  projects: read("phase5d-projects.json"), recommendations: read("phase5d-project-recommendations.json"),
  roles: read("phase5d-roles.json"), skills: read("phase5d-skills.json"),
  roleSkills: read("phase5d-role-skill-relationships.json"),
};
const phase5e = {
  projects: read("phase5e-project-decisions.json"), roles: read("phase5e-role-decisions.json"),
  skills: read("phase5e-skill-decisions.json"), roleSkills: read("phase5e-role-skill-decisions.json"),
  projectSkills: read("phase5e-project-skill-decisions.json"), register: read("phase5e-owner-decision-register.json"),
};
if (phase5e.register.records.some((row) => row.ownerDecision !== "PENDING_OWNER_REVIEW")) {
  throw new Error("Refusing to rebuild Phase 5E.2 worksheets: the consolidated register contains recorded owner decisions. Preserve and reconcile them explicitly first.");
}
const phase5e1Projects = read("phase5e1-project-evidence.json");
const phase5e1Excel = read("phase5e1-excel-skill-analysis.json");
const pending = "PENDING_OWNER_REVIEW";
const columns = [
  "Decision ID", "Entity type", "Production ID", "Production name or relationship description",
  "Proposed canonical key", "Proposed canonical name", "Evidence summary", "Evidence reference",
  "Mapping confidence", "Existing relationship count", "Data preservation impact",
  "Recommended review action", "Owner decision", "Owner rationale", "Additional evidence required",
];
const evidenceRef = (filename, pointer) => `prisma/data/reconciliation/${filename}#${pointer}`;
const listText = (value) => Array.isArray(value) ? value.join("; ") : value == null ? "" : String(value);
const decisionItem = (data) => ({ ...data, ownerDecision: pending, ownerRationale: "" });
const rowsById = new Map(phase5d.projects.records.map((row, index) => [row.productionProjectId, { row, index }]));
const roleRowsById = new Map(phase5d.roles.productionRecords.map((row, index) => [row.productionCareerRoleId, { row, index }]));
const skillRowsById = new Map(phase5d.skills.productionRecords.map((row, index) => [row.productionSkillId, { row, index }]));
const phase5dRoleSkillIndex = new Map(phase5d.roleSkills.records.map((row, index) => [`${row.productionCareerRoleId}::${row.productionSkillId}`, index]));
const roleRelationshipCounts = (row) => row.relationshipCounts.legacyJoinRoleSkillRows;
const skillRelationshipCount = (row) => row.relationshipCounts.legacyRoleSkillRows + row.relationshipCounts.legacyProjectSkillRows;

const projectById = new Map(phase5e.projects.records.map((row) => [row.productionProjectId, row]));
const projectEvidenceById = new Map(phase5e1Projects.records.map((row) => [row.productionProjectId, row]));
const highImpactExcelIds = new Set(phase5e1Excel.records.map((row) => row.productionSkillId));
const highImpactProductionRoleIds = new Set(phase5d.roles.productionRecords.filter((row) => row.classification === "PRODUCTION_ONLY").map((row) => row.productionCareerRoleId));
const highImpactProductionSkillIds = new Set(phase5d.skills.productionRecords.filter((row) => row.classification === "PRODUCTION_ONLY").map((row) => row.productionSkillId));

const batchRows = { A: [], B: [], C: [], D: [], E: [], F: [] };
for (const [index, row] of phase5e.projects.records.entries()) {
  const source = rowsById.get(row.productionProjectId);
  const enriched = projectEvidenceById.get(row.productionProjectId);
  const isProbable = row.phase5dMappingStatus === "PROBABLE_MATCH";
  const target = isProbable ? "A" : "F";
  const description = [row.productionTitle, row.canonicalTitle].filter(Boolean).join(" ↔ ");
  const comparison = enriched ? `Legacy description hash matches seed: ${enriched.seedDescriptionHashMatchesProduction}. Seed says: ${enriched.legacySeed.description} Canonical scope: ${enriched.proposedCanonicalDefinition?.description || "none"} Difficulty equivalent: ${enriched.proposedCanonicalComparison?.difficulty?.equivalent ?? "n/a"}; legacy/canonical hours ${enriched.legacySeed.estimatedDurationHours}/${enriched.proposedCanonicalDefinition?.estimatedHours ?? "n/a"}.` : "No supported canonical candidate in Phase 5D.";
  batchRows[target].push(decisionItem({
    decisionId: row.decisionId, entityType: "PROJECT", productionId: row.productionProjectId,
    productionNameOrRelationshipDescription: description,
    proposedCanonicalKey: row.proposedCanonicalProjectKey || "", proposedCanonicalName: row.canonicalTitle || "",
    evidenceSummary: `${row.phase5dMappingStatus}. ${comparison} Recommendation rows: ${row.existingRecommendationCount}. Phase 5D evidence: ${listText(row.mappingEvidence)} ${enriched?.missingOrConflictingEvidence?.join(" ") || ""}`,
    evidenceReference: enriched ? evidenceRef("phase5e1-project-evidence.json", `/records/${phase5e1Projects.records.indexOf(enriched)}`) : evidenceRef("phase5e-project-decisions.json", `/records/${index}`),
    mappingConfidence: row.phase5dMappingStatus,
    existingRelationshipCount: `recommendations=${row.existingRecommendationCount}; project-skill-links=${source?.row.relationshipCounts.projectSkillJoinRows ?? 0}`,
    dataPreservationImpact: "Preserve Project ID, all project-skill links, and every recommendation FK/status/timestamp.",
    recommendedReviewAction: isProbable ? "Compare scope, difficulty, duration, skills, and outcomes; choose an allowed Project decision." : "Review whether to keep this unsupported record as legacy or defer; do not replace it.",
    ownerRationale: "",
    additionalEvidenceRequired: listText(row.additionalEvidenceNeeded),
  }));
}

for (const [index, row] of phase5e.roles.records.entries()) {
  const source = roleRowsById.get(row.productionRoleId);
  const isProductionOnly = highImpactProductionRoleIds.has(row.productionRoleId);
  const exact = row.classification === "EXACT_MATCH";
  const target = isProductionOnly ? "A" : exact ? "B" : "D";
  batchRows[target].push(decisionItem({
    decisionId: row.decisionId, entityType: "CAREER_ROLE", productionId: row.productionRoleId,
    productionNameOrRelationshipDescription: row.productionTitle,
    proposedCanonicalKey: row.proposedCanonicalRoleKey || "", proposedCanonicalName: row.canonicalTitle || "",
    evidenceSummary: `${row.classification}; production domain=${row.productionDomain}; canonical family=${row.canonicalFamily || "n/a"}. ${listText(row.evidence)}`,
    evidenceReference: evidenceRef("phase5e-role-decisions.json", `/records/${index}`),
    mappingConfidence: row.confidence || row.classification,
    existingRelationshipCount: `role-skill-links=${roleRelationshipCounts(source.row)}; projects=${source.row.relationshipCounts.projectsUsingAsPrimary}; student-targets=${source.row.relationshipCounts.studentTargetProfiles}`,
    dataPreservationImpact: "Preserve CareerRole ID and all 787 source role-skill pairs.",
    recommendedReviewAction: exact ? "Review exact title/seed/description/skill evidence; decide explicitly." : isProductionOnly ? "Decide whether this production-only role remains supported; retain ID and linked pairs." : "Compare scope, domain, and mapped skill set; decide explicitly or defer.",
    ownerRationale: "",
    additionalEvidenceRequired: listText(row.additionalEvidenceNeeded),
  }));
}

for (const [index, row] of phase5e.skills.records.entries()) {
  const source = skillRowsById.get(row.productionSkillId);
  const isExcel = highImpactExcelIds.has(row.productionSkillId);
  const productionOnly = highImpactProductionSkillIds.has(row.productionSkillId);
  const exact = row.classification === "EXACT_MATCH";
  const target = isExcel || productionOnly ? "A" : exact ? "C" : "E";
  const extra = isExcel ? "Excel identity conflict: both production IDs propose canonical key excel; preserve both and defer." : "";
  batchRows[target].push(decisionItem({
    decisionId: row.decisionId, entityType: "SKILL", productionId: row.productionSkillId,
    productionNameOrRelationshipDescription: row.productionName,
    proposedCanonicalKey: row.proposedCanonicalSkillKey || "", proposedCanonicalName: row.canonicalName || "",
    evidenceSummary: `${row.classification}; production category=${row.productionCategory}; canonical category=${row.canonicalCategory || "n/a"}. ${listText(row.evidence)} ${extra}`,
    evidenceReference: isExcel ? evidenceRef("phase5e1-excel-skill-analysis.json", `/records/${phase5e1Excel.records.findIndex((item) => item.productionSkillId === row.productionSkillId)}`) : evidenceRef("phase5e-skill-decisions.json", `/records/${index}`),
    mappingConfidence: row.confidence || row.classification,
    existingRelationshipCount: `role-skill-links=${row.relationshipCounts.legacyRoleSkillRows}; project-skill-links=${row.relationshipCounts.legacyProjectSkillRows}; other recorded links=${row.relationshipCounts.studentSkillRows + row.relationshipCounts.skillGapRows + row.relationshipCounts.questionRows + row.relationshipCounts.githubEvidenceRows + row.relationshipCounts.linkedInRows + row.relationshipCounts.professionalEvidenceRows}`,
    dataPreservationImpact: "Preserve Skill ID and every existing role, project, and downstream reference; never merge by name alone.",
    recommendedReviewAction: isExcel ? "Review both Excel IDs together; choose defer until identity evidence is sufficient." : productionOnly ? "Decide whether to keep this production-only Skill; retain all references." : exact ? "Review exact name/category candidate; make an explicit owner decision." : "Review alias/category differences and evidence; decide explicitly or defer.",
    ownerRationale: "",
    additionalEvidenceRequired: listText(row.additionalEvidenceNeeded),
  }));
}

for (const [index, row] of phase5e.roleSkills.records.entries()) {
  const source = phase5d.roleSkills.records[phase5dRoleSkillIndex.get(row.relationshipId)];
  const count = row.classification === "FULLY_MAPPABLE" ? "EXACT_ENDPOINT_CANDIDATE" : row.classification;
  batchRows.F.push(decisionItem({
    decisionId: row.decisionId, entityType: "CAREER_ROLE_SKILL_RELATIONSHIP",
    productionId: row.relationshipId,
    productionNameOrRelationshipDescription: `${row.productionRoleTitle} — ${row.productionSkillName}`,
    proposedCanonicalKey: [row.proposedCanonicalRoleKey, row.proposedCanonicalSkillKey].filter(Boolean).join("; "),
    proposedCanonicalName: [row.proposedCanonicalRoleKey, row.proposedCanonicalSkillKey].filter(Boolean).join("; "),
    evidenceSummary: `Production pair ${row.productionCareerRoleId} → ${row.productionSkillId}; Phase 5D class ${source.classification}; owner review class ${row.classification}${row.unresolvedReason ? ` (${row.unresolvedReason})` : ""}.`,
    evidenceReference: evidenceRef("phase5d-role-skill-relationships.json", `/records/${phase5dRoleSkillIndex.get(row.relationshipId)}`),
    mappingConfidence: count,
    existingRelationshipCount: "1 production pair",
    dataPreservationImpact: "Preserve this exact role-skill pair. Do not discard, duplicate, reassign, or invent proficiency/importance values.",
    recommendedReviewAction: row.classification === "FULLY_MAPPABLE" ? "Review the pair after both endpoint decisions; mapping remains pending." : row.classification === "PRODUCTION_ONLY" ? "Keep the legacy pair unless both endpoint disposition and relationship handling are explicitly decided." : "Resolve both endpoint decisions first; preserve the original pair meanwhile.",
    ownerRationale: "",
    additionalEvidenceRequired: row.unresolvedReason ? "Owner decides whether to retain as a production-only relationship; canonical key absent for one endpoint." : "Use the separate role and Skill decisions before selecting an explicit relationship action.",
  }));
}

for (const [index, row] of phase5e.projectSkills.records.entries()) {
  const sourceProject = phase5d.projects.records.find((project) => project.productionProjectId === row.productionProjectId);
  batchRows.F.push(decisionItem({
    decisionId: row.decisionId, entityType: "PROJECT_SKILL_RELATIONSHIP",
    productionId: row.relationshipId,
    productionNameOrRelationshipDescription: `${row.productionProjectTitle} — ${row.productionSkillName}`,
    proposedCanonicalKey: [row.proposedCanonicalProjectKey, row.proposedCanonicalSkillKey].filter(Boolean).join("; "),
    proposedCanonicalName: [row.proposedCanonicalProjectKey, row.proposedCanonicalSkillKey].filter(Boolean).join("; "),
    evidenceSummary: `Production pair ${row.productionProjectId} → ${row.productionSkillId}; project=${row.projectMappingStatus}; skill=${row.skillMappingStatus}; class=${row.classification}.`,
    evidenceReference: evidenceRef("phase5e-project-skill-decisions.json", `/records/${index}`),
    mappingConfidence: row.classification,
    existingRelationshipCount: `1 pair; ${sourceProject?.relationshipCounts.projectRecommendationRows || 0} project recommendations remain on original project`,
    dataPreservationImpact: "Preserve this exact Project-Skill pair and original Project ID; recommendation references remain attached.",
    recommendedReviewAction: row.classification === "PRODUCTION_ONLY" ? "Decide whether to retain this legacy relationship; do not drop it." : "Resolve Project and Skill identities first; preserve the original pair meanwhile.",
    ownerRationale: "",
    additionalEvidenceRequired: listText(row.additionalEvidenceNeeded),
  }));
}

const recommendationPolicy = phase5e.register.records.find((row) => row.entityType === "PRESERVATION_POLICY");
if (!recommendationPolicy) throw new Error("Phase 5E recommendation preservation policy missing.");
batchRows.F.push(decisionItem({
  decisionId: recommendationPolicy.decisionId, entityType: "PRESERVATION_POLICY",
  productionId: "ALL_25_PROJECT_RECOMMENDATIONS",
  productionNameOrRelationshipDescription: recommendationPolicy.subject,
  proposedCanonicalKey: "", proposedCanonicalName: "",
  evidenceSummary: `25 recommendation records: 23 RECOMMENDED, 2 COMPLETED; original Project IDs, statuses, and timestamps enumerated in the authoritative Phase 5E policy.`,
  evidenceReference: evidenceRef("phase5e-owner-decision-register.json", `/records/${phase5e.register.records.indexOf(recommendationPolicy)}`),
  mappingConfidence: "PRESERVATION_POLICY",
  existingRelationshipCount: "25 recommendations",
  dataPreservationImpact: "Preserve all 25 IDs and original Project FKs, statuses, timestamps; the two COMPLETED rows stay completed.",
  recommendedReviewAction: "Review and explicitly accept or defer this preservation invariant.",
  ownerRationale: "",
  additionalEvidenceRequired: "A separate migration plan and backup/recovery gate remain required before production work.",
}));

const expectedBatchCounts = { A: 25, B: 6, C: 176, D: 63, E: 29, F: 834 };
const batchFileNames = {
  A: "batch-a-high-impact-decisions.csv", B: "batch-b-exact-role-decisions.csv",
  C: "batch-c-exact-skill-decisions.csv", D: "batch-d-role-review-decisions.csv",
  E: "batch-e-skill-review-decisions.csv", F: "batch-f-unresolved-records.csv",
};
const escape = (value) => {
  let text = value == null ? "" : Array.isArray(value) ? value.join("; ") : String(value);
  if (/^[=+@\-\t\r]/.test(text)) text = "'" + text;
  return `"${text.replace(/"/g, '""')}"`;
};
const csv = (rows) => "\uFEFF" + [columns, ...rows.map((row) => columns.map((column) => {
  const keys = {
    "Decision ID": "decisionId", "Entity type": "entityType", "Production ID": "productionId",
    "Production name or relationship description": "productionNameOrRelationshipDescription",
    "Proposed canonical key": "proposedCanonicalKey", "Proposed canonical name": "proposedCanonicalName",
    "Evidence summary": "evidenceSummary", "Evidence reference": "evidenceReference",
    "Mapping confidence": "mappingConfidence", "Existing relationship count": "existingRelationshipCount",
    "Data preservation impact": "dataPreservationImpact", "Recommended review action": "recommendedReviewAction",
    "Owner decision": "ownerDecision", "Owner rationale": "ownerRationale", "Additional evidence required": "additionalEvidenceRequired",
  };
  return escape(row[keys[column]]);
}).join(","))].map((line) => Array.isArray(line) ? line.join(",") : line).join("\r\n") + "\r\n";

mkdirSync(output, { recursive: true });
const fileHashes = {};
for (const [batch, filename] of Object.entries(batchFileNames)) {
  if (batchRows[batch].length !== expectedBatchCounts[batch]) throw new Error(`Batch ${batch} count mismatch: ${batchRows[batch].length}`);
  const bytes = Buffer.from(csv(batchRows[batch]), "utf8");
  writeFileSync(join(output, filename), bytes);
  fileHashes[`prisma/data/reconciliation/owner-review/${filename}`] = { sha256: sha(bytes), bytes: bytes.length, decisions: batchRows[batch].length };
}
const allRows = Object.values(batchRows).flat();
const states = allRows.reduce((counts, row) => { counts[row.ownerDecision] = (counts[row.ownerDecision] || 0) + 1; return counts; }, {});
const progressLines = [
  ["Metric", "Value"], ["Total decisions", allRows.length], ["Pending decisions", states[pending] || 0],
  ["Approved decisions", 0], ["Rejected decisions", 0], ["Deferred decisions", 0],
  ["Decisions awaiting additional evidence", allRows.filter((row) => row.additionalEvidenceRequired).length],
  ["Completion percentage", "0%"],
];
const progressBytes = Buffer.from("\uFEFF" + progressLines.map((row) => row.map(escape).join(",")).join("\r\n") + "\r\n", "utf8");
writeFileSync(join(output, "owner-review-progress.csv"), progressBytes);
fileHashes["prisma/data/reconciliation/owner-review/owner-review-progress.csv"] = { sha256: sha(progressBytes), bytes: progressBytes.length, decisions: 0 };

const checksumItems = { ...fileHashes };
const guidePath = join(docsDir, "PHASE5E2_OWNER_REVIEW_WORKBOOK_GUIDE.md");
const guideBytes = readFileSync(guidePath);
checksumItems["docs/PHASE5E2_OWNER_REVIEW_WORKBOOK_GUIDE.md"] = { sha256: sha(guideBytes), bytes: guideBytes.length };
const checksumBytes = Buffer.from(JSON.stringify({ algorithm: "SHA-256", files: checksumItems, selfChecksum: "Omitted; report separately." }, null, 2) + "\n", "utf8");
writeFileSync(join(output, "owner-review-checksums.json"), checksumBytes);
const phaseECounts = phase5e.register.records.reduce((counts, row) => { counts[row.decisionId] = (counts[row.decisionId] || 0) + 1; return counts; }, {});
const worksheetCounts = allRows.reduce((counts, row) => { counts[row.decisionId] = (counts[row.decisionId] || 0) + 1; return counts; }, {});
console.log(JSON.stringify({
  batchCounts: Object.fromEntries(Object.entries(batchRows).map(([key, rows]) => [key, rows.length])),
  totalDecisionRows: allRows.length,
  uniqueDecisionIds: new Set(allRows.map((row) => row.decisionId)).size,
  everyAuthoritativeDecisionOnce: phase5e.register.records.length === allRows.length && phase5e.register.records.every((row) => worksheetCounts[row.decisionId] === 1 && phaseECounts[row.decisionId] === 1),
  pendingCounts: states,
  awaitingAdditionalEvidence: allRows.filter((row) => row.additionalEvidenceRequired).length,
  progress: { total: allRows.length, pending: states[pending] || 0, approved: 0, rejected: 0, deferred: 0, completion: "0%" },
  checksums: fileHashes,
  checksumManifestSelfSha256: sha(checksumBytes),
}, null, 2));
