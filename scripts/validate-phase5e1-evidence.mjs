#!/usr/bin/env node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "prisma/data/reconciliation");
const read = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const failures = [];
let checks = 0;
const assert = (condition, message) => { checks++; if (!condition) failures.push(message); };
const phaseDChecksums = read("prisma/data/reconciliation/phase5d-manifest-checksums.json");
const phaseEChecksums = read("prisma/data/reconciliation/phase5e-review-checksums.json");
const phaseE = {
  projects: read("prisma/data/reconciliation/phase5e-project-decisions.json"),
  roles: read("prisma/data/reconciliation/phase5e-role-decisions.json"),
  skills: read("prisma/data/reconciliation/phase5e-skill-decisions.json"),
  roleSkills: read("prisma/data/reconciliation/phase5e-role-skill-decisions.json"),
  projectSkills: read("prisma/data/reconciliation/phase5e-project-skill-decisions.json"),
  register: read("prisma/data/reconciliation/phase5e-owner-decision-register.json"),
};
const projectEvidence = read("prisma/data/reconciliation/phase5e1-project-evidence.json");
const excel = read("prisma/data/reconciliation/phase5e1-excel-skill-analysis.json");
const history = read("prisma/data/reconciliation/phase5e1-validation-history.json");
const evidenceChecksums = read("prisma/data/reconciliation/phase5e1-evidence-checksums.json");
const canonicalProjects = read("prisma/data/projects/projects.json");
const canonicalRoles = read("prisma/data/roles/roles.json");
const canonicalSkills = read("prisma/data/skills/skills.json");
const projectKeys = new Set(canonicalProjects.map((row) => row.key));
const roleKeys = new Set(canonicalRoles.map((row) => row.key));
const skillKeys = new Set(canonicalSkills.map((row) => row.key));
const dProject = read("prisma/data/reconciliation/phase5d-projects.json");
const dRecommendations = read("prisma/data/reconciliation/phase5d-project-recommendations.json");
const dRoles = read("prisma/data/reconciliation/phase5d-roles.json");
const dSkills = read("prisma/data/reconciliation/phase5d-skills.json");
const dRoleSkills = read("prisma/data/reconciliation/phase5d-role-skill-relationships.json");
const dProjectPairs = dProject.records.flatMap((row) => row.projectSkillIds.map((skillId) => `${row.productionProjectId}::${skillId}`));
const pending = "PENDING_OWNER_REVIEW";
const unique = (values) => new Set(values).size === values.length;

// Phase 5D and Phase 5E evidence checksums: six Phase 5D JSON files (five listed + checksum manifest self-hash), six Phase 5E decision JSON files and eight reports.
for (const [name, expected] of Object.entries(phaseDChecksums.files)) {
  const bytes = readFileSync(join(dir, name));
  assert(bytes.length === expected.bytes && digest(bytes) === expected.sha256, `Phase 5D source hash mismatch: ${name}`);
}
assert(digest(readFileSync(join(dir, "phase5d-manifest-checksums.json"))) === "e0569b11af3d91fb84a601db99fec3db783a384656851a67034eacd983afa457", "Phase 5D checksum manifest self-hash mismatch.");
for (const [name, expected] of Object.entries(phaseEChecksums.files)) {
  const bytes = readFileSync(join(root, name));
  assert(bytes.length === expected.bytes && digest(bytes) === expected.sha256, `Phase 5E source hash mismatch: ${name}`);
}
assert(digest(readFileSync(join(dir, "phase5e-review-checksums.json"))) === "928eabdf2d7be00e149a710ceecd355b8c0f16ac372b6bb5dea574da48862c49", "Phase 5E checksum manifest self-hash mismatch.");

// Exact owner decision coverage, unique IDs, pending status, source grounding, and canonical-key validity.
const expectedCounts = { PROJECT: 10, CAREER_ROLE: 74, SKILL: 222, CAREER_ROLE_SKILL_RELATIONSHIP: 787, PROJECT_SKILL_RELATIONSHIP: 39, PRESERVATION_POLICY: 1 };
const entityCounts = phaseE.register.records.reduce((counts, row) => { counts[row.entityType] = (counts[row.entityType] || 0) + 1; return counts; }, {});
assert(JSON.stringify(entityCounts) === JSON.stringify(expectedCounts), "Owner register entity coverage differs from the required 1,133 decisions.");
assert(phaseE.register.records.length === 1133 && phaseE.register.totalDecisionCount === 1133, "Owner register must contain 1,133 rows (including one preservation policy)." );
assert(unique(phaseE.register.records.map((row) => row.decisionId)), "Owner decision IDs are not unique.");
assert(phaseE.register.records.length === 1133 && new Set(phaseE.register.records.map((row) => row.decisionId)).size === 1133, "Consolidated owner register IDs/count are invalid.");
assert(phaseE.register.records.every((row) => row.reviewStatus === row.ownerDecision && (row.ownerDecision === pending ? row.decisionRationale === "" : row.allowedOwnerDecisions.includes(row.ownerDecision) && Boolean(row.decisionRationale?.trim()))), "Consolidated register owner decision/status/rationale is inconsistent.");
assert(phaseE.register.records.filter((row) => row.ownerDecision !== pending).length === 1027, "Expected 82 synchronized Batch A/B decisions, 176 Batch C decisions, 63 Batch D decisions, 29 Batch E decisions, 669 Batch F RoleSkill decisions, one preservation-policy approval, and seven Batch F project decisions.");
assert(phaseE.register.records.filter((row) => row.entityType === "PROJECT" && ["project-backend-api-platform","project-cloud-engineer-deployment","project-cybersecurity-security-audit","project-devops-ci-pipeline","project-frontend-accessible-dashboard","project-full-stack-job-tracker","project-ml-engineer-model-service"].includes(row.productionProjectId)).every((row) => row.ownerDecision === "KEEP_LEGACY" && Boolean(row.decisionRationale)), "Approved Batch F project decisions are missing or inconsistent.");
const preservationPolicyDecision = phaseE.register.records.find((row) => row.entityType === "PRESERVATION_POLICY");
assert(preservationPolicyDecision?.ownerDecision === "APPROVE_PRESERVATION_POLICY" && preservationPolicyDecision.reviewStatus === preservationPolicyDecision.ownerDecision, "Preservation-policy approval is missing or inconsistent.");
assert(["25", "original project references", "statuses", "timestamps", "progress", "both existing completed", "prevent duplicate recommendations"].every((term) => preservationPolicyDecision?.decisionRationale.toLowerCase().includes(term.toLowerCase())), "Preservation-policy rationale omits an approved preservation requirement.");
assert(phaseE.register.records.every((row) => row.allowedOwnerDecisions.includes(row.recommendedOwnerDecision)), "Recommended owner action is outside allowed decisions.");
assert(phaseE.projects.records.length === 10 && phaseE.roles.records.length === 74 && phaseE.skills.records.length === 222, "Entity decision files do not account for all source records.");
assert(phaseE.roleSkills.records.length === dRoleSkills.records.length && phaseE.roleSkills.records.length === 787, "Role-skill decision coverage mismatch.");
assert(phaseE.projectSkills.records.length === 39 && unique(phaseE.projectSkills.records.map((row) => row.relationshipId)), "Project-skill decision coverage or uniqueness mismatch.");
assert(unique(phaseE.roleSkills.records.map((row) => row.relationshipId)), "Role-skill relationship decision pairs are not unique.");
assert(phaseE.roleSkills.reconciledClassificationCounts.FULLY_MAPPABLE === 51 && phaseE.roleSkills.reconciledClassificationCounts.STRONG_MAPPING_REQUIRES_REVIEW === 669 && phaseE.roleSkills.reconciledClassificationCounts.POSSIBLE_MAPPING_REQUIRES_REVIEW === 33 && phaseE.roleSkills.reconciledClassificationCounts.PRODUCTION_ONLY === 34, "Role-skill classification totals do not equal the expected evidence partition.");
assert(Object.values(phaseE.roleSkills.reconciledClassificationCounts).reduce((a, b) => a + b, 0) === 787, "Role-skill classes do not sum to 787.");
assert(Object.values(phaseE.projectSkills.classificationCounts).reduce((a, b) => a + b, 0) === 39, "Project-skill classes do not sum to 39.");
assert(unique(dProjectPairs) && dProjectPairs.length === 39 && unique(dRoleSkills.records.map((row) => `${row.productionCareerRoleId}::${row.productionSkillId}`)), "Phase 5D relationship source pairs contain duplicates or unexpected counts.");
assert(phaseE.projectSkills.records.every((row) => dProjectPairs.includes(row.relationshipId)), "Phase 5E project-skill row not grounded in Phase 5D source.");
assert(phaseE.roleSkills.records.every((row) => dRoleSkills.records.some((source) => `${source.productionCareerRoleId}::${source.productionSkillId}` === row.relationshipId)), "Phase 5E role-skill row not grounded in Phase 5D source.");
assert(phaseE.roles.records.every((row) => dRoles.productionRecords.some((source) => source.productionCareerRoleId === row.productionRoleId)), "Role decision references no Phase 5D source.");
assert(phaseE.skills.records.every((row) => dSkills.productionRecords.some((source) => source.productionSkillId === row.productionSkillId)), "Skill decision references no Phase 5D source.");
assert(phaseE.projects.records.every((row) => dProject.records.some((source) => source.productionProjectId === row.productionProjectId)), "Project decision references no Phase 5D source.");
assert(phaseE.projects.records.every((row) => !row.proposedCanonicalProjectKey || projectKeys.has(row.proposedCanonicalProjectKey)), "Project decision uses nonexistent canonical key.");
assert(phaseE.roles.records.every((row) => !row.proposedCanonicalRoleKey || roleKeys.has(row.proposedCanonicalRoleKey)), "Role decision uses nonexistent canonical key.");
assert(phaseE.skills.records.every((row) => !row.proposedCanonicalSkillKey || skillKeys.has(row.proposedCanonicalSkillKey)), "Skill decision uses nonexistent canonical key.");
assert(phaseE.roleSkills.records.every((row) => (!row.proposedCanonicalRoleKey || roleKeys.has(row.proposedCanonicalRoleKey)) && (!row.proposedCanonicalSkillKey || skillKeys.has(row.proposedCanonicalSkillKey))), "Role-skill record uses nonexistent canonical key.");
assert(phaseE.projectSkills.records.every((row) => (!row.proposedCanonicalProjectKey || projectKeys.has(row.proposedCanonicalProjectKey)) && (!row.proposedCanonicalSkillKey || skillKeys.has(row.proposedCanonicalSkillKey))), "Project-skill record uses nonexistent canonical key.");
assert(phaseE.projects.records.every((row) => row.ownerDecision === pending), "A project decision is no longer pending.");
assert(phaseE.roles.records.every((row) => row.ownerDecision === pending), "A role decision is no longer pending.");
assert(phaseE.skills.records.every((row) => row.ownerDecision === pending), "A skill decision is no longer pending.");
assert(phaseE.roleSkills.records.every((row) => row.ownerDecision === pending), "A role-skill decision is no longer pending.");
assert(phaseE.projectSkills.records.every((row) => row.ownerDecision === pending), "A project-skill decision is no longer pending.");
assert(phaseE.register.records.filter((row) => row.entityType === "PRESERVATION_POLICY").length === 1, "Policy must be counted exactly once in the 1,133 register rows.");

// Recommendation preservation and privacy.
const policy = phaseE.register.records.find((row) => row.entityType === "PRESERVATION_POLICY");
assert(policy.recommendationPreservationRows.length === 25, "Preservation policy does not enumerate all 25 recommendation rows.");
assert(policy.recommendationPreservationRows.every((row) => dRecommendations.records.some((source) => source.recommendationId === row.recommendationId && source.productionProjectId === row.originalProductionProjectId && source.status === row.status && source.createdAt === row.createdAt && source.startedAt === row.startedAt && source.completedAt === row.completedAt && source.updatedAt === row.updatedAt)), "Recommendation ID, project reference, status, or timestamp differs from Phase 5D evidence.");
assert(policy.recommendationPreservationRows.filter((row) => row.status === "COMPLETED").length === 2 && policy.recommendationPreservationRows.filter((row) => row.status === "RECOMMENDED").length === 23, "Recommendation statuses do not retain 2 completed and 23 recommended.");
assert(policy.recommendationPreservationRows.every((row) => row.preserveOriginalProjectReference && row.preserveStatusAndProgress), "Recommendation references/status are not marked preserved.");
const reviewSerialized = JSON.stringify([phaseE, projectEvidence, excel, history]);
assert(!/studentProfileId|resumeText|resumeContent|answerContent|DATABASE_URL|accessToken|"email"\s*:/i.test(reviewSerialized), "Owner/evidence files contain a private-data or secret field.");
assert(!/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(reviewSerialized), "Owner/evidence files contain an email address.");

// Three projects and all their complete candidate evidence.
const expectedProjectIds = ["project-data-analyst-sales-dashboard", "project-data-engineer-etl-pipeline", "project-data-scientist-churn-model"];
assert(projectEvidence.records.length === 3 && JSON.stringify(projectEvidence.records.map((row) => row.productionProjectId).sort()) === JSON.stringify(expectedProjectIds.slice().sort()), "Project evidence must cover the three proposed records.");
assert(projectEvidence.records.every((row) => row.seedDescriptionHashMatchesProduction && row.legacySeed.normalizedDescriptionSha256 === row.productionEvidence.productionDescriptionSha256), "Legacy seed descriptions do not hash-match Phase 5D production evidence.");
assert(projectEvidence.records.every((row) => row.evidenceStatus === "SUFFICIENT_FOR_OWNER_REVIEW" && row.ownerDecisionRemainsPending), "Project evidence status or pending-state assertion failed.");
assert(projectEvidence.records.every((row) => row.productionEvidence.recommendationCount === phaseE.projects.records.find((decision) => decision.productionProjectId === row.productionProjectId).existingRecommendationCount), "Project recommendation counts differ from decision register.");
assert(projectEvidence.records.every((row) => row.proposedCanonicalKey && projectKeys.has(row.proposedCanonicalKey) && row.proposedCanonicalDefinition?.title && row.proposedCanonicalLearningGuide?.title && row.canonicalCandidates.length === 3), "Project evidence is missing proposed canonical definition/guide data.");
assert(projectEvidence.records.every((row) => row.canonicalCandidates.every((candidate) => projectKeys.has(candidate.canonicalKey))), "A listed canonical project candidate does not exist.");
assert(projectEvidence.records.every((row) => row.proposedCanonicalComparison.difficulty.equivalent === false), "Expected legacy/canonical difficulty discrepancies are not explicit.");
assert(projectEvidence.records.every((row) => row.proposedCanonicalComparison.scope && row.proposedCanonicalComparison.objectives && row.proposedCanonicalComparison.technologies && row.proposedCanonicalComparison.deliverables), "Project scope/objective/technology/deliverable comparison is incomplete.");
assert(projectEvidence.records.every((row) => phaseE.projects.records.find((decision) => decision.productionProjectId === row.productionProjectId).ownerDecision === pending), "Project evidence remediation changed an owner decision.");

// Both Excel records, canonical history, relation patterns, and unresolved verdict.
assert(excel.records.length === 2 && excel.result === "INSUFFICIENT_EVIDENCE", "Excel skill analysis must explicitly retain two unresolved records.");
assert(excel.records.every((row) => row.proposedCanonicalKey === "excel" && row.outcome === "INSUFFICIENT_EVIDENCE" && row.recommendedOwnerTreatment.startsWith("DEFER_BOTH")), "Excel collision handling incorrectly resolves the identity.");
assert(excel.records.reduce((sum, row) => sum + row.relationshipCount, 0) === 7 && excel.records.map((row) => row.relationshipCount).sort().join(",") === "1,6", "Excel role relationship patterns differ from Phase 5D evidence.");
assert(excel.records.every((row) => row.productionCategory !== row.canonicalSkill.category || row.canonicalSkill.category === "DATA_ANALYTICS"), "Excel category discrepancy evidence missing.");
assert(excel.records.every((row) => row.phase5eDecisionIds.every((id) => phaseE.skills.records.some((decision) => decision.decisionId === id && decision.ownerDecision === pending))), "Excel evidence is not linked to pending Phase 5E decisions.");
assert(excel.records.every((row) => row.repositoryHistory.canonicalDefinitionPresentIn14b542d && row.repositoryHistory.productionSkillIdSearchResults.length === 0), "Excel Git-history comparison incomplete or inconsistent.");
assert(excel.records.every((row) => row.missingProductionFieldsForFutureReadOnlyReview.length > 0 && row.noRawStudentDataRequired), "Future Excel read-only request is not privacy-scoped.");

// Version discrepancy and validator history explanations.
assert(history.phaseDVersionEvidence.phaseBRecordedServerVersion.startsWith("PostgreSQL 18.7"), "Phase 5B version evidence not recorded.");
assert(history.phaseDVersionEvidence.phaseDJsonField === null && history.phaseDVersionEvidence.cause.includes("overwrote rows"), "Phase 5D postgresVersion serialization defect not explained.");
assert(history.entries.find((row) => row.reportedChecks === 22) && history.entries.find((row) => row.reportedChecks === 31) && history.entries.find((row) => row.reportedChecks === 66), "Validation history must explain all three reported counts.");
assert(history.conclusions.original22CheckNamesKnown === false && history.conclusions.sourceHistoryKnown === false, "Validation history overstates evidence available for original 22 checks.");
assert(history.conclusions.noEvidenceThatChecksWereRemovedOrRenamed, "Validation history must state that removals/renames are unproven.");

// New evidence SHA-256 manifest and JSON validity.
for (const [name, expected] of Object.entries(evidenceChecksums.files)) {
  const bytes = readFileSync(join(root, name));
  assert(bytes.length === expected.bytes && digest(bytes) === expected.sha256, `Phase 5E.1 evidence checksum mismatch: ${name}`);
  if (name.endsWith(".json")) { let valid = true; try { JSON.parse(bytes.toString("utf8")); } catch { valid = false; } assert(valid, `Invalid JSON: ${name}`); }
}
assert(Object.keys(evidenceChecksums.files).length === 9, "Evidence checksum manifest must cover six reports and three JSON evidence files.");
if (failures.length) {
  console.error(JSON.stringify({ status: "FAIL", checks, failures }, null, 2));
  process.exitCode = 1;
} else {
  const decisionCounts = phaseE.register.records.reduce((counts, row) => { counts[row.ownerDecision] = (counts[row.ownerDecision] || 0) + 1; return counts; }, {});
  console.log(JSON.stringify({ status: "PASS", checks, productionConnections: 0, phase5dSourceFilesVerified: 6, phase5eDecisionJsonVerified: 6, phase5eReportsVerified: 8, ownerDecisionCount: 1133, decisionCounts, projectEvidenceRows: projectEvidence.records.length, excelSkillRows: excel.records.length, roleSkillPairs: 787, projectSkillPairs: 39, recommendationRecordsPreserved: 25, evidenceFilesChecksummed: Object.keys(evidenceChecksums.files).length }, null, 2));
}
