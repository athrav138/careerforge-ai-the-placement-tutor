#!/usr/bin/env node
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "prisma/data/reconciliation");
const read = (file) => JSON.parse(readFileSync(join(dir, file), "utf8"));
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const failures = [];
let checks = 0;
const assert = (condition, message) => { checks++; if (!condition) failures.push(message); };
const files = {
  projects: read("phase5e-project-decisions.json"),
  roles: read("phase5e-role-decisions.json"),
  skills: read("phase5e-skill-decisions.json"),
  roleSkills: read("phase5e-role-skill-decisions.json"),
  projectSkills: read("phase5e-project-skill-decisions.json"),
  register: read("phase5e-owner-decision-register.json"),
  checksums: read("phase5e-review-checksums.json"),
};
const phaseDChecksums = read("phase5d-manifest-checksums.json");
const canonProjects = JSON.parse(readFileSync(join(root, "prisma/data/projects/projects.json"), "utf8"));
const canonRoles = JSON.parse(readFileSync(join(root, "prisma/data/roles/roles.json"), "utf8"));
const canonSkills = JSON.parse(readFileSync(join(root, "prisma/data/skills/skills.json"), "utf8"));
const projectKeys = new Set(canonProjects.map((row) => row.key));
const roleKeys = new Set(canonRoles.map((row) => row.key));
const skillKeys = new Set(canonSkills.map((row) => row.key));
const dProjects = read("phase5d-projects.json");
const dRecommendations = read("phase5d-project-recommendations.json");
const dRoles = read("phase5d-roles.json");
const dSkills = read("phase5d-skills.json");
const dRoleSkills = read("phase5d-role-skill-relationships.json");
const pending = "PENDING_OWNER_REVIEW";
const unique = (values) => new Set(values).size === values.length;

assert(files.projects.records.length === 10, "All 10 production Projects must be represented.");
assert(files.projects.records.reduce((sum, row) => sum + row.existingRecommendationCount, 0) === 25, "Project-linked recommendation counts must total 25.");
assert(dProjects.records.reduce((sum, row) => sum + row.relationshipCounts.projectSkillJoinRows, 0) === 39, "Phase 5D per-project join counts must total 39.");
assert(dRecommendations.records.length === 25 && files.register.records.some((r) => r.entityType === "PRESERVATION_POLICY"), "All 25 recommendations must have a preservation decision.");
assert(dRecommendations.records.filter((r) => r.status === "COMPLETED").length === 2 && dRecommendations.records.filter((r) => r.status === "RECOMMENDED").length === 23, "Recommendation status counts differ from Phase 5D.");
assert(files.roles.records.length === 74, "All 74 production CareerRoles must be represented.");
assert(files.skills.records.length === 222, "All 222 production Skills must be represented.");
assert(files.roleSkills.records.length === 787, "All 787 role-skill relationship rows must be represented.");
assert(files.roleSkills.uniqueProductionPairCount === 787 && files.roleSkills.duplicateOrGroupedPairCount === 0, "Role-skill pairs must be one-to-one and unique.");
assert(files.projectSkills.records.length === 39, "All 39 project-skill relationship rows must be represented.");
assert(files.projectSkills.uniqueProductionPairCount === 39 && files.projectSkills.duplicateOrGroupedPairCount === 0, "Project-skill pairs must be one-to-one and unique.");
assert(files.roleSkills.records.reduce((sum, row) => sum + 1, 0) === dRoleSkills.records.length, "Role-skill source row accounting mismatch.");
assert(files.projectSkills.records.every((row) => dProjects.records.some((p) => p.productionProjectId === row.productionProjectId && p.projectSkillIds.includes(row.productionSkillId))), "Project-skill pair is absent from Phase 5D source manifest.");
assert(files.roles.records.every((row) => dRoles.productionRecords.some((src) => src.productionCareerRoleId === row.productionRoleId)), "Role decision references absent production role.");
assert(files.skills.records.every((row) => dSkills.productionRecords.some((src) => src.productionSkillId === row.productionSkillId)), "Skill decision references absent production skill.");
assert(files.projects.records.every((row) => dProjects.records.some((src) => src.productionProjectId === row.productionProjectId)), "Project decision references absent production project.");
assert(files.projects.records.every((row) => !row.proposedCanonicalProjectKey || projectKeys.has(row.proposedCanonicalProjectKey)), "Project decision references nonexistent canonical project key.");
assert(files.roles.records.every((row) => !row.proposedCanonicalRoleKey || roleKeys.has(row.proposedCanonicalRoleKey)), "Role decision references nonexistent canonical role key.");
assert(files.skills.records.every((row) => !row.proposedCanonicalSkillKey || skillKeys.has(row.proposedCanonicalSkillKey)), "Skill decision references nonexistent canonical skill key.");
assert(files.roleSkills.records.every((row) => (!row.proposedCanonicalRoleKey || roleKeys.has(row.proposedCanonicalRoleKey)) && (!row.proposedCanonicalSkillKey || skillKeys.has(row.proposedCanonicalSkillKey))), "Role-skill mapping references nonexistent canonical key.");
assert(files.projectSkills.records.every((row) => (!row.proposedCanonicalProjectKey || projectKeys.has(row.proposedCanonicalProjectKey)) && (!row.proposedCanonicalSkillKey || skillKeys.has(row.proposedCanonicalSkillKey))), "Project-skill mapping references nonexistent canonical key.");
assert(files.roleSkills.records.reduce((acc, row) => { acc[row.classification] = (acc[row.classification] || 0) + 1; return acc; }, {}).FULLY_MAPPABLE === 51, "Expected 51 fully mappable role-skill rows.");
const roleSkillCounts = files.roleSkills.reconciledClassificationCounts;
assert(roleSkillCounts.FULLY_MAPPABLE === 51 && roleSkillCounts.STRONG_MAPPING_REQUIRES_REVIEW === 669 && roleSkillCounts.POSSIBLE_MAPPING_REQUIRES_REVIEW === 33 && roleSkillCounts.PRODUCTION_ONLY === 34, "Exclusive role-skill reconciliation categories do not match the detailed rows.");
assert(files.roleSkills.records.filter((row) => row.unresolvedReason === "ROLE_PRODUCTION_ONLY_NO_CANONICAL_CANDIDATE").length === 27 && files.roleSkills.records.filter((row) => row.unresolvedReason === "SKILL_PRODUCTION_ONLY_NO_CANONICAL_CANDIDATE").length === 7, "Production-only role-skill endpoint counts are incorrect.");
const originalRoleClassTotals = Object.values(files.roleSkills.sourceClassificationCounts).reduce((sum, count) => sum + count, 0);
assert(originalRoleClassTotals === 787, "Phase 5D role-skill classes do not sum to 787.");
assert(Object.values(files.roleSkills.reconciledClassificationCounts).reduce((sum, count) => sum + count, 0) === 787, "Phase 5E role-skill classes do not reconcile to 787.");
assert(Object.values(files.projectSkills.classificationCounts).reduce((sum, count) => sum + count, 0) === 39, "Project-skill classes do not reconcile to 39.");
assert(files.register.totalDecisionCount === files.register.records.length && files.register.records.length === 1133, "Owner decision register item count mismatch.");
assert(unique(files.register.records.map((row) => row.decisionId)), "Decision IDs must be globally unique.");
assert(files.register.records.every((row) => row.reviewStatus === row.ownerDecision && (row.ownerDecision === pending ? row.decisionRationale === "" : row.allowedOwnerDecisions.includes(row.ownerDecision) && Boolean(row.decisionRationale?.trim()))), "Owner decision status/rationale is inconsistent with its allowed value.");
const batchDRoleRows = files.roles.records.filter((row) => ["STRONG_MATCH_REQUIRES_REVIEW", "POSSIBLE_MATCH"].includes(row.classification) && row.productionDescriptionAvailable === false);
const batchDRegisterRows = batchDRoleRows.map((row) => files.register.records.find((decision) => decision.decisionId === row.decisionId));
assert(batchDRoleRows.length === 63 && batchDRegisterRows.every((row) => row?.ownerDecision === "DEFER_REVIEW" && row.reviewStatus === "DEFER_REVIEW" && Boolean(row.decisionRationale)), "All 63 approved Batch D role decisions must be recorded as DEFER_REVIEW with rationales.");
const recordedDecisionIds = new Set(["P5E-PROJECT-project-data-analyst-sales-dashboard", "P5E-PROJECT-project-data-engineer-etl-pipeline", "P5E-PROJECT-project-data-scientist-churn-model", ...["project-backend-api-platform","project-cloud-engineer-deployment","project-cybersecurity-security-audit","project-devops-ci-pipeline","project-frontend-accessible-dashboard","project-full-stack-job-tracker","project-ml-engineer-model-service"].map((id) => `P5E-PROJECT-${id}`), "P5E-ROLE-seed-business-intelligence-analyst", "P5E-ROLE-seed-cloud-security-engineer", "P5E-ROLE-seed-fintech-engineer", "P5E-ROLE-seed-game-developer", "P5E-ROLE-seed-robotics-software-engineer", ...["cmuh37vd90003basocg5ehkmw","cmuh4b9ye0002oe0wid11ubr9","cmuh4bs8c000goe0wbife4425","cmuh4c1m9000moe0wtk7dmhoc","cmuh4cj9i000yoe0w4dowf5qp","cmuh4cvw50016oe0whqq52eyl","cmuh5473i0037nikgge55pexn","cmuh5483c003anikgbv0jxstw","cmuh54934003dnikgwl2gm6fc","cmuh549yt003gnikgml8x48x2","cmuh54c54003mnikgyxoluejg","cmuh54fwt003ynikgsab5bejk","cmuh54h7a0041nikgrujyz8z5","cmuiiu91400172cxncp0lb7l2","cmuiiucoo001a2cxnkq9ovqzd","cmuyfro8b0003v2o1mubs6rp2","seed-skill-4172da3f-c5b2-48f7-adf1-2dc4c195c968"].map((id) => `P5E-SKILL-${id}`), ...["seed-network-administrator","seed-network-engineer","seed-qa-engineer","seed-software-test-engineer","seed-system-architect","seed-technical-writer"].map((id) => `P5E-ROLE-${id}`), ...files.register.records.filter((row) => row.entityType === "CAREER_ROLE_SKILL_RELATIONSHIP" && ["seed-network-administrator","seed-network-engineer","seed-qa-engineer","seed-software-test-engineer","seed-system-architect","seed-technical-writer"].includes(row.productionCareerRoleId) && row.ownerDecision !== pending).map((row) => row.decisionId), ...batchDRoleRows.map((row) => row.decisionId)]);
const batchESkillRows = files.skills.records.filter((row) => row.classification === "STRONG_MATCH_REQUIRES_REVIEW" && row.productionCategory !== row.canonicalCategory);
const batchESkillRegisterRows = batchESkillRows.map((row) => files.register.records.find((decision) => decision.decisionId === row.decisionId));
assert(batchESkillRows.length === 29 && batchESkillRegisterRows.every((row) => row?.ownerDecision === "DEFER_REVIEW" && row.reviewStatus === "DEFER_REVIEW" && Boolean(row.decisionRationale)), "All 29 approved Batch E skill decisions must be recorded as DEFER_REVIEW with rationales.");
for (const row of batchESkillRows) recordedDecisionIds.add(row.decisionId);
const batchCSkillRows = files.skills.records.filter((row) => row.classification === "EXACT_MATCH" && row.confidence === "HIGH" && row.recommendedOwnerDecision === "APPROVE_MAPPING" && row.productionCategory === row.canonicalCategory && !row.duplicateCanonicalCandidate && row.collidingProductionSkillIds.length === 0 && row.evidence.includes("Exact normalized skill name.") && row.evidence.includes("Exact category match.") && row.evidence.includes("Canonical key is unique in repository source.") && !recordedDecisionIds.has(row.decisionId));
const batchCSkillRegisterRows = batchCSkillRows.map((row) => files.register.records.find((decision) => decision.decisionId === row.decisionId));
assert(batchCSkillRows.length === 176 && batchCSkillRegisterRows.every((row) => row?.ownerDecision === "APPROVE_MAPPING" && row.reviewStatus === "APPROVE_MAPPING" && Boolean(row.decisionRationale)), "All 176 approved Batch C skill decisions must be recorded as APPROVE_MAPPING with rationales.");
for (const row of batchCSkillRows) recordedDecisionIds.add(row.decisionId);
const batchFRoleSkillRows = files.roleSkills.records.filter((row) => row.classification === "STRONG_MAPPING_REQUIRES_REVIEW");
const batchFRoleSkillRegisterRows = batchFRoleSkillRows.map((row) => files.register.records.find((decision) => decision.decisionId === row.decisionId));
assert(batchFRoleSkillRows.length === 669 && batchFRoleSkillRegisterRows.every((row) => row?.entityType === "CAREER_ROLE_SKILL_RELATIONSHIP" && row.ownerDecision === "DEFER_REVIEW" && row.reviewStatus === "DEFER_REVIEW" && Boolean(row.decisionRationale)), "All 669 approved Batch F strong-review RoleSkill decisions must be recorded as DEFER_REVIEW with rationales.");
for (const row of batchFRoleSkillRows) recordedDecisionIds.add(row.decisionId);
const preservationPolicy = files.register.records.find((row) => row.entityType === "PRESERVATION_POLICY");
assert(Boolean(preservationPolicy), "Preservation-policy register row is missing.");
if (preservationPolicy) recordedDecisionIds.add(preservationPolicy.decisionId);
const recordedOwnerRows = files.register.records.filter((row) => recordedDecisionIds.has(row.decisionId));
assert(recordedOwnerRows.length === 1027 && recordedOwnerRows.every((row) => row.ownerDecision !== pending), "Expected 82 Batch A/B decisions, 176 Batch C decisions, 63 Batch D decisions, 29 Batch E decisions, 669 Batch F RoleSkill decisions, preservation-policy approval, and seven Batch F project decisions.");
assert(preservationPolicy?.ownerDecision === "APPROVE_PRESERVATION_POLICY" && preservationPolicy.reviewStatus === preservationPolicy.ownerDecision, "Preservation policy owner decision is not recorded as approved.");
assert(["25", "original project references", "statuses", "timestamps", "progress", "both existing completed", "prevent duplicate recommendations"].every((term) => preservationPolicy?.decisionRationale.toLowerCase().includes(term.toLowerCase())), "Preservation-policy rationale omits an approved preservation requirement.");
assert(files.register.records.filter((row) => row.ownerDecision !== pending).length === 1027, "Unexpected non-pending owner decision outside the approved Batch A/B/C/D/E/F RoleSkill and project set and preservation-policy approval.");
assert(files.register.records.filter((row) => row.entityType === "PROJECT" && ["project-backend-api-platform","project-cloud-engineer-deployment","project-cybersecurity-security-audit","project-devops-ci-pipeline","project-frontend-accessible-dashboard","project-full-stack-job-tracker","project-ml-engineer-model-service"].includes(row.productionProjectId)).every((row) => row.ownerDecision === "KEEP_LEGACY" && Boolean(row.decisionRationale)), "Approved Batch F project decisions are missing or inconsistent.");
assert(files.register.records.every((row) => row.allowedOwnerDecisions.includes(row.recommendedOwnerDecision)), "A suggested action is outside the allowed decision set.");
assert(files.register.records.filter((row) => row.entityType === "CAREER_ROLE_SKILL_RELATIONSHIP").length === 787, "Register is missing role-skill decision rows.");
assert(files.register.records.filter((row) => row.entityType === "PROJECT_SKILL_RELATIONSHIP").length === 39, "Register is missing project-skill decision rows.");
assert(files.register.records.some((row) => row.entityType === "PRESERVATION_POLICY" && row.preserveAllStatusesAndTimestamps), "Recommendation preservation policy is missing.");
const recommendationPolicy = files.register.records.find((row) => row.entityType === "PRESERVATION_POLICY");
assert(recommendationPolicy.recommendationPreservationRows.length === 25, "Policy must list every recommendation's safe preservation fields.");
assert(recommendationPolicy.recommendationPreservationRows.filter((row) => row.status === "COMPLETED").length === 2 && recommendationPolicy.recommendationPreservationRows.filter((row) => row.status === "RECOMMENDED").length === 23, "Policy recommendation statuses are not preserved.");
assert(recommendationPolicy.recommendationPreservationRows.every((row) => dRecommendations.records.some((source) => source.recommendationId === row.recommendationId && source.productionProjectId === row.originalProductionProjectId && source.status === row.status && source.createdAt === row.createdAt && source.startedAt === row.startedAt && source.completedAt === row.completedAt && source.updatedAt === row.updatedAt)), "Recommendation preservation fields differ from Phase 5D evidence.");
const reviewRecords = [files.projects.records, files.roles.records, files.skills.records, files.roleSkills.records, files.projectSkills.records, files.register.records].flat().map((row) => JSON.stringify(row)).join("\n");
assert(!/"(?:studentProfileId|email|resumeText|resumeContent|answerContent|DATABASE_URL|password|accessToken)"\s*:/i.test(reviewRecords), "Review rows contain a prohibited personal-data or secret field.");
assert(!/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(reviewRecords), "Review files contain an email address.");
assert(!reviewRecords.includes("studentProfileId"), "Review files contain a raw profile ID field/name.");
for (const [name, expected] of Object.entries(files.checksums.files)) {
  const bytes = readFileSync(join(root, name));
  assert(bytes.length === expected.bytes && hash(bytes) === expected.sha256, `Phase 5E checksum mismatch: ${name}`);
}
for (const [name, expected] of Object.entries(phaseDChecksums.files)) {
  const bytes = readFileSync(join(dir, name));
  assert(hash(bytes) === expected.sha256, `Phase 5D source manifest changed: ${name}`);
}
const checksumManifestHash = hash(readFileSync(join(dir, "phase5d-manifest-checksums.json")));
assert(checksumManifestHash === "e0569b11af3d91fb84a601db99fec3db783a384656851a67034eacd983afa457", "Phase 5D checksum manifest changed from the recorded Phase 5D integrity report.");
for (const name of Object.keys(files.checksums.files)) {
  if (!name.endsWith(".json")) continue;
  const json = readFileSync(join(root, name), "utf8");
  let valid = true; try { JSON.parse(json); } catch { valid = false; }
  assert(valid, `Invalid JSON: ${name}`);
}
if (failures.length) {
  console.error(JSON.stringify({ status: "FAIL", checks, failures }, null, 2));
  process.exitCode = 1;
} else {
  const decisionCounts = files.register.records.reduce((counts, row) => { counts[row.ownerDecision] = (counts[row.ownerDecision] || 0) + 1; return counts; }, {});
  console.log(JSON.stringify({ status: "PASS", checks, projects: 10, recommendations: 25, completed: 2, recommended: 23, roles: 74, skills: 222, roleSkillRelationships: 787, projectSkillRelationships: 39, decisionCounts, phase5dSourceManifestsUnchanged: true }, null, 2));
}
