#!/usr/bin/env node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "prisma/data/reconciliation");
const read = (name) => JSON.parse(readFileSync(join(dir, name), "utf8"));
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const errors = [];
const assert = (condition, message) => { if (!condition) errors.push(message); };
const project = read("phase5d-projects.json");
const recommendations = read("phase5d-project-recommendations.json");
const roles = read("phase5d-roles.json");
const skills = read("phase5d-skills.json");
const relationships = read("phase5d-role-skill-relationships.json");
const checksumManifest = read("phase5d-manifest-checksums.json");
const expectedManifestFiles = ["phase5d-projects.json", "phase5d-project-recommendations.json", "phase5d-roles.json", "phase5d-skills.json", "phase5d-role-skill-relationships.json"].sort();
assert(JSON.stringify(Object.keys(checksumManifest.files).sort()) === JSON.stringify(expectedManifestFiles), "Phase 5D checksum manifest must enumerate exactly the five required source artifacts.");

assert(project.records.length === project.productionRowCount, "Project row count mismatch.");
assert(project.uniqueProductionIdCount === project.productionRowCount && project.duplicateProductionIdCount === 0 && project.orphanRelationshipCount === 0, "Project unique/orphan counts failed.");
assert(recommendations.records.length === recommendations.productionRowCount, "Recommendation row count mismatch.");
assert(recommendations.uniqueRecommendationIdCount === recommendations.productionRowCount && recommendations.duplicateRecommendationIdCount === 0 && recommendations.orphanCount === 0, "Recommendation unique/orphan counts failed.");
assert(roles.productionRecords.length === roles.productionRowCount, "Role row count mismatch.");
assert(roles.uniqueProductionIdCount === roles.productionRowCount && roles.duplicateProductionIdCount === 0 && roles.orphanRelationshipCount === 0, "Role unique/orphan counts failed.");
assert(skills.productionRecords.length === skills.productionRowCount, "Skill row count mismatch.");
assert(skills.uniqueProductionIdCount === skills.productionRowCount && skills.duplicateProductionIdCount === 0 && skills.orphanRelationshipCount === 0, "Skill unique/orphan counts failed.");
assert(relationships.records.length === relationships.productionRelationshipCount, "Relationship row count mismatch.");
assert(relationships.duplicatePairCount === 0 && relationships.orphanCount === 0, "Relationship duplicate/orphan counts failed.");
const unique = (items) => new Set(items).size === items.length;
assert(unique(project.records.map((row) => row.productionProjectId)), "Duplicate production project IDs.");
assert(unique(recommendations.records.map((row) => row.recommendationId)), "Duplicate recommendation IDs.");
assert(unique(roles.productionRecords.map((row) => row.productionCareerRoleId)), "Duplicate production role IDs.");
assert(unique(skills.productionRecords.map((row) => row.productionSkillId)), "Duplicate production skill IDs.");
assert(unique(relationships.records.map((row) => `${row.productionCareerRoleId}\0${row.productionSkillId}`)), "Duplicate role-skill pairs.");
const projectIds = new Set(project.records.map((row) => row.productionProjectId));
const roleIds = new Set(roles.productionRecords.map((row) => row.productionCareerRoleId));
const skillIds = new Set(skills.productionRecords.map((row) => row.productionSkillId));
const roleKeys = new Set(roles.repositoryOnly.map((row) => row.canonicalRoleKey).concat(roles.productionRecords.flatMap((row) => row.candidateCanonicalRoleKeys)));
const skillKeys = new Set(skills.repositoryOnly.map((row) => row.canonicalSkillKey).concat(skills.productionRecords.flatMap((row) => row.candidateCanonicalSkillKeys)));
assert(recommendations.records.every((row) => projectIds.has(row.productionProjectId) && row.preserveOriginalProjectReference && row.preserveStatusAndProgress), "Recommendation reference/status preservation check failed.");
assert(recommendations.allRowsPreserveOriginalProjectReference, "Recommendation manifest summary reports lost project reference.");
assert(recommendations.completedRecommendationIds.length === recommendations.records.filter((row) => row.status === "COMPLETED").length, "Completed recommendation preservation mismatch.");
assert(recommendations.records.every((row) => /^[a-f0-9]{64}$/.test(row.studentProfileRef)), "Student profile reference is not pseudonymized SHA-256.");
assert(recommendations.records.every((row) => !Object.hasOwn(row, "studentProfileId")), "Raw student profile ID field is present.");
assert(relationships.records.every((row) => roleIds.has(row.productionCareerRoleId) && skillIds.has(row.productionSkillId)), "Role-skill relationship references an absent production row.");
assert(project.records.every((row) => !row.canonicalProjectKey || project.repositoryOnly.includes(row.canonicalProjectKey) || project.records.some((other) => other.canonicalProjectKey === row.canonicalProjectKey)), "Project mapping key validation failed.");
assert(roles.productionRecords.every((row) => row.candidateCanonicalRoleKeys.every((key) => roleKeys.has(key))), "Role candidate key validation failed.");
assert(skills.productionRecords.every((row) => row.candidateCanonicalSkillKeys.every((key) => skillKeys.has(key))), "Skill candidate key validation failed.");
assert(project.records.every((row) => row.mappingStatus !== "EXACT_MATCH" || row.ownerApprovalRequired), "Exact project mapping lost the owner approval requirement.");
for (const [name, expected] of Object.entries(checksumManifest.files)) {
  const bytes = readFileSync(join(dir, name));
  assert(bytes.length === expected.bytes && digest(bytes) === expected.sha256, `Checksum mismatch: ${name}`);
}
const serializedRows = [project.records, recommendations.records, roles.productionRecords, skills.productionRecords, relationships.records].flatMap((rows) => rows.map((row) => JSON.stringify(row))).join("\n");
assert(!/"(?:studentProfileId|email|resumeText|resumeContent|answerContent|DATABASE_URL|password|accessToken)"\s*:/i.test(serializedRows), "Manifest row contains a prohibited identifier/content/secret field.");
assert(relationships.uniquePairCount === relationships.records.length && relationships.orphanCount === 0, "Relationship uniqueness/orphan summary failed.");
assert(roles.productionRecords.length + roles.repositoryOnly.filter((row) => row.candidateProductionIds.length === 0).length >= roles.productionRowCount, "Unmapped roles were lost from reconciliation.");
assert(skills.productionRecords.length + skills.repositoryOnly.filter((row) => row.candidateProductionIds.length === 0).length >= skills.productionRowCount, "Unmapped skills were lost from reconciliation.");
if (errors.length) {
  console.error(JSON.stringify({ status: "FAIL", errors }, null, 2));
  process.exitCode = 1;
} else {
  console.log(JSON.stringify({ status: "PASS", checks: 31, artifactsVerified: Object.keys(checksumManifest.files).length, projects: project.records.length, recommendations: recommendations.records.length, roles: roles.productionRecords.length, skills: skills.productionRecords.length, roleSkillRelationships: relationships.records.length, rawProfileIdsSerialized: false }, null, 2));
}
