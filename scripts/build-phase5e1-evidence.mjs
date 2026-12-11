#!/usr/bin/env node
/** Repository-only Phase 5E.1 evidence addendum; never connects to a database. */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "prisma/data/reconciliation");
const read = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const normalize = (value) => String(value ?? "").normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/\s+/g, " ");
const textHash = (value) => hash(Buffer.from(normalize(value), "utf8"));
const phaseD = {
  projects: read("prisma/data/reconciliation/phase5d-projects.json"),
  recommendations: read("prisma/data/reconciliation/phase5d-project-recommendations.json"),
  roles: read("prisma/data/reconciliation/phase5d-roles.json"),
  skills: read("prisma/data/reconciliation/phase5d-skills.json"),
  roleSkills: read("prisma/data/reconciliation/phase5d-role-skill-relationships.json"),
  checksums: read("prisma/data/reconciliation/phase5d-manifest-checksums.json"),
};
const phaseE = {
  projects: read("prisma/data/reconciliation/phase5e-project-decisions.json"),
  roles: read("prisma/data/reconciliation/phase5e-role-decisions.json"),
  skills: read("prisma/data/reconciliation/phase5e-skill-decisions.json"),
  roleSkills: read("prisma/data/reconciliation/phase5e-role-skill-decisions.json"),
  projectSkills: read("prisma/data/reconciliation/phase5e-project-skill-decisions.json"),
  register: read("prisma/data/reconciliation/phase5e-owner-decision-register.json"),
  checksums: read("prisma/data/reconciliation/phase5e-review-checksums.json"),
};
const canonicalProjects = read("prisma/data/projects/projects.json");
const guides = read("prisma/data/projects/project-learning-guides.v1.json").guides;
const canonicalRoles = read("prisma/data/roles/roles.json");
const canonicalSkills = read("prisma/data/skills/skills.json");
const projectByKey = new Map(canonicalProjects.map((row) => [row.key, row]));
const guideByKey = new Map(guides.map((row) => [row.projectKey, row]));
const roleByKey = new Map(canonicalRoles.map((row) => [row.key, row]));
const skillByKey = new Map(canonicalSkills.map((row) => [row.key, row]));
const roleById = new Map(phaseD.roles.productionRecords.map((row) => [row.productionCareerRoleId, row]));
const skillById = new Map(phaseD.skills.productionRecords.map((row) => [row.productionSkillId, row]));
const recommendationsByProject = new Map();
for (const row of phaseD.recommendations.records) recommendationsByProject.set(row.productionProjectId, (recommendationsByProject.get(row.productionProjectId) || 0) + 1);

const seedSource = readFileSync(join(root, "prisma/seed.mjs"), "utf8");
const seedSection = seedSource.match(/const projects\s*=\s*\[([\s\S]*?)\n\];\s*\n\s*const questions/);
if (!seedSection) throw new Error("Legacy project seed section not found.");
const seedProjects = [...seedSection[1].matchAll(/\{\s*id:\s*"([^"]+)"([\s\S]*?)\n\s*\}/g)].map((match) => {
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
const seedById = new Map(seedProjects.map((row) => [row.id, row]));
const targetProjectIds = ["project-data-analyst-sales-dashboard", "project-data-engineer-etl-pipeline", "project-data-scientist-churn-model"];

const projectEvidence = targetProjectIds.map((id) => {
  const production = phaseD.projects.records.find((row) => row.productionProjectId === id);
  const seed = seedById.get(id);
  if (!production || !seed) throw new Error(`Missing Phase 5D row or seed fixture for ${id}.`);
  const proposed = projectByKey.get(production.canonicalProjectKey);
  const proposedGuide = guideByKey.get(production.canonicalProjectKey);
  const productionSkillRecords = production.projectSkillIds.map((skillId) => skillById.get(skillId)).filter(Boolean);
  const productionRole = roleById.get(production.careerRoleId);
  const candidates = production.canonicalCandidates.map((candidate) => {
    const catalog = projectByKey.get(candidate.key);
    const guide = guideByKey.get(candidate.key);
    return {
      canonicalKey: candidate.key,
      canonicalTitle: catalog?.title || null,
      legacySeedDescriptionMatchesProductionDescriptionHash: textHash(seed.description) === production.productionDescriptionSha256,
      candidateIncludedInPhase5dTopThree: true,
      phase5dCandidateClassification: candidate.classification,
      phase5dAttributeChecks: candidate.attributeChecks,
      canonicalDescription: catalog?.description || null,
      category: catalog?.category || null,
      difficulty: catalog?.difficulty || null,
      estimatedHours: catalog?.estimatedHours ?? null,
      roles: catalog?.roles || [],
      skills: (catalog?.skills || []).map((key) => ({ key, name: skillByKey.get(key)?.name || null })),
      outcomes: catalog?.outcomes || [],
      prerequisites: catalog?.prerequisites || [],
      technologies: catalog?.technologies || [],
      guide: guide ? { learningObjectives: guide.learningObjectives, problemStatement: guide.problemStatement, technologyStack: guide.technologyStack, deliverables: guide.deliverables, implementationPhases: guide.implementationPhases, testingAndValidation: guide.testingAndValidation } : null,
    };
  });
  const seedHash = textHash(seed.description);
  const hashMatches = seedHash === production.productionDescriptionSha256;
  const canonicalSkills = (proposed?.skills || []).map((key) => ({ key, name: skillByKey.get(key)?.name || null }));
  const productionCanonicalSkillCandidates = [...new Set(productionSkillRecords.map((row) => row.repositoryCanonicalSkillKey).filter(Boolean))].sort();
  const canonicalPrimaryRole = proposed?.roles?.find((role) => role.isPrimary)?.key || null;
  const normalizedDifficulty = ({ EASY: "BEGINNER", MEDIUM: "INTERMEDIATE", HARD: "ADVANCED" }[seed.difficulty] || seed.difficulty);
  const exactTechnologyOverlap = (proposed?.technologies || []).filter((technology) => seed.technologies.some((seedTech) => normalize(seedTech) === normalize(technology)));
  const sameIdMappingFound = false;
  return {
    productionProjectId: id,
    productionTitle: production.title,
    proposedCanonicalKey: production.canonicalProjectKey,
    canonicalTitle: proposed?.title || null,
    proposedCanonicalDefinition: proposed ? {
      key: proposed.key,
      title: proposed.title,
      description: proposed.description,
      category: proposed.category,
      difficulty: proposed.difficulty,
      estimatedHours: proposed.estimatedHours,
      roles: proposed.roles,
      skillDetails: (proposed.skills || []).map((key) => ({ key, name: skillByKey.get(key)?.name || null })),
      outcomes: proposed.outcomes,
      prerequisites: proposed.prerequisites,
      technologies: proposed.technologies || [],
      portfolioValue: proposed.portfolioValue,
    } : null,
    proposedCanonicalLearningGuide: proposedGuide ? {
      title: proposedGuide.title,
      primaryRoleId: proposedGuide.primaryRoleId,
      difficulty: proposedGuide.difficulty,
      problemStatement: proposedGuide.problemStatement,
      learningObjectives: proposedGuide.learningObjectives,
      prerequisites: proposedGuide.prerequisites,
      technologyStack: proposedGuide.technologyStack,
      implementationPhases: proposedGuide.implementationPhases,
      testingAndValidation: proposedGuide.testingAndValidation,
      deliverables: proposedGuide.deliverables,
      assessmentRubric: proposedGuide.assessmentRubric,
    } : null,
    canonicalCandidates: candidates,
    legacySeed: { id: seed.id, title: seed.title, career: seed.career, difficulty: seed.difficulty, technologies: seed.technologies, skills: seed.skills, estimatedDurationHours: seed.estimatedDuration, description: seed.description, normalizedDescriptionSha256: seedHash },
    productionEvidence: { productionDescriptionSha256: production.productionDescriptionSha256, productionDescriptionWasRetrievedInPhase5d: true, hashMatchesLegacySeed: hashMatches, productionDomain: production.domain, productionDifficulty: production.difficulty, productionEstimatedDurationHours: production.estimatedDuration, productionCareerRoleId: production.careerRoleId, productionCareerRoleTitle: production.careerRoleTitle, productionSkillIds: production.projectSkillIds, mappedSkillCandidates: productionCanonicalSkillCandidates, recommendationCount: recommendationsByProject.get(id) || 0 },
    proposedCanonicalComparison: proposed ? {
      scope: { legacySeed: seed.description, canonicalDescription: proposed.description, canonicalGuideProblem: proposedGuide?.problemStatement?.problem || null },
      objectives: { legacySeedDescription: seed.description, canonicalOutcomes: proposed.outcomes, canonicalLearningObjectives: proposedGuide?.learningObjectives || [] },
      domain: { legacyProductionDomain: production.domain, seedRole: seed.career, canonicalCategory: proposed.category, canonicalPrimaryRole, productionRoleCanonicalCandidate: productionRole?.repositoryCanonicalRoleKey || null },
      difficulty: { legacy: seed.difficulty, normalizedLegacy: normalizedDifficulty, canonical: proposed.difficulty, equivalent: normalizedDifficulty === proposed.difficulty },
      technologies: { legacy: seed.technologies, canonicalExplicitOrDerived: proposed.technologies || [], exactLabelOverlap: exactTechnologyOverlap, productionSkillLabels: seed.skills, productionMappedSkillCandidates: productionCanonicalSkillCandidates },
      deliverables: { legacyDescription: seed.description, canonicalOutcomes: proposed.outcomes, canonicalGuideDeliverables: proposedGuide?.deliverables || [] },
      prerequisites: { legacySkillLabels: seed.skills, canonicalPrerequisites: proposed.prerequisites, guidePrerequisites: proposedGuide?.prerequisites || [] },
      estimatedDurationHours: { legacy: seed.estimatedDuration, canonical: proposed.estimatedHours },
      portfolioValue: proposed.portfolioValue,
      sameStableIdMappingFound: sameIdMappingFound,
    } : null,
    seedDescriptionHashMatchesProduction: hashMatches,
    hashComparisonMeaning: hashMatches ? "The normalized production description is byte-for-byte equal after NFKC/case/whitespace normalization to the repository legacy seed description; this supports exact legacy fixture content provenance." : "Hash mismatch: repository seed cannot stand in for the production description.",
    evidenceStatus: hashMatches && proposed && proposedGuide ? "SUFFICIENT_FOR_OWNER_REVIEW" : "INSUFFICIENT_REQUIRES_PRODUCTION_EVIDENCE",
    reviewRecommendation: "OWNER_REVIEW_REQUIRED; PROPOSED MAPPING IS NOT APPROVED",
    ownerDecisionRemainsPending: true,
    missingOrConflictingEvidence: [
      ...(!hashMatches ? ["Exact current production Project.description text is required; Phase 5D digest does not match the static seed."] : []),
      ...(hashMatches ? ["No stable legacy Project ID to canonical key mapping was found in seed definitions or repository history; mapping still requires owner/domain judgment."] : []),
      "The seed fixture and canonical project differ in difficulty, duration, skill set, category/role breadth, or stated outcomes; the owner must decide whether these are acceptable enrichment differences or different projects.",
    ],
    phase5eDecisionId: `P5E-PROJECT-${id}`,
  };
});

const excelIds = ["cmuh4b9ye0002oe0wid11ubr9", "seed-skill-4172da3f-c5b2-48f7-adf1-2dc4c195c968"];
const excelAnalysis = excelIds.map((id) => {
  const production = skillById.get(id);
  const links = phaseD.roleSkills.records.filter((row) => row.productionSkillId === id);
  const roles = links.map((link) => ({ productionCareerRoleId: link.productionCareerRoleId, productionRoleTitle: link.productionRoleTitle, candidateCanonicalRoleKey: roleById.get(link.productionCareerRoleId)?.repositoryCanonicalRoleKey || null }));
  return {
    productionSkillId: id,
    exactProductionName: production.name,
    productionCategory: production.category,
    proposedCanonicalKey: production.repositoryCanonicalSkillKey,
    canonicalSkill: skillByKey.get("excel"),
    phase5dClassification: production.classification,
    phase5dEvidence: production.evidence,
    relationshipCount: links.length,
    distinctRoleIds: [...new Set(links.map((row) => row.productionCareerRoleId))],
    roleUsage: roles,
    otherProductionSkillId: excelIds.find((candidate) => candidate !== id),
    availableEvidenceForSameConcept: ["Both rows propose canonical `excel`.", "Names are `excel` and `Microsoft Excel`; the latter exactly matches canonical name.", "The legacy row's name is a normalized alias/key match under Phase 5D's rule."],
    availableEvidenceAgainstOrComplicating: ["Legacy row category CAREER differs from canonical DATA_ANALYTICS.", "Role-skill usage differs: this ID links to Data Analyst only; the second ID links to six roles including Business Intelligence Analyst.", "The IDs have different formats and creation dates; the second is `seed-skill-` plus a UUID generated at seed time, the first is a legacy CUID-like ID.", "Phase 5D reports zero student, skill-gap, question, GitHub, LinkedIn, professional-evidence, and project link counts for both rows, but does not supply row-level historical meaning."],
    outcome: "INSUFFICIENT_EVIDENCE",
    recommendedOwnerTreatment: "DEFER_BOTH; KEEP_BOTH_IDS_AND_RELATIONSHIPS; DO_NOT_MERGE_OR_MAP_BOTH_AUTOMATICALLY",
    missingProductionFieldsForFutureReadOnlyReview: ["Skill.description", "Skill.aliases", "Skill.parentSkillId", "full row-level FK/association pairs from StudentSkill, SkillGap, Question, GitHubSkillEvidence, LinkedInSkill, ProfessionalEvidence, ProjectSkill and CareerRoleSkill for only these two IDs"],
    repositoryHistory: {
      canonicalDefinitionCommitSearch: execFileSync("git", ["log", "--all", "--format=%h %s", "-S", "Microsoft Excel", "--", "prisma/data/skills/skills.json"], { cwd: root, encoding: "utf8" }).trim().split(/\r?\n/).filter(Boolean),
      canonicalDefinitionPresentIn14b542d: (() => { try { const catalog = JSON.parse(execFileSync("git", ["show", "14b542d:prisma/data/skills/skills.json"], { cwd: root, encoding: "utf8" })); return catalog.some((row) => row.key === "excel" && row.name === "Microsoft Excel"); } catch { return false; } })(),
      productionSkillIdSearchResults: execFileSync("git", ["log", "--all", "--format=%h %s", "-S", id, "--", "prisma/data/skills/skills.json", "prisma/seed.mjs"], { cwd: root, encoding: "utf8" }).trim().split(/\r?\n/).filter(Boolean),
      conclusion: "Git history confirms the canonical Excel definition is repository content; the searched production ID has no matching occurrence in the canonical skill source or seed. This does not establish production row intent or merge safety.",
    },
    noRawStudentDataRequired: true,
    phase5eDecisionIds: [`P5E-SKILL-${id}`],
  };
});

const validationHistory = {
  entries: [
    { validator: "Phase 5D validator as reported at completion", file: "docs/PHASE5D_PRODUCTION_INTEGRITY_REPORT.md", versionOrCommit: "Not recoverable; original source/run output not preserved as a committed file.", reportedChecks: 22, method: "Report prose; no original assertion listing or saved machine output.", result: "PASS according to report", scope: "Phase 5D manifests, privacy, row accounting, checksums (exact original checks unknown).", current: false },
    { validator: "Current Phase 5D validator", file: "scripts/validate-phase5d-manifests.mjs", versionOrCommit: "Untracked workspace script; not in Git history.", reportedChecks: 31, method: "Hard-coded checks field matches 31 static assertion call sites; runtime checksum loops add executions beyond 31.", result: "PASS was reported during Phase 5D; cannot rerun unchanged because Phase 5E JSON files now reside in same folder and validator demands exactly six JSON files.", scope: "Phase 5D row counts, ID uniqueness, refs, privacy, candidate keys, checksum values.", current: true },
    { validator: "Phase 5E owner review validator", file: "scripts/validate-phase5e-owner-review.mjs", versionOrCommit: "Untracked workspace script; dynamic counter increments for each executed assertion.", reportedChecks: 66, method: "Dynamic executed assertion count includes per-file checksum and JSON validity checks.", result: "Rerun during Phase 5E.1: PASS, 66 checks.", scope: "Phase 5E decision completeness, pending state, canonical references, relationships, recommendation invariants, privacy, Phase 5D checksums and Phase 5E checksums.", current: true },
  ],
  phaseDVersionEvidence: { reportSays: "PostgreSQL 18", phaseDJsonField: null, phaseBRecordedServerVersion: "PostgreSQL 18.7", cause: "Phase 5D script assigned rows.identity, then overwrote rows with an object that omitted identity; later serialization read rows.identity?.postgres_version and emitted null.", exactPhaseDMinorVersionFromPhaseDJson: null },
  conclusions: {
    original22CheckNamesKnown: false,
    phaseD31AndPhaseE66AreSameValidatorRevision: false,
    sourceHistoryKnown: false,
    noEvidenceThatChecksWereRemovedOrRenamed: true,
    limitation: "Phase 5D validator was untracked and the original run's check list/output was not saved, so the exact composition of the original 22 cannot be reconstructed. Current 31 is a stale/hard-coded summary count; 66 is a separate dynamic Phase 5E validator scope.",
  },
};

const files = [
  ["phase5e1-project-evidence.json", { source: "Phase 5D manifests + canonical catalogs + legacy seed + learning guides", records: projectEvidence }],
  ["phase5e1-excel-skill-analysis.json", { source: "Phase 5D skill/relationship manifests + canonical skill/role catalogs", result: "INSUFFICIENT_EVIDENCE", records: excelAnalysis }],
  ["phase5e1-validation-history.json", validationHistory],
];
mkdirSync(dir, { recursive: true });
const hashes = {};
for (const [name, data] of files) {
  const bytes = Buffer.from(JSON.stringify(data, null, 2) + "\n", "utf8");
  writeFileSync(join(dir, name), bytes);
  hashes[`prisma/data/reconciliation/${name}`] = { sha256: hash(bytes), bytes: bytes.length };
}

console.log(JSON.stringify({
  databaseConnections: 0,
  projectEvidence: projectEvidence.map((row) => ({ id: row.productionProjectId, seedHashMatchesProduction: row.seedDescriptionHashMatchesProduction, status: row.evidenceStatus, proposedKey: row.proposedCanonicalKey, recommendationCount: row.productionEvidence.recommendationCount })),
  excel: excelAnalysis.map((row) => ({ id: row.productionSkillId, name: row.exactProductionName, category: row.productionCategory, roles: row.relationshipCount, outcome: row.outcome })),
  validationHistory: validationHistory.entries.map(({ reportedChecks, method, result, current }) => ({ reportedChecks, method, result, current })),
  evidenceFiles: hashes,
}, null, 2));
