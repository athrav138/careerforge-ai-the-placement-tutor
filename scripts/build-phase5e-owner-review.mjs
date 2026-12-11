#!/usr/bin/env node
/** Build Phase 5E owner-review artifacts from immutable Phase 5D evidence. */
import { createHash } from "node:crypto";
import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const reconciliation = join(root, "prisma/data/reconciliation");
const docs = join(root, "docs");
const readJson = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const existingRegisterPath = "prisma/data/reconciliation/phase5e-owner-decision-register.json";
if (existsSync(join(root, existingRegisterPath))) {
  const existingRegister = readJson(existingRegisterPath);
  if (existingRegister.records.some((row) => row.ownerDecision !== "PENDING_OWNER_REVIEW")) {
    throw new Error("Refusing to rebuild Phase 5E artifacts: the consolidated register contains recorded owner decisions. Preserve and reconcile them explicitly first.");
  }
}
const phaseD = {
  projects: readJson("prisma/data/reconciliation/phase5d-projects.json"),
  recommendations: readJson("prisma/data/reconciliation/phase5d-project-recommendations.json"),
  roles: readJson("prisma/data/reconciliation/phase5d-roles.json"),
  skills: readJson("prisma/data/reconciliation/phase5d-skills.json"),
  roleSkills: readJson("prisma/data/reconciliation/phase5d-role-skill-relationships.json"),
  checksums: readJson("prisma/data/reconciliation/phase5d-manifest-checksums.json"),
};
const canonicalProjects = readJson("prisma/data/projects/projects.json");
const canonicalProjectGuides = readJson("prisma/data/projects/project-learning-guides.v1.json").guides;
const canonicalRoles = readJson("prisma/data/roles/roles.json");
const canonicalSkills = readJson("prisma/data/skills/skills.json");
const seedText = readFileSync(join(root, "prisma/seed.mjs"), "utf8");
const seedProjectSection = seedText.match(/const projects\s*=\s*\[([\s\S]*?)\n\];\s*\n\s*const questions/);
if (!seedProjectSection) throw new Error("Could not locate static legacy project seed definitions.");
const seedProjects = [...seedProjectSection[1].matchAll(/\{\s*id:\s*"([^"]+)"([\s\S]*?)\n\s*\}/g)].map((match) => {
  const body = match[2];
  const scalar = (name) => {
    const found = body.match(new RegExp(`(?:^|\\n)\\s*${name}:\\s*"((?:\\\\.|[^"\\\\])*)"`));
    return found ? JSON.parse(`"${found[1]}"`) : null;
  };
  const array = (name) => {
    const found = body.match(new RegExp(`(?:^|\\n)\\s*${name}:\\s*(\\[[^\\]]*\\])`));
    return found ? JSON.parse(found[1]) : [];
  };
  const duration = body.match(/(?:^|\n)\s*estimatedDuration:\s*(\d+)/);
  return { id: match[1], title: scalar("title"), career: scalar("career"), difficulty: scalar("difficulty"), technologies: array("technologies"), skills: array("skills"), estimatedDuration: duration ? Number(duration[1]) : null, description: scalar("description") };
});
const seedProjectById = new Map(seedProjects.map((row) => [row.id, row]));
const normalize = (value) => String(value ?? "").normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/\s+/g, " ");
const hashText = (value) => sha(Buffer.from(normalize(value), "utf8"));
const projectByKey = new Map(canonicalProjects.map((row) => [row.key, row]));
const projectGuideByKey = new Map(canonicalProjectGuides.map((row) => [row.projectKey, row]));
const roleByKey = new Map(canonicalRoles.map((row) => [row.key, row]));
const skillByKey = new Map(canonicalSkills.map((row) => [row.key, row]));
const skillByName = new Map(canonicalSkills.map((row) => [normalize(row.name), row]));
const productionRoleById = new Map(phaseD.roles.productionRecords.map((row) => [row.productionCareerRoleId, row]));
const productionSkillById = new Map(phaseD.skills.productionRecords.map((row) => [row.productionSkillId, row]));
const projectById = new Map(phaseD.projects.records.map((row) => [row.productionProjectId, row]));
const recommendationCounts = new Map();
for (const row of phaseD.recommendations.records) recommendationCounts.set(row.productionProjectId, (recommendationCounts.get(row.productionProjectId) || 0) + 1);
const asList = (value) => Array.isArray(value) ? value : [];
const pending = "PENDING_OWNER_REVIEW";
const decisionLists = {
  projects: ["APPROVE_MAPPING", "REJECT_MAPPING", "KEEP_LEGACY", "DEFER_REVIEW"],
  roles: ["APPROVE_MAPPING", "REJECT_MAPPING", "KEEP_PRODUCTION_ROLE", "DEFER_REVIEW"],
  skills: ["APPROVE_MAPPING", "REJECT_MAPPING", "KEEP_PRODUCTION_SKILL", "DEFER_REVIEW"],
  relationships: ["APPROVE_MAPPING", "REJECT_MAPPING", "KEEP_PRODUCTION_RELATIONSHIP", "DEFER_REVIEW"],
  policy: ["APPROVE_PRESERVATION_POLICY", "REJECT_PRESERVATION_POLICY", "DEFER_REVIEW"],
};
const cite = (file, pointer) => `${file}#${pointer}`;

const projectDecisions = phaseD.projects.records.map((row, index) => {
  const key = row.canonicalProjectKey;
  const canonical = key ? projectByKey.get(key) : null;
  const guide = key ? projectGuideByKey.get(key) : null;
  const productionSkills = row.projectSkillIds.map((id) => productionSkillById.get(id)).filter(Boolean);
  const proposedSkillKeys = [...new Set(productionSkills.map((skill) => skill.repositoryCanonicalSkillKey).filter(Boolean))].sort();
  const canonicalSkillKeys = canonical ? asList(canonical.skills) : [];
  const productionRoles = row.careerRoleId ? productionRoleById.get(row.careerRoleId) : null;
  const canonicalRoleKeys = canonical ? asList(canonical.roles).map((role) => role.key) : [];
  const status = row.mappingStatus;
  const recommendedAction = status === "PROBABLE_MATCH" ? "DEFER_REVIEW" : "KEEP_LEGACY";
  const fieldDifferences = canonical ? {
    titleExact: row.title.trim().toLocaleLowerCase("en-US") === canonical.title.trim().toLocaleLowerCase("en-US"),
    difficulty: { production: row.difficulty, canonical: canonical.difficulty },
    domainVersusCategory: { productionDomain: row.domain, canonicalProjectCategory: canonical.category },
    estimatedDurationHours: { production: row.estimatedDuration, canonical: canonical.estimatedHours },
    productionRoleTitle: row.careerRoleTitle,
    proposedCanonicalRoleKey: productionRoles?.repositoryCanonicalRoleKey || null,
    candidateRoleIncludedInProject: !!productionRoles?.repositoryCanonicalRoleKey && canonicalRoleKeys.includes(productionRoles.repositoryCanonicalRoleKey),
    productionMappedSkillKeys: proposedSkillKeys,
    canonicalSkillKeys,
    productionMappedSkillKeysMissingFromCanonicalProject: proposedSkillKeys.filter((skillKey) => !canonicalSkillKeys.includes(skillKey)),
    canonicalProjectSkillsNotProposedByProductionLinks: canonicalSkillKeys.filter((skillKey) => !proposedSkillKeys.includes(skillKey)),
    productionDescriptionAvailableForScopeComparison: false,
    descriptionEvidence: "Phase 5D retained only a production description SHA-256; do not infer objective/scope equivalence from title or digest.",
    canonicalOutcomes: asList(canonical.outcomes),
    canonicalLearningGuide: guide ? { title: guide.title, primaryRoleId: guide.primaryRoleId, difficulty: guide.difficulty, problemStatement: guide.problemStatement?.problem || null } : null,
    productionObjectivesAvailableForComparison: false,
  } : null;
  const canonicalCandidateEvidencePresent = !key || row.canonicalCandidates.some((candidate) => candidate.key === key);
  return {
    decisionId: `P5E-PROJECT-${row.productionProjectId}`,
    ownerDecision: pending,
    reviewStatus: pending,
    entityType: "PROJECT",
    productionProjectId: row.productionProjectId,
    productionTitle: row.title,
    proposedCanonicalProjectKey: key,
    canonicalTitle: canonical?.title || null,
    phase5dMappingStatus: status,
    mappingEvidence: row.mappingEvidence,
    canonicalCandidateEvidencePresentInPhase5dCandidateList: canonicalCandidateEvidencePresent,
    comparison: fieldDifferences,
    existingRecommendationCount: recommendationCounts.get(row.productionProjectId) || 0,
    preserveProductionProjectId: true,
    recommendedOwnerDecision: recommendedAction,
    decisionRationale: "",
    additionalEvidenceNeeded: status === "PROBABLE_MATCH" ? ["Selected canonical candidate is omitted from Phase 5D's top-three candidate detail list.", "Production description/objectives are unavailable in the manifest, so project scope equivalence cannot be confirmed."] : ["No canonical project passes the Phase 5D multi-attribute threshold; retain the production row until evidence is available."],
    allowedOwnerDecisions: decisionLists.projects,
    evidenceReference: cite("phase5d-projects.json", `/records/${index}`),
  };
});

const projectEvidenceCases = phaseD.projects.records.filter((row) => row.canonicalProjectKey).map((row, index) => {
  const seed = seedProjectById.get(row.productionProjectId);
  const canonical = projectByKey.get(row.canonicalProjectKey);
  const guide = projectGuideByKey.get(row.canonicalProjectKey);
  const normalizedSeedDescriptionHash = seed?.description ? hashText(seed.description) : null;
  const productionDescriptionHashMatchesSeed = !!normalizedSeedDescriptionHash && normalizedSeedDescriptionHash === row.productionDescriptionSha256;
  const productionSkillRows = row.projectSkillIds.map((id) => productionSkillById.get(id)).filter(Boolean);
  const productionCanonicalSkillKeys = [...new Set(productionSkillRows.map((item) => item.repositoryCanonicalSkillKey).filter(Boolean))].sort();
  const canonicalSkillKeys = asList(canonical?.skills).slice().sort();
  const canonicalTechnologyNames = canonicalSkillKeys.map((key) => skillByKey.get(key)?.name).filter(Boolean);
  const productionTechnologies = asList(seed?.technologies);
  const technologyOverlap = canonicalTechnologyNames.filter((name) => productionTechnologies.some((technology) => normalize(technology) === normalize(name)));
  const seedRoleTitle = seed?.career || row.careerRoleTitle;
  const seedDifficultyEquivalent = ({ EASY: "BEGINNER", MEDIUM: "INTERMEDIATE", HARD: "ADVANCED" }[seed?.difficulty] || seed?.difficulty) === canonical?.difficulty;
  const selectedCandidateDetail = row.canonicalCandidates.find((candidate) => candidate.key === row.canonicalProjectKey) || null;
  const objectives = asList(canonical?.outcomes);
  const deliverables = asList(guide?.deliverables);
  const candidateEvidenceBeyondTitle = productionDescriptionHashMatchesSeed && !!seed?.description && normalize(seed.description) !== normalize(row.title);
  return {
    evidenceId: `P5E1-PROJECT-${row.productionProjectId}`,
    productionProjectId: row.productionProjectId,
    productionTitle: row.title,
    proposedCanonicalProjectKey: row.canonicalProjectKey,
    canonicalTitle: canonical?.title || null,
    recommendationCount: recommendationCounts.get(row.productionProjectId) || 0,
    phase5DStatus: row.mappingStatus,
    allPhase5DCandidateKeys: row.canonicalCandidates.map((candidate) => candidate.key),
    selectedCandidateDetailedChecksPresentInPhase5D: !!selectedCandidateDetail,
    selectedCandidateDetailedChecks: selectedCandidateDetail?.attributeChecks || null,
    legacySeed: seed ? {
      id: seed.id,
      title: seed.title,
      careerRoleTitle: seedRoleTitle,
      difficulty: seed.difficulty,
      technologies: seed.technologies,
      skillLabels: seed.skills,
      estimatedDurationHours: seed.estimatedDuration,
      description: seed.description,
      normalizedDescriptionSha256: normalizedSeedDescriptionHash,
      phase5DProductionDescriptionSha256: row.productionDescriptionSha256,
      productionDescriptionHashMatchesSeed: productionDescriptionHashMatchesSeed,
    } : null,
    canonical: canonical ? {
      key: canonical.key,
      title: canonical.title,
      description: canonical.description,
      category: canonical.category,
      difficulty: canonical.difficulty,
      estimatedHours: canonical.estimatedHours,
      primaryRoleKey: canonical.roles?.find((role) => role.isPrimary)?.key || null,
      roleKeys: asList(canonical.roles).map((role) => role.key),
      requiredSkillKeys: canonicalSkillKeys,
      requiredSkillNames: canonicalSkillKeys.map((key) => skillByKey.get(key)?.name).filter(Boolean),
      outcomes: objectives,
      prerequisites: asList(canonical.prerequisites),
      portfolioValue: canonical.portfolioValue,
      guide: guide ? {
        title: guide.title,
        primaryRoleId: guide.primaryRoleId,
        difficulty: guide.difficulty,
        problemStatement: guide.problemStatement,
        learningObjectives: guide.learningObjectives,
        prerequisites: guide.prerequisites,
        technologyStack: guide.technologyStack,
        implementationPhases: guide.implementationPhases,
        testingAndValidation: guide.testingAndValidation,
        deliverables: guide.deliverables,
        assessmentRubric: guide.assessmentRubric,
      } : null,
    } : null,
    comparison: {
      scope: candidateEvidenceBeyondTitle ? "Both describe a project of the same broad kind; production seed/hashed description supports the specific legacy scope, but the proposed canonical scope is broader or differently bounded." : "Insufficient repository evidence.",
      objective: candidateEvidenceBeyondTitle ? "Compare legacy seed description against canonical outcomes and guide objectives below; owner/domain review needed to decide if changed objective breadth is acceptable." : "Insufficient evidence.",
      domain: { productionDomain: row.domain, legacyRole: seedRoleTitle, canonicalCategory: canonical?.category, canonicalPrimaryRole: canonical?.roles?.find((role) => role.isPrimary)?.key || null },
      difficulty: { productionLegacy: seed?.difficulty, productionNormalized: ({ EASY: "BEGINNER", MEDIUM: "INTERMEDIATE", HARD: "ADVANCED" }[seed?.difficulty] || seed?.difficulty), canonical: canonical?.difficulty, equivalent: seedDifficultyEquivalent },
      technology: { legacySeed: productionTechnologies, canonicalSkillNames: canonicalTechnologyNames, overlappingNames: technologyOverlap, legacySkillLabels: seed?.skills, productionSkillCanonicalCandidates: productionCanonicalSkillKeys },
      deliverables: { legacySeedDescription: seed?.description, canonicalOutcomes: objectives, canonicalGuideDeliverables: deliverables },
      durationHours: { productionLegacy: seed?.estimatedDuration, canonical: canonical?.estimatedHours },
      exactIdMappingEvidence: false,
      rationale: "The production description hash matching the static legacy seed verifies seed provenance for that text, not that the proposed canonical project is identical. No stable legacy-ID-to-canonical-key mapping appears in the seed or repository history examined.",
    },
    missingProductionEvidence: productionDescriptionHashMatchesSeed ? [] : ["Live Project.description exact text is not available; only a normalized SHA-256 digest was retained."],
    missingRepositoryEvidence: ["No explicit stable legacy Project ID to canonical project key mapping was found in the reviewed seed/catalog or commit history."],
    evidenceClassification: productionDescriptionHashMatchesSeed && canonical && guide ? "SUFFICIENT_FOR_OWNER_REVIEW" : "INSUFFICIENT_REQUIRES_PRODUCTION_EVIDENCE",
    mappingConfidence: "PROBABLE; OWNER REVIEW REQUIRED; NO APPROVAL IMPLIED",
    reviewRecommendation: "DEFER_MAPPING_DECISION_UNTIL_OWNER_REVIEWS_SCOPE_AND_DIFFICULTY_DIFFERENCES",
    phase5eDecisionRemainsPending: true,
    evidenceReference: `phase5d-projects.json#/records/${phaseD.projects.records.indexOf(row)}`,
  };
});

const excelIds = ["cmuh4b9ye0002oe0wid11ubr9", "seed-skill-4172da3f-c5b2-48f7-adf1-2dc4c195c968"];
const excelSkillAnalysis = excelIds.map((skillId) => {
  const skill = productionSkillById.get(skillId);
  const links = phaseD.roleSkills.records.filter((row) => row.productionSkillId === skillId);
  const usageByCanonicalRole = links.map((row) => ({
    productionRoleId: row.productionCareerRoleId,
    productionRoleTitle: row.productionRoleTitle,
    candidateCanonicalRoleKey: productionRoleById.get(row.productionCareerRoleId)?.repositoryCanonicalRoleKey || null,
    endpointMappingClassification: row.classification,
  }));
  const otherRecord = productionSkillById.get(excelIds.find((candidate) => candidate !== skillId));
  return {
    productionSkillId: skill.productionSkillId,
    productionName: skill.name,
    productionCategory: skill.category,
    proposedCanonicalKey: skill.repositoryCanonicalSkillKey,
    canonical: skillByKey.get("excel"),
    phase5DClassification: skill.classification,
    phase5DEvidence: skill.evidence,
    relationshipCount: links.length,
    distinctProductionRoleIds: [...new Set(links.map((row) => row.productionCareerRoleId))],
    usageByCanonicalRole,
    evidenceForEquivalence: skill.name === otherRecord?.name || skill.repositoryCanonicalSkillKey === otherRecord?.repositoryCanonicalSkillKey ? ["Both rows propose canonical key `excel`.", "One row is named Microsoft Excel and has the canonical DATA_ANALYTICS category.", "The other row is named `excel`, consistent with a spelling/case variant of the canonical display name."] : [],
    evidenceAgainstOrComplicatingEquivalence: ["The first production row is categorized CAREER while canonical Excel is DATA_ANALYTICS.", "The two production rows have different relation counts and role usage sets.", "The IDs have different provenance: one is a generated seed-skill UUID and the other is a legacy CUID-like ID.", "No observed foreign-key usage in the Phase 5D manifest outside the role-skill links establishes whether they should be merged or aliased."],
    missingInformation: ["Existing student declarations, SkillGap, Question, GitHub/LinkedIn evidence, and project links for these two IDs were counted but row-level identities/references were not queried in Phase 5D.", "No semantic definition/description was captured for either production Skill.", "The legacy row's original creation/provenance history is not present in the repository."],
    analysisOutcome: "INSUFFICIENT_EVIDENCE",
    recommendedOwnerReviewTreatment: "DEFER_BOTH; PRESERVE_BOTH_IDS_AND_ALL_RELATIONSHIPS; DO_NOT_MAP_BOTH_TO_EXCEL_AUTOMATICALLY",
    phase5eDecisionRemainsPending: true,
    evidenceReference: `phase5d-skills.json#/productionRecords/${phaseD.skills.productionRecords.indexOf(skill)}`,
  };
});

const phaseDVersionReconciliation = {
  inspectionScript: {
    file: "scripts/phase5d-inspect.mjs",
    querySelectsVersion: true,
    sqlExpression: "version() AS postgres_version",
    liveGuardRequiresMajorVersion: 18,
    bug: "The script first assigned rows.identity from the live query, then replaced `rows` with a catalog-data object that omitted identity. Later manifest generation read rows.identity?.postgres_version, yielding null.",
    phase5dSourceFileWasUntracked: true,
    historicalVersionNotRewritten: true,
  },
  resultEvidence: {
    file: "scripts/phase5b-inspection-result.json",
    recordedServerVersion: "PostgreSQL 18.7 (1a43115) on aarch64-unknown-linux-gnu, compiled by gcc (Ubuntu 13.3.0-6ubuntu2~24.04.1), 64-bit",
    endpointAndDatabaseMatchPhase5dIdentity: true,
    whatItProves: "Phase 5B's sanitized production result recorded server_version 18.7; Phase 5D's guarded script required major 18, but its serialized identity field was lost due to the local rows object overwrite.",
    exactPhase5dMinorVersion: null,
  },
  reportEvidence: "PHASE5D_PRODUCTION_INTEGRITY_REPORT.md reports PostgreSQL version 18, consistent with the guard and Phase 5B result. It does not claim the Phase 5D JSON contains that field.",
  conclusion: "The null is a Phase 5D serialization defect, not evidence that version() failed. The Phase 5B captured output provides 18.7 for its own run. Do not rewrite Phase 5D artifacts or claim Phase 5D's exact minor from its JSON.",
};

const phaseDValidationHistory = {
  entries: [
    { validator: "scripts/validate-phase5d-manifests.mjs (recorded result in Phase 5D report)", versionEvidence: "No committed version/commit available; script was untracked in inspected workspace.", reportedChecks: 22, counterMethod: "Historical report prose only; implementation for that exact run was not preserved.", purpose: "Validate Phase 5D manifests, row counts, references, privacy, and checksums.", resultEvidence: "docs/PHASE5D_PRODUCTION_INTEGRITY_REPORT.md says 22 passed; no saved machine-readable test output exists.", activeSourceNow: false, notes: "Cannot reconstruct names/results of the original 22 assertions from the present untracked validator with certainty." },
    { validator: "scripts/validate-phase5d-manifests.mjs (current workspace file)", versionEvidence: "Current untracked file; Git history has no committed revision for it.", reportedChecks: 31, counterMethod: "Hard-coded `checks: 31`; source contains 31 static assert call sites, while checksum loops execute additional comparisons. Thus 31 is not a fully dynamic count of runtime assertions.", purpose: "Validate Phase 5D JSON shape/counts, IDs, references, privacy markers, and manifest checksums.", resultEvidence: "Current source prints PASS / checks 31; a prior run output was reported during Phase 5D completion.", activeSourceNow: true, notes: "Not directly rerun in Phase 5E.1 because it requires exactly six JSON files in reconciliation directory; Phase 5E artifacts now share that directory." },
    { validator: "scripts/validate-phase5e-owner-review.mjs (Phase 5E current workspace file)", versionEvidence: "Current untracked file; its counter increments for each executed assert call.", reportedChecks: 66, counterMethod: "Dynamic checks counter; includes loop checks for per-file checksums/JSON validity and Phase 5D source checksums.", purpose: "Validate Phase 5E decision coverage, pending state, canonical keys, relationship accounting, recommendation preservation, privacy, and source checksums.", resultEvidence: "Last validation output before this task: PASS, 66 checks; Phase 5E.1 should rerun it after preserving its files.", activeSourceNow: true, notes: "66 is a separate validator and scope, not a revision of the Phase 5D count." },
  ],
  exactOriginal22CheckNamesAvailable: false,
  sourceCommitHistoryAvailable: false,
  conclusion: "22 is a historical documented result; 31 is the current Phase 5D validator's static/hard-coded count; 66 is the dynamic Phase 5E validator count. They describe different saved/current code and scopes. The current Phase 5D count understates checks executed in its loops. No original check was proven removed, split, or renamed because the exact original validator source/run log is unavailable.",
};

const roleDecisions = phaseD.roles.productionRecords.map((row, index) => {
  const canonical = row.repositoryCanonicalRoleKey ? roleByKey.get(row.repositoryCanonicalRoleKey) : null;
  const status = row.classification;
  const recommendedAction = status === "EXACT_MATCH" ? "APPROVE_MAPPING" : status === "PRODUCTION_ONLY" ? "KEEP_PRODUCTION_ROLE" : "DEFER_REVIEW";
  return {
    decisionId: `P5E-ROLE-${row.productionCareerRoleId}`,
    ownerDecision: pending,
    reviewStatus: pending,
    entityType: "CAREER_ROLE",
    productionRoleId: row.productionCareerRoleId,
    productionTitle: row.title,
    proposedCanonicalRoleKey: row.repositoryCanonicalRoleKey,
    canonicalTitle: canonical?.title || null,
    canonicalFamily: canonical?.family || null,
    classification: status,
    confidence: row.confidence,
    evidence: row.evidence,
    productionDomain: row.domain,
    productionDescriptionAvailable: false,
    existingRoleSkillRelationshipCount: row.relationshipCounts.legacyJoinRoleSkillRows,
    otherRelationshipCounts: row.relationshipCounts,
    manyToOneCandidateConflict: false,
    preserveProductionRoleIdAndRelationships: true,
    recommendedOwnerDecision: recommendedAction,
    decisionRationale: "",
    additionalEvidenceNeeded: status === "EXACT_MATCH" ? [] : ["Confirm intended role scope and relationship semantics before applying the candidate mapping."],
    allowedOwnerDecisions: decisionLists.roles,
    evidenceReference: cite("phase5d-roles.json", `/productionRecords/${index}`),
  };
});

const productionSkillRowsByCanonicalKey = new Map();
for (const row of phaseD.skills.productionRecords) if (row.repositoryCanonicalSkillKey) {
  if (!productionSkillRowsByCanonicalKey.has(row.repositoryCanonicalSkillKey)) productionSkillRowsByCanonicalKey.set(row.repositoryCanonicalSkillKey, []);
  productionSkillRowsByCanonicalKey.get(row.repositoryCanonicalSkillKey).push(row.productionSkillId);
}
const skillDecisions = phaseD.skills.productionRecords.map((row, index) => {
  const canonical = row.repositoryCanonicalSkillKey ? skillByKey.get(row.repositoryCanonicalSkillKey) : null;
  const collidingProductionIds = row.repositoryCanonicalSkillKey ? productionSkillRowsByCanonicalKey.get(row.repositoryCanonicalSkillKey) : [];
  const collision = collidingProductionIds.length > 1;
  const recommendedAction = collision ? "DEFER_REVIEW" : row.classification === "EXACT_MATCH" ? "APPROVE_MAPPING" : row.classification === "PRODUCTION_ONLY" ? "KEEP_PRODUCTION_SKILL" : "DEFER_REVIEW";
  return {
    decisionId: `P5E-SKILL-${row.productionSkillId}`,
    ownerDecision: pending,
    reviewStatus: pending,
    entityType: "SKILL",
    productionSkillId: row.productionSkillId,
    productionName: row.name,
    productionCategory: row.category,
    proposedCanonicalSkillKey: row.repositoryCanonicalSkillKey,
    canonicalName: canonical?.name || null,
    canonicalCategory: canonical?.category || null,
    classification: row.classification,
    confidence: row.confidence,
    evidence: row.evidence,
    relationshipCounts: row.relationshipCounts,
    duplicateCanonicalCandidate: collision,
    collidingProductionSkillIds: collision ? collidingProductionIds : [],
    preserveProductionSkillIdAndRelationships: true,
    recommendedOwnerDecision: recommendedAction,
    decisionRationale: "",
    additionalEvidenceNeeded: collision ? ["Two production Skill IDs propose the same canonical key; choose an explicit alias/identity policy before mapping either row."] : row.classification === "EXACT_MATCH" ? [] : ["Confirm concept identity and production category/usage before applying a mapping."],
    allowedOwnerDecisions: decisionLists.skills,
    evidenceReference: cite("phase5d-skills.json", `/productionRecords/${index}`),
  };
});

const roleSkillDecisions = phaseD.roleSkills.records.map((row) => {
  const decisionId = `P5E-ROLE-SKILL-${row.productionCareerRoleId}--${row.productionSkillId}`;
  const roleClass = productionRoleById.get(row.productionCareerRoleId)?.classification;
  const skillClass = productionSkillById.get(row.productionSkillId)?.classification;
  let reconciliationClassification;
  if (roleClass === "EXACT_MATCH" && skillClass === "EXACT_MATCH") reconciliationClassification = "FULLY_MAPPABLE";
  else if (roleClass === "PRODUCTION_ONLY" || skillClass === "PRODUCTION_ONLY") reconciliationClassification = "PRODUCTION_ONLY";
  else if (roleClass === "POSSIBLE_MATCH" || roleClass === "AMBIGUOUS" || skillClass === "POSSIBLE_MATCH" || skillClass === "AMBIGUOUS_MATCH") reconciliationClassification = "POSSIBLE_MAPPING_REQUIRES_REVIEW";
  else reconciliationClassification = "STRONG_MAPPING_REQUIRES_REVIEW";
  const unresolvedReason = reconciliationClassification === "PRODUCTION_ONLY"
    ? roleClass === "PRODUCTION_ONLY" && skillClass === "PRODUCTION_ONLY" ? "BOTH_ENDPOINTS_PRODUCTION_ONLY" : roleClass === "PRODUCTION_ONLY" ? "ROLE_PRODUCTION_ONLY_NO_CANONICAL_CANDIDATE" : "SKILL_PRODUCTION_ONLY_NO_CANONICAL_CANDIDATE"
    : null;
  const recommendedAction = reconciliationClassification === "FULLY_MAPPABLE" ? "APPROVE_MAPPING" : reconciliationClassification === "PRODUCTION_ONLY" ? "KEEP_PRODUCTION_RELATIONSHIP" : "DEFER_REVIEW";
  return {
    decisionId,
    ownerDecision: pending,
    reviewStatus: pending,
    entityType: "CAREER_ROLE_SKILL_RELATIONSHIP",
    relationshipId: `${row.productionCareerRoleId}::${row.productionSkillId}`,
    productionCareerRoleId: row.productionCareerRoleId,
    productionSkillId: row.productionSkillId,
    productionRoleTitle: row.productionRoleTitle,
    productionSkillName: row.productionSkillName,
    proposedCanonicalRoleKey: row.repositoryCanonicalRoleKey,
    proposedCanonicalSkillKey: row.repositoryCanonicalSkillKey,
    phase5dClassification: row.classification,
    phase5dClassification: row.classification,
    classification: reconciliationClassification,
    unresolvedReason,
    preserveOriginalRelationship: true,
    importanceOrProficiencyAssigned: false,
    recommendedOwnerDecision: recommendedAction,
    decisionRationale: "",
    allowedOwnerDecisions: decisionLists.relationships,
    evidenceReference: cite("phase5d-role-skill-relationships.json", `/records/${phaseD.roleSkills.records.findIndex((candidate) => candidate.productionCareerRoleId === row.productionCareerRoleId && candidate.productionSkillId === row.productionSkillId)}`),
  };
});

const projectSkillDecisions = [];
for (let projectIndex = 0; projectIndex < phaseD.projects.records.length; projectIndex++) {
  const project = phaseD.projects.records[projectIndex];
  for (const skillId of project.projectSkillIds) {
    const skill = productionSkillById.get(skillId);
    const exactProject = project.mappingStatus === "EXACT_MATCH";
    const exactSkill = skill?.classification === "EXACT_MATCH";
    let classification;
    if (exactProject && exactSkill) classification = "EXACT_CANONICAL_MATCH";
    else if (skill?.classification === "PRODUCTION_ONLY") classification = "PRODUCTION_ONLY";
    else if (project.mappingStatus === "PROBABLE_MATCH" && exactSkill) classification = "POSSIBLE_CANONICAL_MATCH";
    else classification = "UNRESOLVED";
    const rowNumber = projectSkillDecisions.length;
    projectSkillDecisions.push({
      decisionId: `P5E-PROJECT-SKILL-${project.productionProjectId}--${skillId}`,
      ownerDecision: pending,
      reviewStatus: pending,
      entityType: "PROJECT_SKILL_RELATIONSHIP",
      relationshipId: `${project.productionProjectId}::${skillId}`,
      productionProjectId: project.productionProjectId,
      productionSkillId: skillId,
      productionProjectTitle: project.title,
      productionSkillName: skill?.name || null,
      proposedCanonicalProjectKey: project.canonicalProjectKey,
      proposedCanonicalSkillKey: skill?.repositoryCanonicalSkillKey || null,
      projectMappingStatus: project.mappingStatus,
      skillMappingStatus: skill?.classification || "UNRESOLVED",
      classification,
      preserveOriginalRelationship: true,
      recommendedOwnerDecision: classification === "EXACT_CANONICAL_MATCH" ? "APPROVE_MAPPING" : classification === "PRODUCTION_ONLY" ? "KEEP_PRODUCTION_RELATIONSHIP" : "DEFER_REVIEW",
      decisionRationale: "",
      additionalEvidenceNeeded: classification === "UNRESOLVED" ? ["One or both endpoints lack an approved canonical mapping."] : classification === "POSSIBLE_CANONICAL_MATCH" ? ["Project mapping is probable and still pending owner approval."] : [],
      allowedOwnerDecisions: decisionLists.relationships,
      evidenceReference: cite("phase5d-projects.json", `/records/${projectIndex}/projectSkillIds/${project.projectSkillIds.indexOf(skillId)}`),
      sourceSkillRelationshipCountForProject: project.relationshipCounts.projectSkillJoinRows,
      projectSkillManifestUniquePairCount: 39,
      _row: rowNumber,
    });
  }
}
for (const row of projectSkillDecisions) delete row._row;

const recommendationPreservation = {
  decisionId: "P5E-PRESERVATION-PROJECT-RECOMMENDATIONS",
  ownerDecision: pending,
  reviewStatus: pending,
  entityType: "PRESERVATION_POLICY",
  subject: "Preserve every ProjectRecommendation without reparenting or changing progress/status.",
  recommendationRowCount: phaseD.recommendations.records.length,
  statusCounts: phaseD.recommendations.statusCounts,
  completedRecommendationIds: phaseD.recommendations.completedRecommendationIds,
  recommendationPreservationRows: phaseD.recommendations.records.map((row) => ({
    recommendationId: row.recommendationId,
    originalProductionProjectId: row.productionProjectId,
    status: row.status,
    createdAt: row.createdAt,
    startedAt: row.startedAt,
    completedAt: row.completedAt,
    updatedAt: row.updatedAt,
    projectExists: row.projectExists,
    preserveOriginalProjectReference: row.preserveOriginalProjectReference,
    preserveStatusAndProgress: row.preserveStatusAndProgress,
  })),
  allOriginalProjectReferencesExist: phaseD.recommendations.records.every((row) => row.projectExists),
  preserveRecommendationIds: true,
  preserveOriginalProjectForeignKeys: true,
  preserveAllStatusesAndTimestamps: true,
  noDuplicateRecommendationsDuringImport: true,
  recommendedOwnerDecision: "APPROVE_PRESERVATION_POLICY",
  decisionRationale: "",
  allowedOwnerDecisions: decisionLists.policy,
  evidenceReference: "phase5d-project-recommendations.json#/records",
};

const ownerDecisionRegister = [
  ...projectDecisions,
  ...roleDecisions,
  ...skillDecisions,
  ...roleSkillDecisions,
  ...projectSkillDecisions,
  recommendationPreservation,
];
const artifacts = [
  ["phase5e-project-decisions.json", { generatedAt: phaseD.projects.metadata.inspectedAt, sourceManifest: "phase5d-projects.json", productionRowCount: projectDecisions.length, records: projectDecisions }],
  ["phase5e-role-decisions.json", { generatedAt: phaseD.roles.metadata.inspectedAt, sourceManifest: "phase5d-roles.json", productionRowCount: roleDecisions.length, records: roleDecisions }],
  ["phase5e-skill-decisions.json", { generatedAt: phaseD.skills.metadata.inspectedAt, sourceManifest: "phase5d-skills.json", productionRowCount: skillDecisions.length, records: skillDecisions }],
  ["phase5e-role-skill-decisions.json", {
    generatedAt: phaseD.roleSkills.metadata.inspectedAt,
    sourceManifest: "phase5d-role-skill-relationships.json",
    productionRowCount: roleSkillDecisions.length,
    uniqueProductionPairCount: new Set(roleSkillDecisions.map((row) => row.relationshipId)).size,
    duplicateOrGroupedPairCount: roleSkillDecisions.length - new Set(roleSkillDecisions.map((row) => row.relationshipId)).size,
    sourceClassificationCounts: phaseD.roleSkills.classificationCounts,
    reconciledClassificationCounts: roleSkillDecisions.reduce((acc, row) => { acc[row.classification] = (acc[row.classification] || 0) + 1; return acc; }, {}),
    records: roleSkillDecisions,
  }],
  ["phase5e-project-skill-decisions.json", {
    generatedAt: phaseD.projects.metadata.inspectedAt,
    sourceManifests: ["phase5d-projects.json", "phase5d-skills.json"],
    productionRelationshipCount: projectSkillDecisions.length,
    uniqueProductionPairCount: new Set(projectSkillDecisions.map((row) => row.relationshipId)).size,
    duplicateOrGroupedPairCount: projectSkillDecisions.length - new Set(projectSkillDecisions.map((row) => row.relationshipId)).size,
    classificationCounts: projectSkillDecisions.reduce((acc, row) => { acc[row.classification] = (acc[row.classification] || 0) + 1; return acc; }, {}),
    classificationRule: "Exact requires exact mappings for both endpoints; possible requires a probable Project mapping and exact Skill mapping; production-only means the Skill has no canonical candidate; all other cases remain unresolved.",
    records: projectSkillDecisions,
  }],
  ["phase5e-owner-decision-register.json", {
    generatedAt: phaseD.projects.metadata.inspectedAt,
    initialOwnerDecision: pending,
    totalDecisionCount: ownerDecisionRegister.length,
    countsByEntityType: ownerDecisionRegister.reduce((acc, row) => { acc[row.entityType] = (acc[row.entityType] || 0) + 1; return acc; }, {}),
    records: ownerDecisionRegister,
  }],
];

mkdirSync(reconciliation, { recursive: true });
const hashes = {};
for (const [filename, value] of artifacts) {
  const bytes = Buffer.from(JSON.stringify(value, null, 2) + "\n", "utf8");
  writeFileSync(join(reconciliation, filename), bytes);
  hashes[filename] = { sha256: sha(bytes), bytes: bytes.length };
}
const allReviewFiles = { ...Object.fromEntries(Object.entries(hashes).map(([name, value]) => [`prisma/data/reconciliation/${name}`, value])) };
for (const name of [
  "PHASE5E_OWNER_REVIEW_GUIDE.md",
  "PHASE5E_PROJECT_MAPPING_DECISIONS.md",
  "PHASE5E_ROLE_MAPPING_DECISIONS.md",
  "PHASE5E_SKILL_MAPPING_DECISIONS.md",
  "PHASE5E_ROLE_SKILL_RECONCILIATION.md",
  "PHASE5E_PROJECT_SKILL_RECONCILIATION.md",
  "PHASE5E_DATA_PRESERVATION_INVARIANTS.md",
  "PHASE5E_OWNER_DECISION_REGISTER.md",
]) {
  const bytes = readFileSync(join(docs, name));
  allReviewFiles[`docs/${name}`] = { sha256: sha(bytes), bytes: bytes.length };
}
const checksumBytes = Buffer.from(JSON.stringify({ algorithm: "SHA-256", generatedAt: phaseD.projects.metadata.inspectedAt, files: allReviewFiles, selfChecksum: "Omitted; checksum for this manifest is reported in the completion summary." }, null, 2) + "\n", "utf8");
writeFileSync(join(reconciliation, "phase5e-review-checksums.json"), checksumBytes);
const sourceManifestSha256 = {};
for (const [name, expected] of Object.entries(phaseD.checksums.files)) {
  const bytes = readFileSync(join(reconciliation, name));
  sourceManifestSha256[name] = { sha256: sha(bytes), matchesPhase5D: sha(bytes) === expected.sha256 };
}
const roleClassCounts = roleSkillDecisions.reduce((acc, row) => { acc[row.classification] = (acc[row.classification] || 0) + 1; return acc; }, {});
const projectClassCounts = projectSkillDecisions.reduce((acc, row) => { acc[row.classification] = (acc[row.classification] || 0) + 1; return acc; }, {});
console.log(JSON.stringify({
  generatedFiles: [...Object.keys(hashes), "phase5e-review-checksums.json"],
  sourcePhase5dManifestsUnchanged: Object.values(sourceManifestSha256).every((row) => row.matchesPhase5D),
  sourceManifestSha256,
  counts: { projects: projectDecisions.length, roles: roleDecisions.length, skills: skillDecisions.length, roleSkillPairs: roleSkillDecisions.length, projectSkillPairs: projectSkillDecisions.length, recommendations: phaseD.recommendations.records.length, totalOwnerDecisions: ownerDecisionRegister.length },
  roleSkillClassificationCounts: roleClassCounts,
  projectSkillClassificationCounts: projectClassCounts,
  duplicateCanonicalSkillCandidateGroups: [...productionSkillRowsByCanonicalKey].filter(([, ids]) => ids.length > 1).map(([key, ids]) => ({ key, productionSkillIds: ids })),
  selectedProjectMappingsMissingCandidateDetail: projectDecisions.filter((row) => row.proposedCanonicalProjectKey && !row.canonicalCandidateEvidencePresentInPhase5dCandidateList).map((row) => row.productionProjectId),
  checksums: hashes,
  checksumManifestSha256: sha(checksumBytes),
}, null, 2));
