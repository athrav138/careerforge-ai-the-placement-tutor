#!/usr/bin/env node
/** Validate Phase 5E.2 review CSVs against the authoritative Phase 5E register. */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const base = join(root, "prisma/data/reconciliation");
const out = join(base, "owner-review");
const json = (path) => JSON.parse(readFileSync(path, "utf8"));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const fail = (message) => { throw new Error(message); };

function parseCsv(path) {
  let input = readFileSync(path, "utf8").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [], cell = "", quoted = false;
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
  if (quoted) fail(`Unclosed quoted field in ${path}`);
  if (cell.length || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); }
  return rows.filter((r) => !(r.length === 1 && r[0] === ""));
}

function resolvePointer(document, pointer, label) {
  if (!pointer || pointer === "") return document;
  if (!pointer.startsWith("/")) fail(`Invalid JSON Pointer for ${label}: ${pointer}`);
  return pointer.slice(1).split("/").reduce((value, raw) => {
    const key = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    if (value == null || !(key in Object(value))) fail(`Unresolvable JSON Pointer for ${label}: ${pointer}`);
    return value[key];
  }, document);
}

const manifest = json(join(out, "owner-review-checksums.json"));
const expectedBatches = {
  "batch-a-high-impact-decisions.csv": 25,
  "batch-b-exact-role-decisions.csv": 6,
  "batch-c-exact-skill-decisions.csv": 176,
  "batch-d-role-review-decisions.csv": 63,
  "batch-e-skill-review-decisions.csv": 29,
  "batch-f-unresolved-records.csv": 834,
};
const columns = ["Decision ID", "Entity type", "Production ID", "Production name or relationship description", "Proposed canonical key", "Proposed canonical name", "Evidence summary", "Evidence reference", "Mapping confidence", "Existing relationship count", "Data preservation impact", "Recommended review action", "Owner decision", "Owner rationale", "Additional evidence required"];
const projectRecommendationColumns = [...columns, "Proposed owner decision", "Proposed rationale"];
const skillRecommendationColumns = [...columns, "Proposed owner decision", "Proposed rationale"];
const roleRecommendationColumns = [...columns, "Proposed owner decision", "Proposed rationale"];
const skillReviewRecommendationColumns = [...columns, "Proposed owner decision", "Proposed rationale"];
const authoritative = json(join(base, "phase5e-owner-decision-register.json"));
const authoritativeIds = authoritative.records.map((r) => r.decisionId);
const authoritativeById = new Map(authoritative.records.map((r) => [r.decisionId, r]));
const skillSourceById = new Map(json(join(base, "phase5e-skill-decisions.json")).records.map((r) => [r.decisionId, r]));
const roleSourceById = new Map(json(join(base, "phase5e-role-decisions.json")).records.map((r) => [r.decisionId, r]));
const relationshipSourceById = new Map(json(join(base, "phase5e-role-skill-decisions.json")).records.map((r) => [r.decisionId, r]));
const projectSkillSourceById = new Map(json(join(base, "phase5e-project-skill-decisions.json")).records.map((r) => [r.decisionId, r]));
const canonicalRolesByKey = new Map(json(join(root, "prisma/data/roles/roles.json")).map((r) => [r.key, r]));
const idCounts = new Map();
const evidenceCache = new Map();
let total = 0;
let projectRecommendationCount = 0;
const projectRecommendationIds = new Set();
let skillRecommendationCount = 0;
const skillRecommendationIds = new Set();
const skillRecommendationKeys = new Set();
let roleRecommendationCount = 0;
const roleRecommendationIds = new Set();
const roleRecommendationKeys = new Set();
let skillReviewRecommendationCount = 0;
const skillReviewRecommendationIds = new Set();
const skillReviewRecommendationKeys = new Set();
let relationshipReviewRecommendationCount = 0;
const relationshipReviewRecommendationIds = new Set();
const relationshipReviewRecommendationCounts = new Map();
let relationshipCanonicalPairsPresent = 0;
let pendingRoleSkillRecommendationCount = 0;
const pendingRoleSkillRecommendationIds = new Set();
const pendingRoleSkillRecommendationCounts = new Map();
let projectSkillRecommendationCount = 0;
const projectSkillRecommendationIds = new Set();
const projectSkillRecommendationCounts = new Map();
const countsByBatch = {};
const workbookStatusCounts = new Map();
const noSensitivePatterns = [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i, /(?:postgres(?:ql)?:\/\/|DATABASE_URL\s*=|password\s*[:=])/i];

for (const [filename, expectedCount] of Object.entries(expectedBatches)) {
  const path = join(out, filename);
  const rows = parseCsv(path);
  const header = rows.shift();
  const expectedColumns = filename === "batch-f-unresolved-records.csv" ? projectRecommendationColumns
    : filename === "batch-c-exact-skill-decisions.csv" ? skillRecommendationColumns
      : filename === "batch-d-role-review-decisions.csv" ? roleRecommendationColumns
        : filename === "batch-e-skill-review-decisions.csv" ? skillReviewRecommendationColumns : columns;
  if (JSON.stringify(header) !== JSON.stringify(expectedColumns)) fail(`Unexpected columns in ${filename}`);
  if (rows.length !== expectedCount) fail(`${filename}: expected ${expectedCount} decisions, found ${rows.length}`);
  countsByBatch[filename] = rows.length;
  for (const row of rows) {
    if (row.length !== expectedColumns.length) fail(`${filename}: row width ${row.length}, expected ${expectedColumns.length}`);
    const record = Object.fromEntries(expectedColumns.map((c, i) => [c, row[i]]));
    if (!record["Decision ID"]) fail(`${filename}: blank Decision ID`);
    idCounts.set(record["Decision ID"], (idCounts.get(record["Decision ID"]) || 0) + 1);
    const ownerRecord = authoritativeById.get(record["Decision ID"]);
    if (!ownerRecord) fail(`${record["Decision ID"]}: no consolidated register record`);
    if (record["Owner decision"] !== ownerRecord.ownerDecision) fail(`${record["Decision ID"]}: worksheet decision differs from consolidated register`);
    if (record["Owner rationale"] !== ownerRecord.decisionRationale) fail(`${record["Decision ID"]}: worksheet rationale differs from consolidated register`);
    if (ownerRecord.reviewStatus !== ownerRecord.ownerDecision) fail(`${record["Decision ID"]}: reviewStatus differs from ownerDecision`);
    if (ownerRecord.ownerDecision === "PENDING_OWNER_REVIEW") {
      if (ownerRecord.decisionRationale !== "") fail(`${record["Decision ID"]}: pending owner rationale must remain blank`);
    } else {
      if (!ownerRecord.allowedOwnerDecisions.includes(ownerRecord.ownerDecision)) fail(`${record["Decision ID"]}: owner decision is outside the consolidated record enum`);
      if (!ownerRecord.decisionRationale.trim()) fail(`${record["Decision ID"]}: recorded owner decision lacks rationale`);
    }
    if (filename === "batch-d-role-review-decisions.csv") {
      const roleSource = roleSourceById.get(record["Decision ID"]);
      if (!roleSource || record["Entity type"] !== "CAREER_ROLE" || ownerRecord.entityType !== "CAREER_ROLE" || record["Production ID"] !== roleSource.productionRoleId || ownerRecord.productionRoleId !== roleSource.productionRoleId) fail(`${record["Decision ID"]}: Batch D role identity does not match its source records`);
      if (!["STRONG_MATCH_REQUIRES_REVIEW", "POSSIBLE_MATCH"].includes(roleSource.classification) || roleSource.productionDescriptionAvailable !== false || roleSource.manyToOneCandidateConflict) fail(`${record["Decision ID"]}: Batch D source is outside the review-only evidence criteria`);
      if (!ownerRecord.allowedOwnerDecisions.includes(record["Proposed owner decision"]) || record["Proposed owner decision"] !== "DEFER_REVIEW" || roleSource.recommendedOwnerDecision !== "DEFER_REVIEW") fail(`${record["Decision ID"]}: invalid Batch D proposed decision`);
      if (record["Proposed canonical key"] !== roleSource.proposedCanonicalRoleKey || record["Proposed canonical name"] !== roleSource.canonicalTitle) fail(`${record["Decision ID"]}: Batch D canonical proposal differs from source evidence`);
      if (!record["Proposed rationale"]?.trim() || !record["Proposed rationale"].includes(roleSource.productionRoleId) || !record["Proposed rationale"].includes(roleSource.proposedCanonicalRoleKey)) fail(`${record["Decision ID"]}: Batch D item-specific rationale is missing source identity details`);
      if (ownerRecord.ownerDecision === "PENDING_OWNER_REVIEW") {
        if (record["Owner decision"] !== "PENDING_OWNER_REVIEW" || record["Owner rationale"] !== "") fail(`${record["Decision ID"]}: pending Batch D owner fields must remain blank`);
      } else if (ownerRecord.ownerDecision !== record["Proposed owner decision"] || ownerRecord.decisionRationale !== record["Proposed rationale"]) {
        fail(`${record["Decision ID"]}: recorded Batch D decision differs from its proposed decision`);
      }
      roleRecommendationCount++;
      roleRecommendationIds.add(record["Decision ID"]);
      roleRecommendationKeys.add(roleSource.proposedCanonicalRoleKey);
    } else if (filename === "batch-c-exact-skill-decisions.csv") {
      const skillSource = skillSourceById.get(record["Decision ID"]);
      if (!skillSource || record["Entity type"] !== "SKILL" || ownerRecord.entityType !== "SKILL" || record["Production ID"] !== skillSource.productionSkillId || ownerRecord.productionSkillId !== skillSource.productionSkillId) fail(`${record["Decision ID"]}: Batch C skill identity does not match its source records`);
      if (skillSource.classification !== "EXACT_MATCH" || skillSource.confidence !== "HIGH" || skillSource.recommendedOwnerDecision !== "APPROVE_MAPPING" || skillSource.duplicateCanonicalCandidate || skillSource.collidingProductionSkillIds.length !== 0 || skillSource.productionCategory !== skillSource.canonicalCategory || !skillSource.evidence.includes("Exact normalized skill name.") || !skillSource.evidence.includes("Exact category match.") || !skillSource.evidence.includes("Canonical key is unique in repository source.")) fail(`${record["Decision ID"]}: Batch C source no longer satisfies exact-match evidence criteria`);
      if (!ownerRecord.allowedOwnerDecisions.includes(record["Proposed owner decision"]) || record["Proposed owner decision"] !== "APPROVE_MAPPING") fail(`${record["Decision ID"]}: invalid Batch C proposed decision`);
      if (record["Proposed canonical key"] !== skillSource.proposedCanonicalSkillKey || record["Proposed canonical name"] !== skillSource.canonicalName) fail(`${record["Decision ID"]}: Batch C canonical proposal differs from source evidence`);
      if (!record["Proposed rationale"]?.trim() || !record["Proposed rationale"].includes(skillSource.productionName) || !record["Proposed rationale"].includes(skillSource.proposedCanonicalSkillKey)) fail(`${record["Decision ID"]}: Batch C item-specific rationale is missing source identity details`);
      if (ownerRecord.ownerDecision === "PENDING_OWNER_REVIEW") {
        if (record["Owner decision"] !== "PENDING_OWNER_REVIEW" || record["Owner rationale"] !== "") fail(`${record["Decision ID"]}: pending Batch C owner fields must remain blank`);
      } else if (ownerRecord.ownerDecision !== record["Proposed owner decision"] || ownerRecord.decisionRationale !== record["Proposed rationale"]) {
        fail(`${record["Decision ID"]}: recorded Batch C decision differs from its proposed decision`);
      }
      skillRecommendationCount++;
      skillRecommendationIds.add(record["Decision ID"]);
      skillRecommendationKeys.add(skillSource.proposedCanonicalSkillKey);
    } else if (filename === "batch-e-skill-review-decisions.csv") {
      const skillSource = skillSourceById.get(record["Decision ID"]);
      if (!skillSource || record["Entity type"] !== "SKILL" || ownerRecord.entityType !== "SKILL" || record["Production ID"] !== skillSource.productionSkillId || ownerRecord.productionSkillId !== skillSource.productionSkillId) fail(`${record["Decision ID"]}: Batch E Skill identity does not match its source records`);
      if (skillSource.classification !== "STRONG_MATCH_REQUIRES_REVIEW" || skillSource.confidence !== "MEDIUM" || skillSource.recommendedOwnerDecision !== "DEFER_REVIEW" || skillSource.productionCategory === skillSource.canonicalCategory || !skillSource.evidence.includes("Exact normalized skill name.") || skillSource.duplicateCanonicalCandidate || skillSource.collidingProductionSkillIds.length !== 0) fail(`${record["Decision ID"]}: Batch E source no longer satisfies its review-only evidence criteria`);
      if (!ownerRecord.allowedOwnerDecisions.includes(record["Proposed owner decision"]) || record["Proposed owner decision"] !== "DEFER_REVIEW") fail(`${record["Decision ID"]}: invalid Batch E proposed decision`);
      if (record["Proposed canonical key"] !== skillSource.proposedCanonicalSkillKey || record["Proposed canonical name"] !== skillSource.canonicalName) fail(`${record["Decision ID"]}: Batch E canonical proposal differs from source evidence`);
      if (!record["Proposed rationale"]?.trim() || !record["Proposed rationale"].includes(skillSource.productionSkillId) || !record["Proposed rationale"].includes(skillSource.proposedCanonicalSkillKey) || !record["Proposed rationale"].includes(skillSource.productionCategory) || !record["Proposed rationale"].includes(skillSource.canonicalCategory)) fail(`${record["Decision ID"]}: Batch E rationale lacks item-specific identity and category evidence`);
      if (ownerRecord.ownerDecision === "PENDING_OWNER_REVIEW") {
        if (record["Owner decision"] !== "PENDING_OWNER_REVIEW" || record["Owner rationale"] !== "") fail(`${record["Decision ID"]}: pending Batch E owner fields must remain blank`);
      } else if (ownerRecord.ownerDecision !== record["Proposed owner decision"] || record["Owner decision"] !== record["Proposed owner decision"] || ownerRecord.decisionRationale !== record["Proposed rationale"] || record["Owner rationale"] !== record["Proposed rationale"]) {
        fail(`${record["Decision ID"]}: recorded Batch E decision differs from its approved proposal`);
      }
      skillReviewRecommendationCount++;
      skillReviewRecommendationIds.add(record["Decision ID"]);
      skillReviewRecommendationKeys.add(skillSource.proposedCanonicalSkillKey);
    } else if (filename === "batch-f-unresolved-records.csv") {
      if (record["Entity type"] === "PROJECT") {
        if (record["Proposed owner decision"] || record["Proposed rationale"]) {
          projectRecommendationCount++;
          projectRecommendationIds.add(record["Decision ID"]);
        if (!ownerRecord.allowedOwnerDecisions.includes(record["Proposed owner decision"])) fail(`${record["Decision ID"]}: proposed project decision is outside the allowed enum`);
        if (record["Proposed owner decision"] !== "KEEP_LEGACY") fail(`${record["Decision ID"]}: current Batch F project review proposal must remain KEEP_LEGACY`);
        if (!record["Proposed rationale"]?.trim()) fail(`${record["Decision ID"]}: proposed project rationale is blank`);
          if (ownerRecord.ownerDecision === "PENDING_OWNER_REVIEW") {
            if (record["Owner decision"] !== "PENDING_OWNER_REVIEW" || record["Owner rationale"] !== "") fail(`${record["Decision ID"]}: pending project owner fields must remain blank`);
          } else if (ownerRecord.ownerDecision !== record["Proposed owner decision"] || ownerRecord.decisionRationale !== record["Proposed rationale"]) {
            fail(`${record["Decision ID"]}: recorded project decision differs from its approved proposal`);
          }
        } else if (ownerRecord.ownerDecision !== "PENDING_OWNER_REVIEW" && record["Owner decision"] !== ownerRecord.ownerDecision) {
          fail(`${record["Decision ID"]}: project owner decision differs from consolidated register`);
        }
      } else if (record["Entity type"] === "CAREER_ROLE_SKILL_RELATIONSHIP") {
        const hasProposal = Boolean(record["Proposed owner decision"] || record["Proposed rationale"]);
        const relationshipSource = relationshipSourceById.get(record["Decision ID"]);
        if (hasProposal) {
          if (!relationshipSource || ownerRecord.entityType !== "CAREER_ROLE_SKILL_RELATIONSHIP" || relationshipSource.ownerDecision !== "PENDING_OWNER_REVIEW" || record["Production ID"] !== `${relationshipSource.productionCareerRoleId}::${relationshipSource.productionSkillId}` || ownerRecord.relationshipId !== record["Production ID"]) fail(`${record["Decision ID"]}: Batch F relationship identity or evidence class is invalid`);
          if (ownerRecord.ownerDecision === "PENDING_OWNER_REVIEW") {
            if (record["Owner decision"] !== "PENDING_OWNER_REVIEW" || record["Owner rationale"] !== "") fail(`${record["Decision ID"]}: pending Batch F relationship owner fields must remain blank`);
          } else if (ownerRecord.ownerDecision !== record["Proposed owner decision"] || record["Owner decision"] !== record["Proposed owner decision"] || ownerRecord.decisionRationale !== record["Proposed rationale"] || record["Owner rationale"] !== record["Proposed rationale"]) {
            fail(`${record["Decision ID"]}: recorded Batch F relationship decision differs from its approved proposal`);
          }
          const canonicalRole = canonicalRolesByKey.get(relationshipSource.proposedCanonicalRoleKey);
          const canonicalPair = canonicalRole?.skills?.find((item) => item.skill === relationshipSource.proposedCanonicalSkillKey);
          const pairEvidence = canonicalPair ? "canonical role-skill pair is present" : "canonical role-skill pair is not present";
          if (relationshipSource.classification === "STRONG_MAPPING_REQUIRES_REVIEW") {
            const roleDecision = authoritativeById.get(`P5E-ROLE-${relationshipSource.productionCareerRoleId}`);
            const skillDecision = authoritativeById.get(`P5E-SKILL-${relationshipSource.productionSkillId}`);
            if (!roleDecision || !skillDecision || roleDecision.ownerDecision !== "DEFER_REVIEW") fail(`${record["Decision ID"]}: relationship proposal lacks the required deferred role identity decision`);
            if (record["Proposed owner decision"] !== "DEFER_REVIEW" || !ownerRecord.allowedOwnerDecisions.includes(record["Proposed owner decision"]) || relationshipSource.recommendedOwnerDecision !== "DEFER_REVIEW") fail(`${record["Decision ID"]}: invalid strong-review Batch F relationship proposal`);
            if (record["Proposed canonical key"] !== `${relationshipSource.proposedCanonicalRoleKey}; ${relationshipSource.proposedCanonicalSkillKey}`) fail(`${record["Decision ID"]}: Batch F relationship canonical endpoint keys differ from source evidence`);
            const rationale = record["Proposed rationale"] || "";
            if (!rationale.includes(relationshipSource.productionCareerRoleId) || !rationale.includes(relationshipSource.productionSkillId) || !rationale.includes(relationshipSource.proposedCanonicalRoleKey) || !rationale.includes(relationshipSource.proposedCanonicalSkillKey) || !rationale.includes(relationshipSource.phase5dClassification) || !rationale.includes(pairEvidence) || !rationale.includes("importanceOrProficiencyAssigned=false")) fail(`${record["Decision ID"]}: item-specific relationship rationale omits endpoint, evidence, pair, or attribute findings`);
            if (!record["Proposed rationale"].trim() || !record["Additional evidence required"].trim()) fail(`${record["Decision ID"]}: relationship proposal rationale or evidence request is blank`);
            relationshipReviewRecommendationCount++;
            relationshipReviewRecommendationIds.add(record["Decision ID"]);
            relationshipReviewRecommendationCounts.set(record["Proposed owner decision"], (relationshipReviewRecommendationCounts.get(record["Proposed owner decision"]) || 0) + 1);
            if (canonicalPair) relationshipCanonicalPairsPresent++;
          } else if (["POSSIBLE_MAPPING_REQUIRES_REVIEW", "PRODUCTION_ONLY"].includes(relationshipSource.classification)) {
            const expectedDecision = relationshipSource.classification === "PRODUCTION_ONLY" ? "KEEP_PRODUCTION_RELATIONSHIP" : "DEFER_REVIEW";
            if (record["Proposed owner decision"] !== expectedDecision || !ownerRecord.allowedOwnerDecisions.includes(expectedDecision)) fail(`${record["Decision ID"]}: invalid pending RoleSkill proposal for ${relationshipSource.classification}`);
            const rationale = record["Proposed rationale"] || "";
            if (!rationale.includes(relationshipSource.productionCareerRoleId) || !rationale.includes(relationshipSource.productionSkillId) || !rationale.includes(relationshipSource.phase5dClassification) || !rationale.includes(relationshipSource.classification) || !rationale.includes("importanceOrProficiencyAssigned=false") || !rationale.trim() || !record["Additional evidence required"].trim()) fail(`${record["Decision ID"]}: RoleSkill rationale omits endpoint, evidence, or unassigned attributes`);
            pendingRoleSkillRecommendationCount++;
            pendingRoleSkillRecommendationIds.add(record["Decision ID"]);
            pendingRoleSkillRecommendationCounts.set(relationshipSource.classification, (pendingRoleSkillRecommendationCounts.get(relationshipSource.classification) || 0) + 1);
          } else fail(`${record["Decision ID"]}: unexpected pending RoleSkill classification ${relationshipSource.classification}`);
        } else if (ownerRecord.ownerDecision === "PENDING_OWNER_REVIEW" && ["STRONG_MAPPING_REQUIRES_REVIEW", "POSSIBLE_MAPPING_REQUIRES_REVIEW", "PRODUCTION_ONLY"].includes(relationshipSource?.classification)) {
          fail(`${record["Decision ID"]}: pending reviewable Batch F relationship lacks its proposal`);
        }
      } else if (record["Entity type"] === "PROJECT_SKILL_RELATIONSHIP") {
        const projectSkillSource = projectSkillSourceById.get(record["Decision ID"]);
        if (!projectSkillSource || ownerRecord.entityType !== "PROJECT_SKILL_RELATIONSHIP" || record["Production ID"] !== projectSkillSource.relationshipId || ownerRecord.relationshipId !== record["Production ID"]) fail(`${record["Decision ID"]}: Batch F ProjectSkill identity differs from source records`);
        const hasProposal = Boolean(record["Proposed owner decision"] || record["Proposed rationale"]);
        if (hasProposal) {
          const expectedDecision = projectSkillSource.classification === "PRODUCTION_ONLY" ? "KEEP_PRODUCTION_RELATIONSHIP" : "DEFER_REVIEW";
          const rationale = record["Proposed rationale"] || "";
          if (record["Proposed owner decision"] !== expectedDecision || !ownerRecord.allowedOwnerDecisions.includes(expectedDecision) || !rationale.trim() || !record["Additional evidence required"].trim()) fail(`${record["Decision ID"]}: invalid pending ProjectSkill recommendation`);
          if (ownerRecord.ownerDecision !== "PENDING_OWNER_REVIEW" || record["Owner decision"] !== "PENDING_OWNER_REVIEW" || record["Owner rationale"] !== "") fail(`${record["Decision ID"]}: ProjectSkill owner fields must remain pending`);
          if (!rationale.includes(projectSkillSource.productionProjectId) || !rationale.includes(projectSkillSource.productionSkillId) || !rationale.includes(projectSkillSource.classification) || !rationale.includes(`sourceSkillRelationshipCountForProject=${projectSkillSource.sourceSkillRelationshipCountForProject}`)) fail(`${record["Decision ID"]}: ProjectSkill rationale omits item endpoints, classification, or project pair count`);
          if (projectSkillSource.classification === "PRODUCTION_ONLY" && (!rationale.includes(`project=${projectSkillSource.projectMappingStatus}`) || !rationale.includes(`skill=${projectSkillSource.skillMappingStatus}`))) fail(`${record["Decision ID"]}: production-only ProjectSkill rationale omits endpoint mapping status`);
          projectSkillRecommendationCount++;
          projectSkillRecommendationIds.add(record["Decision ID"]);
          projectSkillRecommendationCounts.set(expectedDecision, (projectSkillRecommendationCounts.get(expectedDecision) || 0) + 1);
        } else if (ownerRecord.ownerDecision === "PENDING_OWNER_REVIEW") fail(`${record["Decision ID"]}: pending ProjectSkill row lacks a recommendation`);
      } else if (record["Proposed owner decision"] !== "" || record["Proposed rationale"] !== "") {
        fail(`${record["Decision ID"]}: Batch F proposals are only supported for reviewed Projects and relationship records`);
      }
    }
    workbookStatusCounts.set(ownerRecord.ownerDecision, (workbookStatusCounts.get(ownerRecord.ownerDecision) || 0) + 1);
    const [sourceRel, fragment = ""] = record["Evidence reference"].split("#", 2);
    if (!sourceRel || sourceRel.includes("..")) fail(`${record["Decision ID"]}: unsafe evidence path`);
    const sourcePath = resolve(root, sourceRel);
    if (!sourcePath.startsWith(root)) fail(`${record["Decision ID"]}: evidence path escapes repository`);
    if (!evidenceCache.has(sourcePath)) evidenceCache.set(sourcePath, json(sourcePath));
    resolvePointer(evidenceCache.get(sourcePath), fragment, record["Decision ID"]);
    for (const value of row) for (const pattern of noSensitivePatterns) if (pattern.test(value)) fail(`${filename}: suspicious sensitive value in ${record["Decision ID"]}`);
    total++;
  }
  const spec = manifest.files[`prisma/data/reconciliation/owner-review/${filename}`];
  if (!spec) fail(`Checksum missing for ${filename}`);
  const bytes = readFileSync(path);
  if (sha(bytes) !== spec.sha256 || bytes.length !== spec.bytes) fail(`Checksum mismatch for ${filename}`);
}

if (total !== 1133) fail(`Expected 1,133 decisions; found ${total}`);
if (projectRecommendationCount !== 7 || projectRecommendationIds.size !== 7) fail(`Expected exactly seven item-specific Batch F Project recommendations; found ${projectRecommendationCount}`);
if (skillRecommendationCount !== 176 || skillRecommendationIds.size !== 176 || skillRecommendationKeys.size !== 176) fail(`Expected exactly 176 item-specific Batch C Skill recommendations with unique canonical keys; found ${skillRecommendationCount}`);
if (roleRecommendationCount !== 63 || roleRecommendationIds.size !== 63 || roleRecommendationKeys.size !== 63) fail(`Expected exactly 63 item-specific Batch D CareerRole recommendations with unique canonical keys; found ${roleRecommendationCount}`);
if (skillReviewRecommendationCount !== 29 || skillReviewRecommendationIds.size !== 29 || skillReviewRecommendationKeys.size !== 29) fail(`Expected exactly 29 item-specific Batch E Skill recommendations with unique canonical keys; found ${skillReviewRecommendationCount}`);
if (relationshipReviewRecommendationCount !== 669 || relationshipReviewRecommendationIds.size !== 669 || relationshipReviewRecommendationCounts.get("DEFER_REVIEW") !== 669 || relationshipCanonicalPairsPresent !== 668) fail(`Expected exactly 669 item-specific strong-review RoleSkill recommendations (all deferred; 668 canonical pairs present); found ${relationshipReviewRecommendationCount}`);
if (pendingRoleSkillRecommendationCount !== 67 || pendingRoleSkillRecommendationIds.size !== 67 || pendingRoleSkillRecommendationCounts.get("POSSIBLE_MAPPING_REQUIRES_REVIEW") !== 33 || pendingRoleSkillRecommendationCounts.get("PRODUCTION_ONLY") !== 34) fail(`Expected recommendations for exactly 33 possible and 34 production-only pending RoleSkill rows; found ${pendingRoleSkillRecommendationCount}`);
if (projectSkillRecommendationCount !== 39 || projectSkillRecommendationIds.size !== 39 || projectSkillRecommendationCounts.get("DEFER_REVIEW") !== 33 || projectSkillRecommendationCounts.get("KEEP_PRODUCTION_RELATIONSHIP") !== 6) fail(`Expected recommendations for all 33 unresolved and six production-only ProjectSkill rows; found ${projectSkillRecommendationCount}`);
if (authoritativeIds.length !== 1133 || new Set(authoritativeIds).size !== 1133) fail("Authoritative register does not contain 1,133 unique IDs");
for (const id of authoritativeIds) if (idCounts.get(id) !== 1) fail(`Authoritative decision missing or duplicated: ${id}`);
for (const id of idCounts.keys()) if (!authoritativeIds.includes(id)) fail(`Unknown decision ID: ${id}`);

const progress = parseCsv(join(out, "owner-review-progress.csv"));
if (JSON.stringify(progress[0]) !== JSON.stringify(["Metric", "Value"])) fail("Progress CSV header mismatch");
const progressMap = new Map(progress.slice(1).map(([metric, value]) => [metric, value]));
const recorded = total - (workbookStatusCounts.get("PENDING_OWNER_REVIEW") || 0);
const approved = [...workbookStatusCounts].filter(([value]) => value.startsWith("APPROVE_") || value.startsWith("KEEP_")).reduce((n, [, count]) => n + count, 0);
const rejected = [...workbookStatusCounts].filter(([value]) => value.startsWith("REJECT_")).reduce((n, [, count]) => n + count, 0);
const deferred = workbookStatusCounts.get("DEFER_REVIEW") || 0;
const needsEvidence = workbookStatusCounts.get("NEEDS_MORE_EVIDENCE") || 0;
const completion = `${((recorded / total) * 100).toFixed(1)}%`;
for (const [metric, expected] of [["Total decisions", String(total)], ["Pending decisions", String(workbookStatusCounts.get("PENDING_OWNER_REVIEW") || 0)], ["Approved decisions", String(approved)], ["Rejected decisions", String(rejected)], ["Deferred decisions", String(deferred)], ["Owner decisions needing more evidence", String(needsEvidence)], ["Decisions awaiting additional evidence", "157"], ["Completion percentage", completion]]) {
  if (progressMap.get(metric) !== expected) fail(`Unexpected progress value for ${metric}`);
}

for (const [relative, spec] of Object.entries(manifest.files)) {
  const bytes = readFileSync(join(root, relative));
  if (sha(bytes) !== spec.sha256 || bytes.length !== spec.bytes) fail(`Manifest checksum mismatch: ${relative}`);
}
const manifestHash = sha(readFileSync(join(out, "owner-review-checksums.json")));
console.log(JSON.stringify({ status: "PASS", totalDecisions: total, batchCounts: countsByBatch, uniqueAuthoritativeIds: authoritativeIds.length, eachPresentExactlyOnce: true, decisionCounts: Object.fromEntries(workbookStatusCounts), projectRecommendationRows: projectRecommendationCount, skillRecommendationRows: skillRecommendationCount, roleRecommendationRows: roleRecommendationCount, skillReviewRecommendationRows: skillReviewRecommendationCount, relationshipReviewRecommendationRows: relationshipReviewRecommendationCount, relationshipReviewRecommendationCounts: Object.fromEntries(relationshipReviewRecommendationCounts), relationshipCanonicalPairsPresent, pendingRoleSkillRecommendationRows: pendingRoleSkillRecommendationCount, pendingRoleSkillRecommendationCounts: Object.fromEntries(pendingRoleSkillRecommendationCounts), projectSkillRecommendationRows: projectSkillRecommendationCount, projectSkillRecommendationCounts: Object.fromEntries(projectSkillRecommendationCounts), evidencePointersResolved: true, progressSummaryValid: true, checksumManifestSelfSha256: manifestHash }, null, 2));
