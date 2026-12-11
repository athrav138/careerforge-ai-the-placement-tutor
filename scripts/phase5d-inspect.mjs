#!/usr/bin/env node
/**
 * Phase 5D privacy-limited read-only production inspection and manifest build.
 * The connection guard runs before opening PostgreSQL. SQL is limited to
 * information_schema/pg catalogs and SELECTs inside BEGIN READ ONLY; all
 * transactions are rolled back. StudentProfile.id is pseudonymized in memory.
 */
import { createHash } from "node:crypto";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import pg from "pg";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "prisma", "data", "reconciliation");
const expected = {
  branch: "production",
  branchId: "br-wild-violet-axlka2p6",
  endpointId: "ep-fancy-bread-axzex13s",
  database: "neondb",
  role: "neondb_owner",
};
const ranAt = new Date().toISOString();
const hash = (value) => createHash("sha256").update(String(value), "utf8").digest("hex");
const normalize = (value) => String(value ?? "").normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/\s+/g, " ");
const sortedUnique = (values) => [...new Set(values)].sort((a, b) => String(a).localeCompare(String(b), "en"));
const asIso = (value) => value == null ? null : new Date(value).toISOString();
const safeName = (name) => '"' + String(name).replace(/"/g, '""') + '"';
const parseEnv = (text) => {
  const result = new Map();
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    result.set(match[1], value);
  }
  return result;
};
const env = parseEnv(readFileSync(join(root, ".env"), "utf8"));
const connectionString = env.get("DATABASE_URL");
if (!connectionString) throw new Error("DATABASE_URL missing; stopped before connecting.");

// Local guards: branch, zero-byte review artifact, URL host/database/role,
// and recorded production branch metadata must all match the approved target.
const branch = execFileSync("git", ["branch", "--show-current"], { cwd: root, encoding: "utf8" }).trim();
if (branch !== "codex/careerforge-code-only") throw new Error("Current branch guard failed; stopped before connecting.");
const artifactStat = (() => {
  try { return readFileSync(join(root, "i.str))")).length; } catch { return null; }
})();
if (artifactStat !== 0) throw new Error("Preservation guard for i.str)) failed; stopped before connecting.");
const connectionUrl = new URL(connectionString);
const hostEndpointId = connectionUrl.hostname.replace(/-pooler(?=\.)/, "").split(".")[0];
if (hostEndpointId !== expected.endpointId) throw new Error("Endpoint guard failed; stopped before connecting.");
if (decodeURIComponent(connectionUrl.pathname.replace(/^\//, "")) !== expected.database) throw new Error("Database URL guard failed; stopped before connecting.");
if (decodeURIComponent(connectionUrl.username) !== expected.role) throw new Error("Database role URL guard failed; stopped before connecting.");
if (env.get("NEON_BRANCH") !== expected.branch || env.get("NEON_BRANCH_ID") !== expected.branchId) {
  throw new Error("Production branch metadata guard failed; stopped before connecting.");
}

const sourceProjects = JSON.parse(readFileSync(join(root, "prisma/data/projects/projects.json"), "utf8"));
const sourceRoles = JSON.parse(readFileSync(join(root, "prisma/data/roles/roles.json"), "utf8"));
const sourceSkills = JSON.parse(readFileSync(join(root, "prisma/data/skills/skills.json"), "utf8"));
const guideData = JSON.parse(readFileSync(join(root, "prisma/data/projects/project-learning-guides.v1.json"), "utf8"));
const seedText = readFileSync(join(root, "prisma/seed.mjs"), "utf8");
const projectSeedSection = seedText.match(/const projects\s*=\s*\[([\s\S]*?)\n\];\s*\n\s*const questions/);
if (!projectSeedSection) throw new Error("Could not inspect legacy project seed source.");
const seedProjects = [...projectSeedSection[1].matchAll(/\{\s*id:\s*"([^"]+)",\s*title:\s*"([^"]+)"/g)]
  .map((match) => ({ id: match[1], title: match[2] }));
const seedProjectById = new Map(seedProjects.map((record) => [record.id, record]));
const roleAliasesSection = seedText.match(/const roleTitleAliases\s*=\s*\{([\s\S]*?)\n\};/);
const seedRoleAliases = new Map();
for (const match of (roleAliasesSection?.[1] || "").matchAll(/"([^"]+)"\s*:\s*\[([^\]]*)\]/g)) {
  const canonicalTitle = match[1];
  for (const alias of match[2].matchAll(/"([^"]+)"/g)) seedRoleAliases.set(normalize(alias[1]), canonicalTitle);
}

const client = new pg.Client({ connectionString });
let inTransaction = false;
let rows = {};
let schema = {};
try {
  await client.connect();
  await client.query("BEGIN TRANSACTION READ ONLY");
  inTransaction = true;

  const identityResult = await client.query(
    "SELECT current_database() AS database_name, current_user AS role_name, current_schema() AS schema_name, version() AS postgres_version, current_setting('transaction_read_only') AS transaction_read_only",
  );
  const identity = identityResult.rows[0];
  const versionMatch = String(identity.postgres_version).match(/PostgreSQL\s+(\d+)/);
  if (identity.database_name !== expected.database || identity.role_name !== expected.role ||
      identity.transaction_read_only !== "on" || !versionMatch || versionMatch[1] !== "18" ||
      hostEndpointId !== expected.endpointId) {
    throw new Error("Live database identity/read-only guard failed; inspection aborted.");
  }
  rows.identity = identity;

  const targetTables = [
    "Project", "ProjectRecommendation", "CareerRole", "Skill", "_ProjectRequiredSkills",
    "_CareerRoleRequiredSkills", "StudentProfile", "StudentSkill", "SkillGap", "CareerAnalysis",
    "Resume", "Question", "GitHubSkillEvidence", "LinkedInSkill", "ProfessionalEvidence",
  ];
  const columnResult = await client.query(
    "SELECT table_name, column_name, data_type, udt_name, is_nullable, column_default " +
    "FROM information_schema.columns WHERE table_schema='public' AND table_name = ANY($1::text[]) " +
    "ORDER BY table_name, ordinal_position",
    [targetTables],
  );
  const tableResult = await client.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name = ANY($1::text[]) ORDER BY table_name",
    [targetTables],
  );
  const presentTables = tableResult.rows.map((row) => row.table_name);
  const colsByTable = new Map();
  for (const col of columnResult.rows) {
    if (!colsByTable.has(col.table_name)) colsByTable.set(col.table_name, []);
    colsByTable.get(col.table_name).push(col);
  }
  schema = {
    tablesPresent: presentTables,
    columns: columnResult.rows,
    constraints: [],
    indexes: [],
  };
  const inspectTables = [
    "Project", "ProjectRecommendation", "CareerRole", "Skill", "_ProjectRequiredSkills",
    "_CareerRoleRequiredSkills", "StudentProfile", "StudentSkill", "SkillGap", "CareerAnalysis",
  ].filter((name) => presentTables.includes(name));
  const constraintsResult = await client.query(
    "SELECT t.relname AS table_name, c.conname AS constraint_name, " +
    "CASE c.contype WHEN 'p' THEN 'PRIMARY KEY' WHEN 'u' THEN 'UNIQUE' WHEN 'f' THEN 'FOREIGN KEY' WHEN 'c' THEN 'CHECK' ELSE c.contype::text END AS constraint_type, " +
    "pg_get_constraintdef(c.oid, true) AS definition " +
    "FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace " +
    "WHERE n.nspname='public' AND t.relname = ANY($1::text[]) ORDER BY t.relname, c.conname",
    [inspectTables],
  );
  const indexesResult = await client.query(
    "SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname='public' AND tablename = ANY($1::text[]) ORDER BY tablename, indexname",
    [inspectTables],
  );
  schema.constraints = constraintsResult.rows;
  schema.indexes = indexesResult.rows;

  const has = (table, column) => (colsByTable.get(table) || []).some((item) => item.column_name === column);
  const requireTable = (table) => {
    if (!presentTables.includes(table)) throw new Error("Required production table is absent: " + table);
  };
  const selectExisting = async (table, allowed, orderBy) => {
    requireTable(table);
    const selected = allowed.filter((column) => has(table, column));
    if (!selected.includes("id") && table !== "_ProjectRequiredSkills" && table !== "_CareerRoleRequiredSkills") {
      throw new Error("Production identifier column is absent from " + table);
    }
    const sql = "SELECT " + selected.map(safeName).join(", ") + " FROM public." + safeName(table) +
      (orderBy ? " ORDER BY " + orderBy.map(safeName).join(", ") : "");
    return (await client.query(sql)).rows;
  };

  const projectRows = await selectExisting("Project",
    ["id", "title", "description", "difficulty", "domain", "estimatedDuration", "careerRoleId", "createdAt", "updatedAt", "technologies", "requiredSkills"],
    ["id"]);
  const roleRows = await selectExisting("CareerRole",
    ["id", "title", "domain", "description", "requiredSkills", "createdAt", "updatedAt"],
    ["id"]);
  const skillRows = await selectExisting("Skill", ["id", "name", "category", "createdAt"], ["id"]);
  const recommendationRows = await selectExisting("ProjectRecommendation",
    ["id", "studentProfileId", "projectId", "status", "createdAt", "startedAt", "completedAt", "updatedAt"],
    ["id"]);

  const projectSkillRows = presentTables.includes("_ProjectRequiredSkills")
    ? await client.query('SELECT "A" AS project_id, "B" AS skill_id FROM public."_ProjectRequiredSkills" ORDER BY "A", "B"')
    : { rows: [] };
  const roleSkillRows = presentTables.includes("_CareerRoleRequiredSkills")
    ? await client.query('SELECT "A" AS role_id, "B" AS skill_id FROM public."_CareerRoleRequiredSkills" ORDER BY "A", "B"')
    : { rows: [] };

  const existsInStudentProfile = presentTables.includes("StudentProfile");
  const referenceChecks = await client.query(
    'SELECT r.id AS recommendation_id, (p.id IS NOT NULL) AS project_exists, ' +
    (existsInStudentProfile ? '(sp.id IS NOT NULL)' : 'false') + ' AS student_profile_exists ' +
    'FROM public."ProjectRecommendation" r LEFT JOIN public."Project" p ON p.id=r."projectId" ' +
    (existsInStudentProfile ? 'LEFT JOIN public."StudentProfile" sp ON sp.id=r."studentProfileId" ' : '') +
    'ORDER BY r.id',
  );

  // Aggregate-only relationship counts. No student identifier or content is
  // returned by these queries.
  const countsFor = async (table, column) => {
    if (!presentTables.includes(table) || !has(table, column)) return {};
    const result = await client.query("SELECT " + safeName(column) + " AS target_id, count(*)::int AS n FROM public." +
      safeName(table) + " GROUP BY " + safeName(column) + " ORDER BY " + safeName(column));
    return Object.fromEntries(result.rows.map((item) => [item.target_id, Number(item.n)]));
  };
  const arrayCountsFor = async (table, column) => {
    if (!presentTables.includes(table) || !has(table, column)) return {};
    const result = await client.query("SELECT value AS target_id, count(*)::int AS n FROM public." +
      safeName(table) + " CROSS JOIN LATERAL unnest(" + safeName(column) + ") AS value GROUP BY value ORDER BY value");
    return Object.fromEntries(result.rows.map((item) => [item.target_id, Number(item.n)]));
  };
  const relationCounts = {
    projectRecommendations: await countsFor("ProjectRecommendation", "projectId"),
    projectPrimaryRoles: await countsFor("Project", "careerRoleId"),
    roleSkillLinks: Object.fromEntries(Object.entries(roleSkillRows.rows.reduce((acc, row) => {
      acc[row.role_id] = (acc[row.role_id] || 0) + 1; return acc;
    }, {})).sort(([a], [b]) => a.localeCompare(b))),
    roleRequiredSkillArray: await arrayCountsFor("CareerRole", "requiredSkills"),
    projectSkillLinks: Object.fromEntries(Object.entries(projectSkillRows.rows.reduce((acc, row) => {
      acc[row.project_id] = (acc[row.project_id] || 0) + 1; return acc;
    }, {})).sort(([a], [b]) => a.localeCompare(b))),
    projectRequiredSkillArray: await arrayCountsFor("Project", "requiredSkills"),
    skillRoleLinks: Object.fromEntries(Object.entries(roleSkillRows.rows.reduce((acc, row) => {
      acc[row.skill_id] = (acc[row.skill_id] || 0) + 1; return acc;
    }, {})).sort(([a], [b]) => a.localeCompare(b))),
    skillProjectLinks: Object.fromEntries(Object.entries(projectSkillRows.rows.reduce((acc, row) => {
      acc[row.skill_id] = (acc[row.skill_id] || 0) + 1; return acc;
    }, {})).sort(([a], [b]) => a.localeCompare(b))),
    skillStudentDeclarations: await countsFor("StudentSkill", "skillId"),
    skillGaps: await countsFor("SkillGap", "skillId"),
    skillQuestions: await countsFor("Question", "skillId"),
    skillGitHubEvidence: await countsFor("GitHubSkillEvidence", "skillId"),
    skillLinkedIn: await countsFor("LinkedInSkill", "skillId"),
    skillProfessionalEvidence: await countsFor("ProfessionalEvidence", "skillId"),
    roleCareerAnalyses: await countsFor("CareerAnalysis", "careerRoleId"),
    roleSkillGaps: await countsFor("SkillGap", "careerRoleId"),
    roleStudentTargets: await countsFor("StudentProfile", "targetCareerId"),
    roleResumeTargets: await countsFor("Resume", "targetCareerId"),
  };

  rows = {
    projects: projectRows,
    roles: roleRows,
    skills: skillRows,
    recommendations: recommendationRows,
    projectSkills: projectSkillRows.rows,
    roleSkills: roleSkillRows.rows,
    recommendationReferences: referenceChecks.rows,
    relationCounts,
  };
} catch (error) {
  // Avoid echoing error messages that may contain connection or SQL details.
  console.error("Phase 5D inspection stopped safely. Stage error code:", error?.code || error?.name || "UNKNOWN");
  process.exitCode = 1;
} finally {
  if (inTransaction) {
    try { await client.query("ROLLBACK"); } catch { /* Connection close also ends the read-only transaction. */ }
  }
  try { await client.end(); } catch { /* No secrets or error text are printed. */ }
}
if (process.exitCode) process.exit(1);

const identity = {
  endpointId: expected.endpointId,
  branch: expected.branch,
  branchId: expected.branchId,
  database: expected.database,
  role: expected.role,
  postgresVersion: rows.identity?.postgres_version || null,
  transactionReadOnly: "on",
  connectionHostWasNotRecorded: true,
};

// Read-only inspection above is complete; generate deterministic minimized
// manifests locally. No database write path exists in this script.
const skillsById = new Map(rows.skills.map((row) => [row.id, row]));
const rolesById = new Map(rows.roles.map((row) => [row.id, row]));
const projectsById = new Map(rows.projects.map((row) => [row.id, row]));
const canonicalRoleByKey = new Map(sourceRoles.map((role) => [role.key, role]));
const canonicalProjectByKey = new Map(sourceProjects.map((project) => [project.key, project]));
const canonicalSkillsByName = new Map();
for (const skill of sourceSkills) {
  const key = normalize(skill.name);
  if (!canonicalSkillsByName.has(key)) canonicalSkillsByName.set(key, []);
  canonicalSkillsByName.get(key).push(skill);
}
const canonicalSkillsByKey = new Map(sourceSkills.map((skill) => [skill.key, skill]));

const skillMappingFor = (productionSkill) => {
  const sameName = canonicalSkillsByName.get(normalize(productionSkill.name)) || [];
  const matching = sameName.filter((candidate) => normalize(candidate.category) === normalize(productionSkill.category));
  if (sameName.length > 1) {
    return { canonicalSkillKey: null, classification: "AMBIGUOUS_MATCH", confidence: "LOW", candidates: sameName.map((item) => item.key).sort(), evidence: ["Exact normalized name has multiple canonical keys."], ownerReviewRequired: true };
  }
  if (sameName.length === 1 && matching.length === 1) {
    return { canonicalSkillKey: sameName[0].key, classification: "EXACT_MATCH", confidence: "HIGH", candidates: [sameName[0].key], evidence: ["Exact normalized skill name.", "Exact category match.", "Canonical key is unique in repository source."], ownerReviewRequired: true };
  }
  if (sameName.length === 1) {
    return { canonicalSkillKey: sameName[0].key, classification: "STRONG_MATCH_REQUIRES_REVIEW", confidence: "MEDIUM", candidates: [sameName[0].key], evidence: ["Exact normalized skill name.", "Category differs; identity needs review."], ownerReviewRequired: true };
  }
  const aliasCandidates = sourceSkills.filter((item) =>
    (item.aliases || []).some((alias) => normalize(alias) === normalize(productionSkill.name)) ||
    normalize(item.key) === normalize(productionSkill.name));
  if (aliasCandidates.length > 1) {
    return { canonicalSkillKey: null, classification: "AMBIGUOUS_MATCH", confidence: "LOW", candidates: aliasCandidates.map((item) => item.key).sort(), evidence: ["Production name matches multiple canonical aliases/keys."], ownerReviewRequired: true };
  }
  if (aliasCandidates.length === 1) {
    return { canonicalSkillKey: aliasCandidates[0].key, classification: "POSSIBLE_MATCH", confidence: "LOW", candidates: [aliasCandidates[0].key], evidence: ["Exact alias/key match only; display-name/category evidence differs."], ownerReviewRequired: true };
  }
  return { canonicalSkillKey: null, classification: "PRODUCTION_ONLY", confidence: "NONE", candidates: [], evidence: ["No exact canonical name, alias, or key match."], ownerReviewRequired: true };
};
const skillMappings = new Map(rows.skills.map((row) => [row.id, skillMappingFor(row)]));
const exactSkillKeyById = new Map([...skillMappings].filter(([, mapping]) => mapping.classification === "EXACT_MATCH").map(([id, mapping]) => [id, mapping.canonicalSkillKey]));

const roleSkillPairsByRole = new Map();
const roleSkillPairsBySkill = new Map();
for (const pair of rows.roleSkills) {
  if (!roleSkillPairsByRole.has(pair.role_id)) roleSkillPairsByRole.set(pair.role_id, []);
  roleSkillPairsByRole.get(pair.role_id).push(pair.skill_id);
  if (!roleSkillPairsBySkill.has(pair.skill_id)) roleSkillPairsBySkill.set(pair.skill_id, []);
  roleSkillPairsBySkill.get(pair.skill_id).push(pair.role_id);
}
const requiredSkillArraysByRole = new Map(rows.roles.map((role) => [role.id, Array.isArray(role.requiredSkills) ? role.requiredSkills : []]));
const roleMappingFor = (productionRole) => {
  const directCandidates = sourceRoles.filter((role) => normalize(role.title) === normalize(productionRole.title));
  const aliasTitle = seedRoleAliases.get(normalize(productionRole.title));
  const aliasCandidates = aliasTitle ? sourceRoles.filter((role) => normalize(role.title) === normalize(aliasTitle)) : [];
  const aliasMatch = directCandidates.length === 0 && aliasCandidates.length === 1;
  const candidates = directCandidates.length ? directCandidates : aliasCandidates;
  const idSlug = "seed-" + String(productionRole.title || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const productionSkillIds = sortedUnique([
    ...(roleSkillPairsByRole.get(productionRole.id) || []),
    ...(requiredSkillArraysByRole.get(productionRole.id) || []),
  ]);
  const productionSkillKeys = productionSkillIds.map((id) => exactSkillKeyById.get(id)).filter(Boolean);
  if (candidates.length > 1) {
    return { canonicalRoleKey: null, classification: "AMBIGUOUS", confidence: "LOW", candidates: candidates.map((item) => item.key).sort(), evidence: ["Exact normalized title matches multiple canonical roles."], ownerReviewRequired: true, productionSkillIds };
  }
  if (candidates.length === 0) {
    return { canonicalRoleKey: null, classification: "PRODUCTION_ONLY", confidence: "NONE", candidates: [], evidence: ["No exact canonical role title or documented alternative-title match."], ownerReviewRequired: true, productionSkillIds };
  }
  const candidate = candidates[0];
  const seedIdExact = productionRole.id === idSlug;
  const descriptionExact = normalize(productionRole.description) === normalize(candidate.description);
  const canonicalSkillKeys = sortedUnique((candidate.skills || []).map((mapping) => mapping.skill));
  const roleSkillsExact = productionSkillKeys.length === productionSkillIds.length &&
    JSON.stringify(sortedUnique(productionSkillKeys)) === JSON.stringify(canonicalSkillKeys);
  const evidence = [aliasMatch ? "Exact role-title alias declared in prisma/seed.mjs." : "Exact normalized role title."];
  if (seedIdExact) evidence.push("Production ID matches deterministic seed title-to-ID rule.");
  if (descriptionExact) evidence.push("Role description matches canonical source after whitespace/case normalization.");
  if (roleSkillsExact) evidence.push("Mapped production role-skill key set equals the canonical role-skill key set.");
  const exact = !aliasMatch && seedIdExact && descriptionExact && roleSkillsExact;
  const strong = seedIdExact && (descriptionExact || roleSkillsExact);
  return {
    canonicalRoleKey: candidate.key,
    classification: exact ? "EXACT_MATCH" : strong || aliasMatch ? "STRONG_MATCH_REQUIRES_REVIEW" : "POSSIBLE_MATCH",
    confidence: exact ? "HIGH" : strong || aliasMatch ? "MEDIUM" : "LOW",
    candidates: [candidate.key],
    evidence,
    ownerReviewRequired: true,
    productionSkillIds,
  };
};
const roleMappings = new Map(rows.roles.map((row) => [row.id, roleMappingFor(row)]));
const exactRoleKeyById = new Map([...roleMappings].filter(([, mapping]) => mapping.classification === "EXACT_MATCH").map(([id, mapping]) => [id, mapping.canonicalRoleKey]));
const candidateRoleKeyById = new Map([...roleMappings].filter(([, mapping]) => mapping.canonicalRoleKey).map(([id, mapping]) => [id, mapping.canonicalRoleKey]));

const projectSkillLinksByProject = new Map();
for (const pair of rows.projectSkills) {
  if (!projectSkillLinksByProject.has(pair.project_id)) projectSkillLinksByProject.set(pair.project_id, []);
  projectSkillLinksByProject.get(pair.project_id).push(pair.skill_id);
}
const projectSkillArraysByProject = new Map(rows.projects.map((project) => [project.id, Array.isArray(project.requiredSkills) ? project.requiredSkills : []]));
const difficultyEquivalent = (production, canonical) => {
  const map = { MEDIUM: "INTERMEDIATE", HARD: "ADVANCED", EASY: "BEGINNER" };
  return (map[String(production || "").toUpperCase()] || String(production || "").toUpperCase()) === String(canonical || "").toUpperCase();
};
const tokens = (value) => new Set(normalize(value).split(/[^a-z0-9]+/).filter((token) => token.length > 2));
const tokenSimilarity = (left, right) => { const a = tokens(left); const b = tokens(right); if (!a.size || !b.size) return 0; let overlap = 0; for (const token of a) if (b.has(token)) overlap++; return overlap / (a.size + b.size - overlap); };
const projectCandidatesFor = (productionProject) => {
  const seed = seedProjectById.get(productionProject.id);
  const productionSkillIds = sortedUnique([
    ...(projectSkillLinksByProject.get(productionProject.id) || []),
    ...(projectSkillArraysByProject.get(productionProject.id) || []),
  ]);
  const productionSkillKeys = productionSkillIds.map((id) => skillMappings.get(id)?.canonicalSkillKey).filter(Boolean);
  const productionRoleKey = candidateRoleKeyById.get(productionProject.careerRoleId) || null;
  const titleCandidates = sourceProjects.filter((project) => normalize(project.title) === normalize(productionProject.title));
  const allCandidates = titleCandidates.length ? titleCandidates : sourceProjects;
  const candidates = allCandidates.map((project) => {
    const titleExact = normalize(productionProject.title) === normalize(project.title);
    const descriptionExact = normalize(productionProject.description) === normalize(project.description);
    const titleSimilarity = tokenSimilarity(productionProject.title, project.title);
    const descriptionSimilarity = tokenSimilarity(productionProject.description, project.description);
    const difficultyExact = difficultyEquivalent(productionProject.difficulty, project.difficulty);
    const canonicalRoles = sortedUnique((project.roles || []).map((role) => role.key));
    const primaryRole = (project.roles || []).find((role) => role.isPrimary)?.key || null;
    const roleExact = !!productionRoleKey && productionRoleKey === primaryRole;
    const canonicalProjectSkills = sortedUnique(project.skills || []);
    const roleCompatible = !!productionRoleKey && canonicalRoles.includes(productionRoleKey);
    const skillOverlap = canonicalProjectSkills.length ? sortedUnique(productionSkillKeys.filter((key) => canonicalProjectSkills.includes(key))).length / canonicalProjectSkills.length : 0;
    const skillsExact = productionSkillIds.length === productionSkillKeys.length &&
      JSON.stringify(sortedUnique(productionSkillKeys)) === JSON.stringify(canonicalProjectSkills);
    const primaryRoleExact = roleExact && canonicalRoles.includes(productionRoleKey);
    const matchedAttributes = [titleExact, descriptionExact, difficultyExact, roleCompatible, skillsExact].filter(Boolean).length;
    const evidence = [];
    if (seed && seed.title === productionProject.title) evidence.push("Production ID is present in the legacy project seed and title agrees.");
    if (titleExact) evidence.push("Exact normalized project title.");
    else if (titleSimilarity >= 0.5) evidence.push(`Project title token similarity ${titleSimilarity.toFixed(2)}.`);
    if (descriptionExact) evidence.push("Description matches canonical source after whitespace/case normalization.");
    else if (descriptionSimilarity >= 0.35) evidence.push(`Description token similarity ${descriptionSimilarity.toFixed(2)}.`);
    if (difficultyExact) evidence.push("Difficulty matches after documented legacy vocabulary normalization.");
    if (primaryRoleExact) evidence.push("Primary legacy career role maps to the canonical primary project role.");
    else if (roleCompatible) evidence.push("Legacy role maps to a canonical role used by this project; role mapping remains under review.");
    if (skillsExact) evidence.push("Mapped production project-skill set equals the canonical project skill set.");
    else if (skillOverlap > 0) evidence.push(`Canonical skill overlap ${skillOverlap.toFixed(2)}.`);
    let classification = "UNSUPPORTED";
    if (matchedAttributes === 5 && primaryRoleExact && roleMappings.get(productionProject.careerRoleId)?.classification === "EXACT_MATCH") classification = "EXACT_MATCH";
    else if ((titleExact && (descriptionSimilarity >= 0.2 || roleCompatible || skillOverlap >= 0.25)) || (descriptionSimilarity >= 0.55 && roleCompatible && skillOverlap >= 0.25) || (titleSimilarity >= 0.5 && roleCompatible && skillOverlap >= 0.25)) classification = "PROBABLE_MATCH";
    return {
      key: project.key,
      classification,
      matchedAttributes,
      evidence,
      attributeChecks: { titleExact, titleSimilarity: Number(titleSimilarity.toFixed(3)), descriptionExact, descriptionSimilarity: Number(descriptionSimilarity.toFixed(3)), difficultyEquivalent: difficultyExact, primaryRoleExact, roleCompatible, skillOverlap: Number(skillOverlap.toFixed(3)), skillSetExact: skillsExact },
    };
  }).sort((a, b) => b.matchedAttributes - a.matchedAttributes || a.key.localeCompare(b.key, "en"));
  const qualified = candidates.filter((candidate) => candidate.classification === "EXACT_MATCH" || candidate.classification === "PROBABLE_MATCH");
  const top = candidates.slice(0, 3);
  if (qualified.length > 1 && qualified[0].matchedAttributes === qualified[1].matchedAttributes) {
    return { status: "AMBIGUOUS", canonicalProjectKey: null, candidates: top, seedFixture: !!seed, evidence: ["Multiple canonical projects meet the same multi-attribute mapping threshold."], ownerApprovalRequired: true, productionSkillIds };
  }
  if (qualified.length === 1) {
    return { status: qualified[0].classification, canonicalProjectKey: qualified[0].key, candidates: top, seedFixture: !!seed, evidence: qualified[0].evidence, ownerApprovalRequired: true, productionSkillIds };
  }
  return { status: "UNSUPPORTED", canonicalProjectKey: null, candidates: top, seedFixture: !!seed, evidence: seed ? ["Legacy seed fixture identity is known; no canonical project is proven by multiple attributes."] : ["No canonical candidate passes the multi-attribute threshold."], ownerApprovalRequired: true, productionSkillIds };
};
const projectMappings = new Map(rows.projects.map((row) => [row.id, projectCandidatesFor(row)]));
const mappedCanonicalProjectKeys = new Set([...projectMappings.values()].flatMap((value) => value.canonicalProjectKey ? [value.canonicalProjectKey] : []));
const candidateCanonicalRoleKeys = new Set([...roleMappings.values()].flatMap((value) => value.canonicalRoleKey ? [value.canonicalRoleKey] : []));
const candidateCanonicalSkillKeys = new Set([...skillMappings.values()].flatMap((value) => value.candidates || []));
const recommendationOrphans = rows.recommendationReferences.filter((row) => !row.project_exists || !row.student_profile_exists);
const projectSkillOrphans = rows.projectSkills.filter((row) => !projectsById.has(row.project_id) || !skillsById.has(row.skill_id));
const roleSkillOrphans = rows.roleSkills.filter((row) => !rolesById.has(row.role_id) || !skillsById.has(row.skill_id));
const roleArrayOrphans = rows.roles.flatMap((role) => (Array.isArray(role.requiredSkills) ? role.requiredSkills : []).filter((skillId) => !skillsById.has(skillId)).map((skillId) => ({ roleId: role.id, skillId })));
const projectArrayOrphans = rows.projects.flatMap((project) => (Array.isArray(project.requiredSkills) ? project.requiredSkills : []).filter((skillId) => !skillsById.has(skillId)).map((skillId) => ({ projectId: project.id, skillId })));

const projectManifest = {
  metadata: { inspectedAt: ranAt, identity, queryMode: "BEGIN TRANSACTION READ ONLY; SELECT only; ROLLBACK", repositorySources: ["prisma/data/projects/projects.json", "prisma/seed.mjs"] },
  productionRowCount: rows.projects.length,
  uniqueProductionIdCount: new Set(rows.projects.map((row) => row.id)).size,
  duplicateProductionIdCount: rows.projects.length - new Set(rows.projects.map((row) => row.id)).size,
  orphanRelationshipCount: rows.projects.filter((row) => !rolesById.has(row.careerRoleId)).length + projectSkillOrphans.length,
  repositoryProjectCount: sourceProjects.length,
  records: rows.projects.map((row) => {
    const mapping = projectMappings.get(row.id);
    const skillIds = mapping.productionSkillIds;
    return {
      productionProjectId: row.id,
      title: row.title,
      legacySeedFixture: mapping.seedFixture,
      canonicalProjectKey: mapping.canonicalProjectKey,
      mappingStatus: mapping.status,
      ownerApprovalRequired: mapping.ownerApprovalRequired,
      mappingEvidence: mapping.evidence,
      canonicalCandidates: mapping.candidates,
      productionDescriptionSha256: row.description == null ? null : hash(normalize(row.description)),
      difficulty: row.difficulty,
      domain: row.domain,
      estimatedDuration: row.estimatedDuration,
      careerRoleId: row.careerRoleId,
      careerRoleTitle: rolesById.get(row.careerRoleId)?.title || null,
      projectSkillIds: skillIds,
      projectSkillNames: skillIds.map((id) => skillsById.get(id)?.name).filter(Boolean).sort((a, b) => a.localeCompare(b, "en")),
      relationshipCounts: {
        projectRecommendationRows: rows.relationCounts.projectRecommendations[row.id] || 0,
        projectSkillJoinRows: rows.relationCounts.projectSkillLinks[row.id] || 0,
        projectRequiredSkillsArrayEntries: rows.relationCounts.projectRequiredSkillArray[row.id] || 0,
      },
      createdAt: asIso(row.createdAt),
      updatedAt: asIso(row.updatedAt),
      preserveProductionId: true,
    };
  }),
  repositoryOnly: sourceProjects.filter((project) => !mappedCanonicalProjectKeys.has(project.key)).map((project) => project.key).sort(),
};

const recommendationsById = rows.recommendations.map((row) => {
  const projectExists = projectsById.has(row.projectId);
  const projectMapping = projectMappings.get(row.projectId);
  const rawProfileId = String(row.studentProfileId);
  return {
    recommendationId: row.id,
    productionProjectId: row.projectId,
    studentProfileRef: hash("phase5d-profile-pseudonym-v1:" + rawProfileId),
    status: row.status,
    createdAt: asIso(row.createdAt),
    startedAt: asIso(row.startedAt),
    completedAt: asIso(row.completedAt),
    updatedAt: asIso(row.updatedAt),
    projectExists,
    studentProfileExists: rows.recommendationReferences.find((check) => check.recommendation_id === row.id)?.student_profile_exists === true,
    proposedCanonicalProjectKey: projectMapping?.canonicalProjectKey || null,
    projectMappingStatus: projectMapping?.status || "UNSUPPORTED",
    preserveOriginalProjectReference: true,
    preserveStatusAndProgress: true,
  };
}).sort((a, b) => a.recommendationId.localeCompare(b.recommendationId, "en"));
const recommendationManifest = {
  metadata: { inspectedAt: ranAt, identity, queryMode: "BEGIN TRANSACTION READ ONLY; SELECT only; ROLLBACK", studentIdentifierHandling: "studentProfileId was SHA-256 pseudonymized in memory; raw identifier not serialized." },
  productionRowCount: recommendationsById.length,
  uniqueRecommendationIdCount: new Set(recommendationsById.map((row) => row.recommendationId)).size,
  duplicateRecommendationIdCount: recommendationsById.length - new Set(recommendationsById.map((row) => row.recommendationId)).size,
  orphanCount: recommendationOrphans.length,
  statusCounts: recommendationsById.reduce((acc, row) => { acc[row.status] = (acc[row.status] || 0) + 1; return acc; }, {}),
  allRowsPreserveOriginalProjectReference: recommendationsById.every((row) => row.projectExists && row.preserveOriginalProjectReference),
  completedRecommendationIds: recommendationsById.filter((row) => row.status === "COMPLETED").map((row) => row.recommendationId),
  records: recommendationsById,
};

const productionRoleRecords = rows.roles.map((row) => {
  const mapping = roleMappings.get(row.id);
  const skillIds = mapping.productionSkillIds;
  return {
    productionCareerRoleId: row.id,
    title: row.title,
    domain: row.domain,
    productionDescriptionSha256: row.description == null ? null : hash(normalize(row.description)),
    repositoryCanonicalRoleKey: mapping.canonicalRoleKey,
    classification: mapping.classification,
    confidence: mapping.confidence,
    candidateCanonicalRoleKeys: mapping.candidates,
    evidence: mapping.evidence,
    ownerReviewRequired: mapping.ownerReviewRequired,
    existingSkillIds: skillIds,
    existingSkillNames: skillIds.map((id) => skillsById.get(id)?.name).filter(Boolean).sort((a, b) => a.localeCompare(b, "en")),
    relationshipCounts: {
      legacyJoinRoleSkillRows: rows.relationCounts.roleSkillLinks[row.id] || 0,
      requiredSkillsArrayEntries: rows.relationCounts.roleRequiredSkillArray[row.id] || 0,
      projectsUsingAsPrimary: rows.relationCounts.projectPrimaryRoles[row.id] || 0,
      careerAnalyses: rows.relationCounts.roleCareerAnalyses[row.id] || 0,
      skillGaps: rows.relationCounts.roleSkillGaps[row.id] || 0,
      studentTargetProfiles: rows.relationCounts.roleStudentTargets[row.id] || 0,
      resumeTargets: rows.relationCounts.roleResumeTargets[row.id] || 0,
    },
    preserveProductionId: true,
  };
}).sort((a, b) => a.productionCareerRoleId.localeCompare(b.productionCareerRoleId, "en"));
const roleManifest = {
  metadata: { inspectedAt: ranAt, identity, queryMode: "BEGIN TRANSACTION READ ONLY; SELECT only; ROLLBACK", repositorySource: "prisma/data/roles/roles.json" },
  productionRowCount: productionRoleRecords.length,
  uniqueProductionIdCount: new Set(productionRoleRecords.map((row) => row.productionCareerRoleId)).size,
  duplicateProductionIdCount: productionRoleRecords.length - new Set(productionRoleRecords.map((row) => row.productionCareerRoleId)).size,
  orphanRelationshipCount: roleSkillOrphans.length + roleArrayOrphans.length,
  repositoryCanonicalRoleCount: sourceRoles.length,
  productionRecords: productionRoleRecords,
  repositoryOnly: sourceRoles.filter((role) => !candidateCanonicalRoleKeys.has(role.key)).map((role) => ({
    canonicalRoleKey: role.key,
    title: role.title,
    candidateProductionIds: productionRoleRecords.filter((record) => record.candidateCanonicalRoleKeys.includes(role.key)).map((record) => record.productionCareerRoleId),
  })).sort((a, b) => a.canonicalRoleKey.localeCompare(b.canonicalRoleKey, "en")),
};

const productionSkillRecords = rows.skills.map((row) => {
  const mapping = skillMappings.get(row.id);
  return {
    productionSkillId: row.id,
    name: row.name,
    category: row.category,
    repositoryCanonicalSkillKey: mapping.canonicalSkillKey,
    classification: mapping.classification,
    confidence: mapping.confidence,
    candidateCanonicalSkillKeys: mapping.candidates,
    evidence: mapping.evidence,
    ownerReviewRequired: mapping.ownerReviewRequired,
    relationshipCounts: {
      legacyRoleSkillRows: rows.relationCounts.skillRoleLinks[row.id] || 0,
      legacyProjectSkillRows: rows.relationCounts.skillProjectLinks[row.id] || 0,
      studentSkillRows: rows.relationCounts.skillStudentDeclarations[row.id] || 0,
      skillGapRows: rows.relationCounts.skillGaps[row.id] || 0,
      questionRows: rows.relationCounts.skillQuestions[row.id] || 0,
      githubEvidenceRows: rows.relationCounts.skillGitHubEvidence[row.id] || 0,
      linkedInRows: rows.relationCounts.skillLinkedIn[row.id] || 0,
      professionalEvidenceRows: rows.relationCounts.skillProfessionalEvidence[row.id] || 0,
    },
    createdAt: asIso(row.createdAt),
    preserveProductionId: true,
  };
}).sort((a, b) => a.productionSkillId.localeCompare(b.productionSkillId, "en"));
const skillManifest = {
  metadata: { inspectedAt: ranAt, identity, queryMode: "BEGIN TRANSACTION READ ONLY; SELECT only; ROLLBACK", repositorySource: "prisma/data/skills/skills.json" },
  productionRowCount: productionSkillRecords.length,
  uniqueProductionIdCount: new Set(productionSkillRecords.map((row) => row.productionSkillId)).size,
  duplicateProductionIdCount: productionSkillRecords.length - new Set(productionSkillRecords.map((row) => row.productionSkillId)).size,
  orphanRelationshipCount: roleSkillOrphans.length + projectSkillOrphans.length + roleArrayOrphans.length + projectArrayOrphans.length,
  repositoryCanonicalSkillRowCount: sourceSkills.length,
  repositoryCanonicalSkillKeyCount: canonicalSkillsByKey.size,
  productionRecords: productionSkillRecords,
  repositoryOnly: sourceSkills.filter((skill) => !candidateCanonicalSkillKeys.has(skill.key)).map((skill) => ({
    canonicalSkillKey: skill.key,
    name: skill.name,
    category: skill.category,
    candidateProductionIds: productionSkillRecords.filter((record) => record.candidateCanonicalSkillKeys.includes(skill.key)).map((record) => record.productionSkillId),
  })).sort((a, b) => a.canonicalSkillKey.localeCompare(b.canonicalSkillKey, "en")),
};

const roleSkillManifestRows = rows.roleSkills.map((row) => {
  const role = roleMappings.get(row.role_id);
  const skill = skillMappings.get(row.skill_id);
  let classification;
  if (!role) classification = "UNRESOLVED";
  else if (!skill) classification = "UNRESOLVED";
  else if (role.classification === "EXACT_MATCH" && skill.classification === "EXACT_MATCH") classification = "FULLY_MAPPABLE";
  else if (role.classification === "PRODUCTION_ONLY" || skill.classification === "PRODUCTION_ONLY") classification = "UNRESOLVED";
  else if (role.classification === "AMBIGUOUS" || skill.classification === "AMBIGUOUS_MATCH") classification = "BOTH_MAPPINGS_REQUIRE_REVIEW";
  else if (role.classification !== "EXACT_MATCH" && skill.classification !== "EXACT_MATCH") classification = "BOTH_MAPPINGS_REQUIRE_REVIEW";
  else if (role.classification !== "EXACT_MATCH") classification = "ROLE_MAPPING_REQUIRES_REVIEW";
  else classification = "SKILL_MAPPING_REQUIRES_REVIEW";
  return {
    productionCareerRoleId: row.role_id,
    productionSkillId: row.skill_id,
    productionRoleTitle: rolesById.get(row.role_id)?.title || null,
    productionSkillName: skillsById.get(row.skill_id)?.name || null,
    repositoryCanonicalRoleKey: role?.canonicalRoleKey || null,
    repositoryCanonicalSkillKey: skill?.canonicalSkillKey || null,
    classification,
    importanceOrProficiencyAssigned: false,
  };
}).sort((a, b) => a.productionCareerRoleId.localeCompare(b.productionCareerRoleId, "en") || a.productionSkillId.localeCompare(b.productionSkillId, "en"));
const relationshipManifest = {
  metadata: { inspectedAt: ranAt, identity, queryMode: "BEGIN TRANSACTION READ ONLY; SELECT only; ROLLBACK" },
  productionRelationshipCount: roleSkillManifestRows.length,
  uniquePairCount: new Set(roleSkillManifestRows.map((row) => row.productionCareerRoleId + "\u0000" + row.productionSkillId)).size,
  duplicatePairCount: roleSkillManifestRows.length - new Set(roleSkillManifestRows.map((row) => row.productionCareerRoleId + "\u0000" + row.productionSkillId)).size,
  orphanCount: roleSkillManifestRows.filter((row) => !rolesById.has(row.productionCareerRoleId) || !skillsById.has(row.productionSkillId)).length,
  classificationCounts: roleSkillManifestRows.reduce((acc, row) => { acc[row.classification] = (acc[row.classification] || 0) + 1; return acc; }, {}),
  records: roleSkillManifestRows,
};

const pairKey = (ownerId, skillId) => `${ownerId}\u0000${skillId}`;
const roleJoinSet = new Set(rows.roleSkills.map((pair) => pairKey(pair.role_id, pair.skill_id)));
const roleArraySet = new Set(rows.roles.flatMap((role) => (Array.isArray(role.requiredSkills) ? role.requiredSkills : []).map((skillId) => pairKey(role.id, skillId))));
const projectJoinSet = new Set(rows.projectSkills.map((pair) => pairKey(pair.project_id, pair.skill_id)));
const projectArraySet = new Set(rows.projects.flatMap((project) => (Array.isArray(project.requiredSkills) ? project.requiredSkills : []).map((skillId) => pairKey(project.id, skillId))));
const setDifference = (left, right) => [...left].filter((key) => !right.has(key)).length;
const duplicateNormCounts = (records, field) => {
  const counts = new Map();
  for (const row of records) {
    const key = normalize(row[field]);
    if (key) counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts.entries()].filter(([, count]) => count > 1).map(([normalized, count]) => ({ normalized, count })).sort((a, b) => a.normalized.localeCompare(b.normalized, "en"));
};
const checksAgainstPhase5B = {
  projects: { previous: 10, current: rows.projects.length },
  recommendations: { previous: 25, current: rows.recommendations.length },
  careerRoles: { previous: 74, current: rows.roles.length },
  skills: { previous: 222, current: rows.skills.length },
  roleSkillLinks: { previous: 787, current: rows.roleSkills.length },
  projectSkillLinks: { previous: 39, current: rows.projectSkills.length },
};
const constraintCounts = schema.constraints.reduce((acc, row) => {
  const table = row.table_name;
  if (!acc[table]) acc[table] = {};
  acc[table][row.constraint_type] = (acc[table][row.constraint_type] || 0) + 1;
  return acc;
}, {});
const integrity = {
  metadata: { inspectedAt: ranAt, identity, currentBranch: branch, preservedArtifactBytes: artifactStat },
  counts: {
    projects: rows.projects.length,
    projectRecommendations: rows.recommendations.length,
    recommendationsByStatus: recommendationManifest.statusCounts,
    careerRoles: rows.roles.length,
    skills: rows.skills.length,
    careerRoleSkillLinks: rows.roleSkills.length,
    projectSkillLinks: rows.projectSkills.length,
  },
  phase5bComparison: checksAgainstPhase5B,
  schema: {
    tablesPresent: schema.tablesPresent,
    columns: schema.columns,
    constraints: schema.constraints,
    constraintCounts,
    indexes: schema.indexes,
  },
  uniqueness: {
    projectIdsUnique: new Set(rows.projects.map((row) => row.id)).size === rows.projects.length,
    projectRecommendationIdsUnique: new Set(rows.recommendations.map((row) => row.id)).size === rows.recommendations.length,
    careerRoleIdsUnique: new Set(rows.roles.map((row) => row.id)).size === rows.roles.length,
    skillIdsUnique: new Set(rows.skills.map((row) => row.id)).size === rows.skills.length,
    careerRoleSkillPairsUnique: relationshipManifest.uniquePairCount === rows.roleSkills.length,
    projectSkillPairsUnique: new Set(rows.projectSkills.map((row) => row.project_id + "\u0000" + row.skill_id)).size === rows.projectSkills.length,
    duplicateNormalizedProjectTitles: duplicateNormCounts(rows.projects, "title"),
    duplicateNormalizedCareerRoleTitles: duplicateNormCounts(rows.roles, "title"),
    duplicateNormalizedSkillNames: duplicateNormCounts(rows.skills, "name"),
  },
  referentialIntegrity: {
    projectRecommendationOrphans: recommendationOrphans.length,
    projectSkillOrphans: projectSkillOrphans.length,
    careerRoleSkillOrphans: roleSkillOrphans.length,
    careerRoleRequiredSkillsArrayOrphans: roleArrayOrphans.length,
    projectRequiredSkillsArrayOrphans: projectArrayOrphans.length,
    recommendationProfileOrphans: rows.recommendationReferences.filter((row) => !row.student_profile_exists).length,
    orphanExamples: {
      projectRecommendationIds: recommendationOrphans.slice(0, 20).map((row) => row.recommendation_id),
      projectSkillPairs: projectSkillOrphans.slice(0, 20),
      careerRoleSkillPairs: roleSkillOrphans.slice(0, 20),
      careerRoleRequiredSkills: roleArrayOrphans.slice(0, 20),
      projectRequiredSkills: projectArrayOrphans.slice(0, 20),
    },
  },
  relationshipStorageReconciliation: {
    careerRoleSkillJoinOnlyPairs: setDifference(roleJoinSet, roleArraySet),
    careerRoleRequiredSkillsArrayOnlyPairs: setDifference(roleArraySet, roleJoinSet),
    projectSkillJoinOnlyPairs: setDifference(projectJoinSet, projectArraySet),
    projectRequiredSkillsArrayOnlyPairs: setDifference(projectArraySet, projectJoinSet),
    note: "Compared legacy join-table relationships with the requiredSkills arrays; this is a storage-consistency check, not a proposed canonical remapping.",
  },
  mappingCounts: {
    projects: projectManifest.records.reduce((acc, row) => { acc[row.mappingStatus] = (acc[row.mappingStatus] || 0) + 1; return acc; }, {}),
    roles: productionRoleRecords.reduce((acc, row) => { acc[row.classification] = (acc[row.classification] || 0) + 1; return acc; }, {}),
    skills: productionSkillRecords.reduce((acc, row) => { acc[row.classification] = (acc[row.classification] || 0) + 1; return acc; }, {}),
    roleSkillRelationships: relationshipManifest.classificationCounts,
  },
  privacy: {
    rawStudentProfileIdsSerialized: false,
    studentProfileReferencesPseudonymized: true,
    queriedStudentNamesEmailsResumeTextAnswersOrRecommendationContent: false,
  },
  limitations: [
    "Neon project and branch identity are bound to the approved endpoint URL and the owner-supplied Console metadata; PostgreSQL does not return Neon branch ID.",
    "Manifest generation records proposals only; no mapping is approved or applied.",
    "Current schema has no ProjectRole/canonicalKey, so legacy careerRoleId and join-table rows are the inspected relationship evidence.",
  ],
};

const artifacts = [
  ["phase5d-projects.json", projectManifest],
  ["phase5d-project-recommendations.json", recommendationManifest],
  ["phase5d-roles.json", roleManifest],
  ["phase5d-skills.json", skillManifest],
  ["phase5d-role-skill-relationships.json", relationshipManifest],
];
mkdirSync(outDir, { recursive: true });
const hashes = {};
for (const [filename, value] of artifacts) {
  const bytes = Buffer.from(JSON.stringify(value, null, 2) + "\n", "utf8");
  writeFileSync(join(outDir, filename), bytes);
  hashes[filename] = { sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length };
}
const checksumFile = {
  algorithm: "SHA-256",
  generatedAt: ranAt,
  files: hashes,
  selfChecksum: "Omitted because a file cannot contain its own final-content checksum; record it in PHASE5D_PRODUCTION_INTEGRITY_REPORT.md.",
};
const checksumBytes = Buffer.from(JSON.stringify(checksumFile, null, 2) + "\n", "utf8");
writeFileSync(join(outDir, "phase5d-manifest-checksums.json"), checksumBytes);
const checksumManifestHash = createHash("sha256").update(checksumBytes).digest("hex");
console.log(JSON.stringify({
  inspectedAt: ranAt,
  identity: { endpointId: expected.endpointId, database: expected.database, role: expected.role, transactionReadOnly: "on" },
  counts: integrity.counts,
  phase5bComparison: checksAgainstPhase5B,
  integrity: { uniqueness: integrity.uniqueness, referentialIntegrity: integrity.referentialIntegrity },
  mappings: integrity.mappingCounts,
  manifestChecksums: hashes,
  manifestChecksumsFileSha256: checksumManifestHash,
  outputDirectory: "prisma/data/reconciliation",
}, null, 2));
