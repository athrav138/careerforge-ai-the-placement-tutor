#!/usr/bin/env node
/**
 * Career Intelligence Knowledge Base importer.
 *
 * Loads curated JSON datasets from prisma/data/** and upserts them into the
 * normalized Neon/Postgres schema. Idempotent: safe to re-run.
 *
 * Usage:
 *   node scripts/import-career-intelligence.mjs --dry-run   # validate only, no DB writes
 *   node scripts/import-career-intelligence.mjs             # import into DATABASE_URL
 *   node scripts/import-career-intelligence.mjs --batch=career-intel-v1
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { PrismaClient } from "@prisma/client";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = join(root, "prisma", "data");
const dryRun = process.argv.includes("--dry-run");
const batchArg = process.argv.find((a) => a.startsWith("--batch="));
const BATCH_KEY = batchArg ? batchArg.split("=")[1] : `career-intel-${new Date().toISOString().slice(0, 10)}`;

const loadJson = (rel) => JSON.parse(readFileSync(join(DATA, rel), "utf8"));

// ---------- load datasets ----------
const skillsData = loadJson("skills/skills.json");
const rolesData = loadJson("roles/roles.json");
const relationsData = loadJson("skill-relations/skill-relations.json");
const projectsData = loadJson("projects/projects.json");
const projectGuidesData = loadJson("projects/project-learning-guides.v1.json");
const resourcesData = loadJson("learning-resources/learning-resources.json");
const sourcesData = loadJson("sources/sources.json");

// ---------- validation ----------
const errors = [];
const warnings = [];
const err = (msg) => errors.push(msg);
const warn = (msg) => warnings.push(msg);

const uniq = (arr, label) => {
  const seen = new Set();
  for (const x of arr) {
    if (seen.has(x)) err(`Duplicate ${label}: ${x}`);
    seen.add(x);
  }
  return seen;
};

// Merge duplicate skill names: later entries become aliases of the first.
const skillKeyAlias = new Map(); // dupKey -> canonicalKey
const canonicalSkills = [];
const seenSkillNames = new Map();
for (const s of skillsData) {
  const existing = seenSkillNames.get(s.name);
  if (existing) {
    skillKeyAlias.set(s.key, existing.key);
    existing.aliases = [...new Set([...(existing.aliases || []), ...(s.aliases || []), s.key])];
    warn(`Merged duplicate skill name "${s.name}": ${s.key} -> ${existing.key}`);
    continue;
  }
  seenSkillNames.set(s.name, s);
  canonicalSkills.push(s);
}
const resolveSkillKey = (k) => skillKeyAlias.get(k) || k;

const skillKeys = uniq(skillsData.map((s) => s.key), "skill key");
const skillNames = new Set();
for (const s of skillsData) {
  if (!s.key || !s.name || !s.category) err(`Skill missing key/name/category: ${JSON.stringify(s).slice(0, 120)}`);
  if (skillNames.has(s.name)) warn(`Duplicate skill name (will merge on upsert): ${s.name}`);
  skillNames.add(s.name);
}

const roleKeys = uniq(rolesData.map((r) => r.key), "role key");
for (const r of rolesData) {
  if (!r.title || !r.family) err(`Role missing title/family: ${r.key}`);
  if (!Array.isArray(r.skills) || r.skills.length === 0) err(`Role ${r.key} has no skills`);
  for (const m of r.skills || []) {
    if (!skillKeys.has(m.skill)) err(`Role ${r.key} references unknown skill: ${m.skill}`);
    if (m.importance < 1 || m.importance > 5) err(`Role ${r.key} skill ${m.skill} importance out of range`);
    if (m.proficiency < 1 || m.proficiency > 5) err(`Role ${r.key} skill ${m.skill} proficiency out of range`);
  }
}

const projectKeys = uniq(projectsData.map((p) => p.key), "project key");
for (const p of projectsData) {
  if (!p.title) err(`Project missing title: ${p.key}`);
  for (const s of p.skills || []) if (!skillKeys.has(s)) err(`Project ${p.key} references unknown skill: ${s}`);
  for (const r of p.roles || []) if (!roleKeys.has(r.key)) err(`Project ${p.key} references unknown role: ${r.key}`);
  for (const pr of p.prerequisites || []) if (!skillKeys.has(pr)) warn(`Project ${p.key} prerequisite not a catalogue skill: ${pr}`);
  if (!Number.isInteger(p.estimatedHours) || p.estimatedHours <= 0) err(`Project ${p.key} estimatedHours must be a positive integer`);
}

// The current Prisma Project model does not persist these guide fields. Validate
// the companion catalog during dry runs so incomplete guides cannot be mistaken
// for imported database content.
const guides = projectGuidesData.guides || [];
const guideByKey = new Map();
for (const guide of guides) {
  if (guideByKey.has(guide.projectKey)) err(`Duplicate learning guide: ${guide.projectKey}`);
  guideByKey.set(guide.projectKey, guide);
  if (!projectKeys.has(guide.projectKey)) err(`Learning guide references unknown project: ${guide.projectKey}`);
  const words = (guide.overview || "").trim().split(/\s+/).filter(Boolean).length;
  if (words < 150 || words > 250) err(`Learning guide ${guide.projectKey} overview must contain 150-250 words (found ${words})`);
  if ((guide.learningObjectives || []).length < 5 || guide.learningObjectives.length > 8) err(`Learning guide ${guide.projectKey} needs 5-8 objectives`);
  if ((guide.implementationPhases || []).length < 6 || guide.implementationPhases.length > 10) err(`Learning guide ${guide.projectKey} needs 6-10 implementation phases`);
  if ((guide.assessmentRubric || []).reduce((sum, row) => sum + row.points, 0) !== 100) err(`Learning guide ${guide.projectKey} rubric must total 100 points`);
  if ((guide.placementGuidance?.interviewQuestions || []).length !== 5) err(`Learning guide ${guide.projectKey} needs five interview questions`);
  if (guide.primaryRoleId && !roleKeys.has(guide.primaryRoleId)) err(`Learning guide ${guide.projectKey} references unknown primary role ${guide.primaryRoleId}`);
  for (const mapping of guide.skillMappings || []) if (!skillKeys.has(mapping.skillId)) err(`Learning guide ${guide.projectKey} references unknown skill ${mapping.skillId}`);
}
if (guides.length !== projectsData.length || projectsData.some((p) => !guideByKey.has(p.key))) {
  err(`Learning guide catalog must cover each project exactly once (${guides.length} guides for ${projectsData.length} projects)`);
}

for (const rel of relationsData) {
  if (!skillKeys.has(rel.from)) err(`Relation from unknown skill: ${rel.from}`);
  if (!skillKeys.has(rel.to)) err(`Relation to unknown skill: ${rel.to}`);
  if (!["REQUIRES", "RELATED_TO"].includes(rel.type)) err(`Relation bad type: ${rel.type}`);
}

for (const res of resourcesData) {
  if (!res.title || !res.url) err(`Resource missing title/url: ${res.key || "?"}`);
  try { new URL(res.url); } catch { err(`Resource ${res.key} invalid URL: ${res.url}`); }
  for (const s of res.skills || []) if (!skillKeys.has(s)) warn(`Resource ${res.key} references unknown skill: ${s}`);
}

uniq(sourcesData.map((s) => s.key), "source key");

// Prerequisite cycle detection (PREREQUISITE edges only)
{
  const adj = new Map();
  for (const rel of relationsData) {
    if (rel.type !== "REQUIRES") continue;
    if (!adj.has(rel.from)) adj.set(rel.from, []);
    adj.get(rel.from).push(rel.to);
  }
  const state = new Map(); // 0=unvisited 1=in-stack 2=done
  const stack = [];
  const visit = (n) => {
    state.set(n, 1); stack.push(n);
    for (const m of adj.get(n) || []) {
      if (state.get(m) === 1) err(`Prerequisite cycle detected: ${[...stack.slice(stack.indexOf(m)), m].join(" -> ")}`);
      else if (!state.get(m)) visit(m);
    }
    stack.pop(); state.set(n, 2);
  };
  for (const n of adj.keys()) if (!state.get(n)) visit(n);
}

// ---------- normalization maps ----------
const skillKeyToName = new Map(skillsData.map((s) => [s.key, s.name]));
const FAMILY_TO_DOMAIN = {
  SOFTWARE_ENGINEERING: "Software Engineering",
  DATA_ANALYTICS: "Data Analytics",
  DATA_SCIENCE: "Data Science",
  DATA_ENGINEERING: "Data Engineering",
  AI_ML: "Artificial Intelligence & Machine Learning",
  CYBERSECURITY: "Cybersecurity",
  CLOUD_DEVOPS: "Cloud & DevOps",
  TESTING_QA: "Testing & Quality Assurance",
  NETWORKING: "Networking & Systems",
  PROFESSIONAL: "Professional Skills",
  EMERGING_TECHNOLOGIES: "Emerging Technologies",
};
const domainFor = (family) => FAMILY_TO_DOMAIN[family] || family || "General";

const profScoreMap = { BEGINNER: 0, BASIC: 40, INTERMEDIATE: 60, ADVANCED: 80 };
const importanceMap = (n) => (n >= 5 ? "ESSENTIAL" : n >= 3 ? "IMPORTANT" : "OPTIONAL");
const profMap = (n) => (n <= 1 ? "BEGINNER" : n === 2 ? "BASIC" : n === 3 ? "INTERMEDIATE" : "ADVANCED");
const suitabilityMap = (lvl, entry) => (entry ? "ENTRY_LEVEL" : lvl === "senior" ? "SENIOR" : lvl === "mid" ? "MID" : "JUNIOR");
const relTypeMap = { REQUIRES: "PREREQUISITE", RELATED_TO: "RELATED" };
const verifyMap = { VERIFIED: "VERIFIED_EXTERNAL", CURATED: "CURATED_CONCEPT", UNVERIFIED: "UNVERIFIED" };
const resTypeMap = { REFERENCE: "ARTICLE", PRACTICE: "COURSE" };

if (errors.length) {
  console.error("VALIDATION FAILED");
  for (const e of errors) console.error("  ERROR:", e);
  process.exit(1);
}
if (warnings.length) {
  console.warn(`WARNINGS (${warnings.length}):`);
  for (const w of warnings) console.warn("  -", w);
}

const summary = {
  skills: skillsData.length,
  roles: rolesData.length,
  roleSkillMappings: rolesData.reduce((a, r) => a + r.skills.length, 0),
  skillRelations: relationsData.length,
  projects: projectsData.length,
  projectLearningGuides: guides.length,
  projectRoleLinks: projectsData.reduce((a, p) => a + p.roles.length, 0),
  learningResources: resourcesData.length,
  dataSources: sourcesData.length,
};
console.log("Dataset summary:", summary);

if (dryRun) {
  console.log("Project learning guides validated locally; guide fields remain in the versioned JSON catalog and are not persisted by the current Prisma Project model/importer.");
  console.log("DRY RUN: validation passed. No Prisma Client initialized and no database writes performed.");
  process.exit(0);
}

// ---------- import ----------
const prisma = new PrismaClient();
const counts = { skills: 0, roles: 0, roleSkills: 0, relations: 0, projects: 0, projectRoles: 0, resources: 0, sources: 0 };

try {
  // Data sources (provenance)
  for (const src of sourcesData) {
    await prisma.dataSource.upsert({
      where: { name: src.name },
      update: { url: src.url, license: src.license, attribution: src.attribution, notes: src.notes },
      create: { name: src.name, url: src.url, license: src.license, attribution: src.attribution, notes: src.notes },
    });
    counts.sources++;
  }
  const kbSource = await prisma.dataSource.upsert({
    where: { name: "Career Intelligence Knowledge Base (curated)" },
    update: {},
    create: { name: "Career Intelligence Knowledge Base (curated)", notes: "Hand-curated datasets under prisma/data imported by scripts/import-career-intelligence.mjs", license: "Project-internal", attribution: "CareerForge" },
  });

  // Skills (unique by name)
  const skillIdByKey = new Map();
  const skillIdByName = new Map();
  for (const s of canonicalSkills) {
    const rec = await prisma.skill.upsert({
      where: { name: s.name },
      update: {
        category: s.category,
        description: s.description ?? null,
        aliases: s.aliases || [],
        isTechnical: s.isTechnical ?? null,
      },
      create: {
        name: s.name,
        category: s.category,
        description: s.description ?? null,
        aliases: s.aliases || [],
        isTechnical: s.isTechnical ?? null,
      },
    });
    skillIdByKey.set(s.key, rec.id);
    skillIdByName.set(s.name, rec.id);
    counts.skills++;
  }
  // resolve aliases collisions: ensure each skill's own normalized name resolvable
  for (const s of skillsData) {
    const id = skillIdByKey.get(resolveSkillKey(s.key));
    if (!id) err(`Internal: missing skill id for ${s.key}`);
  }

  // Career roles (unique by canonicalKey)
  const roleIdByKey = new Map();
  const roleByKey = new Map(rolesData.map((r) => [r.key, r]));
  for (const r of rolesData) {
    const skillIds = r.skills.map((m) => skillIdByKey.get(resolveSkillKey(m.skill))).filter(Boolean);
    const rec = await prisma.careerRole.upsert({
      where: { canonicalKey: r.key },
      update: {
        title: r.title,
        domain: domainFor(r.family),
        description: r.description ?? null,
        family: r.family,
        alternativeTitles: r.altTitles || [],
        shortDescription: r.short || r.description?.slice(0, 200) || null,
        responsibilities: r.responsibilities || [],
        entryLevelSuitability: suitabilityMap(r.experienceLevel, r.entryLevel),
        experienceLevel: r.experienceLevel || null,
        requiredSkills: skillIds,
        source: "CURATED_DATASET",
        verifiedAt: new Date(),
      },
      create: {
        canonicalKey: r.key,
        title: r.title,
        domain: domainFor(r.family),
        description: r.description ?? null,
        family: r.family,
        alternativeTitles: r.altTitles || [],
        shortDescription: r.short || r.description?.slice(0, 200) || null,
        responsibilities: r.responsibilities || [],
        entryLevelSuitability: suitabilityMap(r.experienceLevel, r.entryLevel),
        experienceLevel: r.experienceLevel || null,
        requiredSkills: skillIds,
        source: "CURATED_DATASET",
        verifiedAt: new Date(),
      },
    });
    roleIdByKey.set(r.key, rec.id);
    counts.roles++;

    for (const m of r.skills) {
      const skillId = skillIdByKey.get(resolveSkillKey(m.skill));
      if (!skillId) continue;
      await prisma.roleSkill.upsert({
        where: { careerRoleId_skillId: { careerRoleId: rec.id, skillId } },
        update: {
          importance: importanceMap(m.importance),
          requiredProficiency: profMap(m.proficiency),
          requiredScore: profScoreMap[profMap(m.proficiency)],
          mandatory: !!m.mandatory,
          reason: m.reason ?? null,
          source: "CURATED_DATASET",
          verifiedAt: new Date(),
        },
        create: {
          careerRoleId: rec.id,
          skillId,
          importance: importanceMap(m.importance),
          requiredProficiency: profMap(m.proficiency),
          requiredScore: profScoreMap[profMap(m.proficiency)],
          mandatory: !!m.mandatory,
          reason: m.reason ?? null,
          source: "CURATED_DATASET",
          verifiedAt: new Date(),
        },
      });
      counts.roleSkills++;
    }
  }

  // Skill relations
  for (const rel of relationsData) {
    const fromId = skillIdByKey.get(resolveSkillKey(rel.from));
    const toId = skillIdByKey.get(resolveSkillKey(rel.to));
    if (!fromId || !toId) continue;
    const type = relTypeMap[rel.type] || rel.type;
    await prisma.skillRelation.upsert({
      where: { fromSkillId_toSkillId_type: { fromSkillId: fromId, toSkillId: toId, type } },
      update: {},
      create: { fromSkillId: fromId, toSkillId: toId, type },
    });
    counts.relations++;
  }

  // Projects + project-role links
  for (const p of projectsData) {
    const primaryRole = p.roles.find((r) => r.isPrimary) || p.roles[0];
    const careerRoleId = primaryRole ? roleIdByKey.get(primaryRole.key) || null : null;
    const skillIds = (p.skills || []).map((k) => skillIdByKey.get(resolveSkillKey(k))).filter(Boolean);
    const prereqIds = (p.prerequisites || []).map((k) => skillIdByKey.get(resolveSkillKey(k))).filter(Boolean);
    const rec = await prisma.project.upsert({
      where: { canonicalKey: p.key },
      update: {
        title: p.title,
        description: p.description ?? null,
        difficulty: p.difficulty || "INTERMEDIATE",
        domain: careerRoleId ? (await prisma.careerRole.findUnique({ where: { id: careerRoleId }, select: { domain: true } }))?.domain || "General" : "General",
        technologies: p.skills?.map((k) => skillKeyToName.get(k)).filter(Boolean) || [],
        requiredSkills: skillIds,
        skillRelations: { set: skillIds.map((id) => ({ id })) },
        estimatedDuration: p.estimatedHours ?? null,
        careerRoleId,
        shortDescription: p.description?.slice(0, 200) || null,
        learningOutcomes: p.outcomes || [],
        prerequisiteSkillIds: prereqIds,
        category: p.category || null,
        portfolioValue: p.portfolioValue != null ? String(p.portfolioValue) : null,
        source: p.source || "CURATED_DATASET",
        verificationStatus: verifyMap[p.verificationStatus] || p.verificationStatus || null,
      },
      create: {
        canonicalKey: p.key,
        title: p.title,
        description: p.description ?? null,
        difficulty: p.difficulty || "INTERMEDIATE",
        domain: careerRoleId ? (await prisma.careerRole.findUnique({ where: { id: careerRoleId }, select: { domain: true } }))?.domain || "General" : "General",
        technologies: p.skills?.map((k) => skillKeyToName.get(k)).filter(Boolean) || [],
        requiredSkills: skillIds,
        skillRelations: { set: skillIds.map((id) => ({ id })) },
        estimatedDuration: p.estimatedHours ?? null,
        careerRoleId,
        shortDescription: p.description?.slice(0, 200) || null,
        learningOutcomes: p.outcomes || [],
        prerequisiteSkillIds: prereqIds,
        category: p.category || null,
        portfolioValue: p.portfolioValue != null ? String(p.portfolioValue) : null,
        source: p.source || "CURATED_DATASET",
        verificationStatus: verifyMap[p.verificationStatus] || p.verificationStatus || null,
      },
    });
    counts.projects++;
    for (const pr of p.roles || []) {
      const rid = roleIdByKey.get(pr.key);
      if (!rid) continue;
      await prisma.projectRole.upsert({
        where: { projectId_careerRoleId: { projectId: rec.id, careerRoleId: rid } },
        update: { isPrimary: !!pr.isPrimary },
        create: { projectId: rec.id, careerRoleId: rid, isPrimary: !!pr.isPrimary },
      });
      counts.projectRoles++;
    }
  }

  // Learning resources (idempotent via url lookup; link skills)
  for (const res of resourcesData) {
    const skillIds = (res.skills || []).map((k) => skillIdByKey.get(resolveSkillKey(k))).filter(Boolean);
    const data = {
      title: res.title,
      provider: res.provider ?? null,
      url: res.url,
      type: resTypeMap[res.type] || res.type || "ARTICLE",
      difficulty: res.difficulty ?? null,
      durationMinutes: res.durationMinutes ?? null,
      language: res.language ?? null,
      isFree: res.isFree ?? null,
      outcomes: res.outcomes || [],
      source: res.source ?? null,
      verificationStatus: verifyMap[res.verificationStatus] || res.verificationStatus || null,
      lastVerifiedAt: res.lastVerifiedAt ? new Date(res.lastVerifiedAt) : null,
      skills: { set: skillIds.map((id) => ({ id })) },
    };
    const existing = await prisma.learningResource.findFirst({ where: { url: res.url } });
    if (existing) {
      await prisma.learningResource.update({ where: { id: existing.id }, data });
    } else {
      await prisma.learningResource.create({ data });
    }
    counts.resources++;
  }

  // Import provenance records
  const entityCounts = [
    ["Skill", counts.skills], ["CareerRole", counts.roles], ["RoleSkill", counts.roleSkills],
    ["SkillRelation", counts.relations], ["Project", counts.projects],
    ["ProjectRole", counts.projectRoles], ["LearningResource", counts.resources], ["DataSource", counts.sources],
  ];
  for (const [entityType, recordCount] of entityCounts) {
    await prisma.datasetImport.create({
      data: {
        dataSourceId: kbSource.id,
        entityType,
        batchKey: BATCH_KEY,
        dryRun: false,
        recordCount,
        status: "SUCCESS",
        details: { summary, warnings: warnings.length },
      },
    });
  }

  console.log("IMPORT COMPLETE", counts);
  console.log("Batch:", BATCH_KEY);
} finally {
  await prisma.$disconnect();
}
