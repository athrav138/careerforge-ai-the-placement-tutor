#!/usr/bin/env node
/**
 * Phase 5B production read-only inspection.
 *
 * Executes ONLY SELECT statements against information_schema / pg catalogs
 * and the _prisma_migrations ledger, inside a READ ONLY transaction.
 * Target: the Console-verified production endpoint configured as
 * DATABASE_URL in .env (ep-fancy-bread-axzex13s, branch production,
 * project CareerForge-AI / frosty-star-74114153).
 *
 * No writes, no migrations, no seeds, no importer. Credentials are read
 * from .env and never printed.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Load DATABASE_URL from .env without printing it.
const envText = readFileSync(join(root, ".env"), "utf8");
const dbUrl = envText.match(/^DATABASE_URL=(.*)$/m)?.[1]?.trim().replace(/^["']|["']$/g, "");
if (!dbUrl) {
  console.error("DATABASE_URL not found in .env");
  process.exit(1);
}
// Offline hostname verification against the Console-verified endpoint.
const host = new URL(dbUrl).hostname;
if (!host.startsWith("ep-fancy-bread-axzex13s")) {
  console.error(`HOSTNAME MISMATCH: configured host ${host} is not the verified production endpoint ep-fancy-bread-axzex13s`);
  process.exit(1);
}
process.env.DATABASE_URL = dbUrl;

const { PrismaClient } = await import("@prisma/client");
const prisma = new PrismaClient();

const TABLES_OF_INTEREST = [
  "Project", "ProjectRole", "CareerRole", "Skill", "RoleSkill",
  "ProjectRecommendation", "DatasetImport", "DataSource",
  "LearningResource", "SkillRelation", "_CareerRoleRequiredSkills",
  "JobApplication", "JobOpportunity", "JobRecommendation", "Notification",
];

const out = { ranAt: new Date().toISOString(), host, sections: {} };
const q = async (tx, sql) => tx.$queryRawUnsafe(sql);

try {
  await prisma.$transaction(async (tx) => {
    // Enforce read-only at the transaction level as the first statement.
    await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");

    // A. Identity
    out.sections.identity = await q(tx,
      `SELECT current_database() AS db, current_user AS role,
              current_schema() AS schema, version() AS server_version,
              inet_server_addr() AS server_addr, inet_server_port() AS server_port`);

    // B. Migration ledger (sanitized: no logs content)
    try {
      out.sections.migrations = await q(tx,
        `SELECT migration_name, checksum, started_at, finished_at,
                rolled_back_at, applied_steps_count,
                (logs IS NOT NULL) AS has_logs
         FROM "_prisma_migrations" ORDER BY started_at`);
    } catch (e) {
      out.sections.migrations = { error: e.code || e.message };
    }

    // C. Table existence (names are fixed constants — safe to inline)
    const tableList = TABLES_OF_INTEREST.map((t) => `'${t}'`).join(",");
    const tableRows = await q(tx,
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_name IN (${tableList})
       ORDER BY table_name`);
    out.sections.tablesPresent = tableRows.map((r) => r.table_name);

    // Columns for present tables of interest
    const present = new Set(out.sections.tablesPresent);
    const cols = {};
    const idx = {};
    const cons = {};
    for (const t of TABLES_OF_INTEREST) {
      if (!present.has(t)) { cols[t] = null; idx[t] = null; cons[t] = null; continue; }
      cols[t] = await q(tx,
        `SELECT column_name, data_type, is_nullable, column_default
         FROM information_schema.columns
         WHERE table_schema='public' AND table_name='${t}'
         ORDER BY ordinal_position`);
      idx[t] = await q(tx,
        `SELECT indexname, indexdef FROM pg_indexes
         WHERE schemaname='public' AND tablename='${t}' ORDER BY indexname`);
      cons[t] = await q(tx,
        `SELECT constraint_name, constraint_type FROM information_schema.table_constraints
         WHERE table_schema='public' AND table_name='${t}' ORDER BY constraint_name`);
    }
    out.sections.columns = cols;
    out.sections.indexes = idx;
    out.sections.constraints = cons;

    // D. Aggregate counts (conditional on verified columns/tables)
    const counts = {};
    const colSet = (t) => new Set((cols[t] || []).map((c) => c.column_name));

    if (present.has("Project")) {
      counts.projectTotal = (await q(tx, `SELECT COUNT(*)::int AS n FROM "Project"`))[0].n;
      const pc = colSet("Project");
      if (pc.has("difficulty")) {
        counts.projectByDifficulty = await q(tx,
          `SELECT difficulty, COUNT(*)::int AS n FROM "Project" GROUP BY difficulty ORDER BY difficulty`);
      }
      if (pc.has("canonicalKey")) {
        counts.projectCanonicalKeyRows = (await q(tx,
          `SELECT COUNT(*)::int AS n FROM "Project" WHERE "canonicalKey" IS NOT NULL`))[0].n;
        counts.projectCanonicalKeyDuplicates = await q(tx,
          `SELECT "canonicalKey", COUNT(*)::int AS n FROM "Project"
           WHERE "canonicalKey" IS NOT NULL GROUP BY "canonicalKey" HAVING COUNT(*) > 1`);
      }
      if (pc.has("careerRoleId")) {
        counts.projectWithCareerRole = (await q(tx,
          `SELECT COUNT(*)::int AS n FROM "Project" WHERE "careerRoleId" IS NOT NULL`))[0].n;
      }
    }
    if (present.has("ProjectRole")) {
      counts.projectRoleRows = (await q(tx, `SELECT COUNT(*)::int AS n FROM "ProjectRole"`))[0].n;
      counts.projectRolePrimary = (await q(tx,
        `SELECT COUNT(*)::int AS n FROM "ProjectRole" WHERE "isPrimary" = true`))[0].n;
    }
    if (present.has("ProjectRecommendation")) {
      counts.projectRecommendationRows = (await q(tx,
        `SELECT COUNT(*)::int AS n FROM "ProjectRecommendation"`))[0].n;
      if (colSet("ProjectRecommendation").has("status")) {
        counts.projectRecommendationByStatus = await q(tx,
          `SELECT status, COUNT(*)::int AS n FROM "ProjectRecommendation" GROUP BY status ORDER BY status`);
      }
    }
    if (present.has("CareerRole")) {
      counts.careerRoleRows = (await q(tx, `SELECT COUNT(*)::int AS n FROM "CareerRole"`))[0].n;
    }
    if (present.has("Skill")) {
      counts.skillRows = (await q(tx, `SELECT COUNT(*)::int AS n FROM "Skill"`))[0].n;
    }
    if (present.has("_CareerRoleRequiredSkills")) {
      counts.legacyRoleSkillRows = (await q(tx,
        `SELECT COUNT(*)::int AS n FROM "_CareerRoleRequiredSkills"`))[0].n;
    }
    if (present.has("RoleSkill")) {
      counts.roleSkillRows = (await q(tx, `SELECT COUNT(*)::int AS n FROM "RoleSkill"`))[0].n;
    }
    if (present.has("DatasetImport")) {
      counts.datasetImportRows = (await q(tx, `SELECT COUNT(*)::int AS n FROM "DatasetImport"`))[0].n;
    }
    out.sections.counts = counts;
  }, { timeout: 60000 });
} catch (e) {
  out.fatal = { code: e.code || null, message: String(e.message || e).slice(0, 300) };
} finally {
  await prisma.$disconnect();
}

const outPath = join(root, "scripts", "phase5b-inspection-result.json");
writeFileSync(outPath, JSON.stringify(out, null, 2));
console.log("Wrote", outPath);
if (out.fatal) { console.error("FATAL:", out.fatal); process.exit(2); }
console.log("identity:", JSON.stringify(out.sections.identity));
console.log("tables present:", out.sections.tablesPresent.join(", ") || "(none of interest)");
