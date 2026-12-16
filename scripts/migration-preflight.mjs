import "dotenv/config";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";

const here = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(here, "..", "prisma", "migrations");
const prisma = new PrismaClient();
const cleanupMigration = "20261205120000_remove_unlisted_job_and_notification_modules";
const indexMigration = "20261205130000_add_student_query_indexes";
const phaseFourMigration = "20260926150140_phase4_assessment_engine";

export const APPLIED_CHECKSUM_ALLOWLIST = Object.freeze({});

export function evaluateAppliedChecksums(completedEntries, getRepoChecksum, ownerAcceptances = {}, targetIdentity = {}, customAllowlist = null) {
  const checksumMismatches = [];
  const allowlistedMatches = [];
  const ownerAcceptanceRequired = [];
  const ownerAcceptanceInvalid = [];
  const allowlist = customAllowlist || APPLIED_CHECKSUM_ALLOWLIST;

  function validateAcceptance(name, acceptance, allowed, ledgerChecksum, repoChecksum) {
    if (!acceptance || typeof acceptance !== "object") return "acceptance record is missing or not an object";
    if (acceptance.migration !== name) return `acceptance migration '${acceptance.migration}' does not match '${name}'`;
    if (acceptance.ledgerChecksum !== ledgerChecksum) return "acceptance ledgerChecksum does not match";
    if (acceptance.repoChecksum !== repoChecksum) return "acceptance repoChecksum does not match";
    if (acceptance.decision !== "ACCEPT_HISTORICAL_DATA_LOSS") return "acceptance decision must be ACCEPT_HISTORICAL_DATA_LOSS";
    if (!acceptance.approvalRecordId) return "acceptance missing approvalRecordId";
    if (!acceptance.approvalDoc) return "acceptance missing approvalDoc";
    if (!acceptance.approver) return "acceptance missing approver";
    if (!acceptance.approvalDate) return "acceptance missing approvalDate";
    if (!acceptance.scope || acceptance.scope !== "migration_deployment") return "acceptance scope must be 'migration_deployment'";
    if (acceptance.targetDatabase && targetIdentity.database && acceptance.targetDatabase !== targetIdentity.database) {
      return `acceptance targetDatabase '${acceptance.targetDatabase}' does not match current '${targetIdentity.database}'`;
    }
    if (acceptance.targetBranch && targetIdentity.branch && acceptance.targetBranch !== targetIdentity.branch) {
      return `acceptance targetBranch '${acceptance.targetBranch}' does not match current '${targetIdentity.branch}'`;
    }
    return null;
  }

  for (const [name, row] of completedEntries) {
    const repoChecksum = getRepoChecksum(name);
    if (!repoChecksum || repoChecksum === row.checksum) continue;
    const allowed = Object.prototype.hasOwnProperty.call(allowlist, name)
      ? allowlist[name]
      : null;
    if (
      allowed &&
      row.checksum === allowed.ledgerChecksum &&
      repoChecksum === allowed.repoChecksum
    ) {
      const acceptance = ownerAcceptances[name];
      if (allowed.requiresOwnerAcceptance) {
        const validationError = validateAcceptance(name, acceptance, allowed, row.checksum, repoChecksum);
        if (validationError) {
          ownerAcceptanceInvalid.push({
            migration: name,
            ledgerChecksum: row.checksum,
            repoChecksum,
            requiredDoc: allowed.ownerDecisionDoc,
            reason: validationError,
          });
          continue;
        }
      }
      allowlistedMatches.push({
        migration: name,
        ledgerChecksum: row.checksum,
        repoChecksum,
        ownerAccepted: !!acceptance,
      });
      continue;
    }
    checksumMismatches.push(name);
  }
  return { checksumMismatches, allowlistedMatches, ownerAcceptanceRequired, ownerAcceptanceInvalid };
}
const resumeIndexSpecs = [
  { name: "CareerAnalysis_profile_role_created_idx", table: "CareerAnalysis", columns: ["studentProfileId", "careerRoleId", "createdAt"] },
  { name: "LearningRoadmap_profile_role_status_updated_idx", table: "LearningRoadmap", columns: ["studentProfileId", "careerRoleId", "status", "updatedAt"] },
  { name: "Resume_profile_targetCareer_created_idx", table: "Resume", columns: ["studentProfileId", "targetCareerId", "createdAt"] },
  { name: "ProjectRecommendation_profile_status_relevance_idx", table: "ProjectRecommendation", columns: ["studentProfileId", "status", "relevanceScore"] },
  { name: "AssessmentAttempt_profile_status_completed_idx", table: "AssessmentAttempt", columns: ["studentProfileId", "status", "completedAt"] },
];
const archivePairs = [
  ["JobOpportunity", "_RemovedModule_JobOpportunityArchive"],
  ["JobRecommendation", "_RemovedModule_JobRecommendationArchive"],
  ["JobApplication", "_RemovedModule_JobApplicationArchive"],
  ["Notification", "_RemovedModule_NotificationArchive"],
];

function digestMigration(name) {
  const sql = readFileSync(path.join(migrationsDir, name, "migration.sql"));
  return createHash("sha256").update(sql).digest("hex");
}

function quoteIdentifier(value) {
  return `"${value.replaceAll('"', '""')}"`;
}

async function tableExists(name) {
  const rows = await prisma.$queryRawUnsafe(
    "SELECT to_regclass($1) IS NOT NULL AS present",
    `public.${quoteIdentifier(name)}`,
  );
  return rows[0]?.present === true;
}

async function archiveInventory(source, archive) {
  const sourceExists = await tableExists(source);
  const archiveExists = await tableExists(archive);
  if (!sourceExists) return { source, archive, sourceExists, archiveExists, blocker: "source table missing" };
  const sourceId = quoteIdentifier(source);
  const archiveId = quoteIdentifier(archive);
  const sourceCount = await prisma.$queryRawUnsafe(`SELECT count(*)::bigint AS count FROM ${sourceId}`);
  if (!archiveExists) {
    return { source, archive, sourceExists, archiveExists, sourceRows: sourceCount[0].count.toString(), archiveRows: "0", missingRows: sourceCount[0].count.toString(), conflictRows: "0", orphanArchiveRows: "0" };
  }

  const shape = await prisma.$queryRawUnsafe(
    `SELECT
      (SELECT jsonb_agg(jsonb_build_array(column_name, ordinal_position, data_type, udt_name, is_nullable) ORDER BY ordinal_position)
       FROM information_schema.columns WHERE table_schema='public' AND table_name=$1) AS source_shape,
      (SELECT jsonb_agg(jsonb_build_array(column_name, ordinal_position, data_type, udt_name, is_nullable) ORDER BY ordinal_position)
       FROM information_schema.columns WHERE table_schema='public' AND table_name=$2) AS archive_shape`,
    source,
    archive,
  );
  const counts = await prisma.$queryRawUnsafe(
    `SELECT
       (SELECT count(*)::bigint FROM ${sourceId} s LEFT JOIN ${archiveId} a USING ("id") WHERE a."id" IS NULL) AS missing,
       (SELECT count(*)::bigint FROM ${sourceId} s JOIN ${archiveId} a USING ("id") WHERE to_jsonb(s) IS DISTINCT FROM to_jsonb(a)) AS conflicts,
       (SELECT count(*)::bigint FROM ${archiveId} a LEFT JOIN ${sourceId} s USING ("id") WHERE s."id" IS NULL) AS orphan_archives,
       (SELECT count(*)::bigint FROM ${archiveId}) AS archive_count`,
  );
  return {
    source,
    archive,
    sourceExists,
    archiveExists,
    shapeMatches: JSON.stringify(shape[0].source_shape) === JSON.stringify(shape[0].archive_shape),
    sourceRows: sourceCount[0].count.toString(),
    archiveRows: counts[0].archive_count.toString(),
    missingRows: counts[0].missing.toString(),
    conflictRows: counts[0].conflicts.toString(),
    orphanArchiveRows: counts[0].orphan_archives.toString(),
  };
}

async function main() {
  const connectionValue = process.env.DATABASE_URL;
  if (!connectionValue) throw new Error("DATABASE_URL is not configured.");
  const endpoint = new URL(connectionValue);
  const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);
  if (!localHosts.has(endpoint.hostname) && process.env.CAREERFORGE_ALLOW_REMOTE_READONLY_PREFLIGHT !== "1") {
    throw new Error("Refusing non-local database inspection. Verify the target separately, then set CAREERFORGE_ALLOW_REMOTE_READONLY_PREFLIGHT=1 for an explicitly approved read-only preflight.");
  }
  const identityRows = await prisma.$queryRaw`SELECT current_database() AS database_name, current_schema() AS schema_name, inet_server_addr()::text AS server_address, inet_server_port() AS server_port`;
  const identity = identityRows[0];
  const migrations = readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const hasLedger = await tableExists("_prisma_migrations");
  const ledger = hasLedger
    ? await prisma.$queryRaw`SELECT migration_name, checksum, finished_at, rolled_back_at, logs FROM "_prisma_migrations" ORDER BY started_at, migration_name`
    : [];
  const completed = new Map(ledger.filter((row) => row.finished_at && !row.rolled_back_at).map((row) => [row.migration_name, row]));
  const localNames = new Set(migrations);
  const blockers = [];
  const warnings = [];

  const unknownApplied = [...completed.keys()].filter((name) => !localNames.has(name));
  if (unknownApplied.length) blockers.push({ code: "UNKNOWN_APPLIED_MIGRATIONS", names: unknownApplied });
  const failed = ledger.filter((row) => !row.finished_at && !row.rolled_back_at).map((row) => row.migration_name);
  if (failed.length) blockers.push({ code: "FAILED_MIGRATION_LEDGER_ROWS", names: failed });

  const ownerAcceptances = process.env.CAREERFORGE_OWNER_ACCEPTED_CHECKSUMS
    ? JSON.parse(process.env.CAREERFORGE_OWNER_ACCEPTED_CHECKSUMS)
    : {};

  const targetIdentity = {
    database: identity.database_name,
    branch: process.env.NEON_BRANCH_ID || process.env.CAREERFORGE_TARGET_BRANCH || null,
  };

  const { checksumMismatches, allowlistedMatches, ownerAcceptanceRequired, ownerAcceptanceInvalid } = evaluateAppliedChecksums(
    completed.entries(),
    (name) => (localNames.has(name) ? digestMigration(name) : null),
    ownerAcceptances,
    targetIdentity,
  );
  if (allowlistedMatches.length) {
    for (const entry of allowlistedMatches) {
      warnings.push(
        `Owner-accepted historical checksum pair for ${entry.migration} (ledger ${entry.ledgerChecksum}, repo ${entry.repoChecksum}).`,
      );
    }
  }
  if (ownerAcceptanceRequired.length) {
    for (const entry of ownerAcceptanceRequired) {
      blockers.push({
        code: "OWNER_ACCEPTANCE_REQUIRED",
        migration: entry.migration,
        ledgerChecksum: entry.ledgerChecksum,
        repoChecksum: entry.repoChecksum,
        requiredDoc: entry.requiredDoc,
        message: `Historical checksum mismatch for ${entry.migration} requires owner acceptance. See ${entry.requiredDoc} for the decision document.`,
      });
    }
  }
  if (ownerAcceptanceInvalid.length) {
    for (const entry of ownerAcceptanceInvalid) {
      blockers.push({
        code: "OWNER_ACCEPTANCE_INVALID",
        migration: entry.migration,
        ledgerChecksum: entry.ledgerChecksum,
        repoChecksum: entry.repoChecksum,
        requiredDoc: entry.requiredDoc,
        reason: entry.reason,
        message: `Owner acceptance for ${entry.migration} is invalid: ${entry.reason}. See ${entry.requiredDoc} for required format.`,
      });
    }
  }
  if (checksumMismatches.length) blockers.push({ code: "APPLIED_MIGRATION_CHECKSUM_MISMATCH", names: checksumMismatches });

  const pending = migrations.filter((name) => !completed.has(name));
  if (pending.includes(phaseFourMigration) && await tableExists("ResumeAnalysis")) {
    const rows = await prisma.$queryRaw`SELECT count(*)::bigint AS count FROM "ResumeAnalysis"`;
    const count = rows[0].count.toString();
    if (count !== "0") blockers.push({ code: "POPULATED_RESUME_ANALYSIS_BEFORE_PHASE4", rowCount: count });
  }

  let archiveChecks = [];
  if (pending.includes(cleanupMigration)) {
    const earlierJobMigration = "20260927210000_phase4_11_job_matching";
    const freshEmptyHistory = completed.size === 0 && !await tableExists("JobOpportunity");
    const jobMigrationPending = pending.includes(earlierJobMigration);
    if (freshEmptyHistory) {
      warnings.push("Fresh database has no job tables yet; ordered migrations will create them before the cleanup migration.");
    } else if (jobMigrationPending) {
      blockers.push({ code: "CLEANUP_PREFLIGHT_REQUIRES_STAGED_DEPLOY", reason: "Earlier pending migrations create source tables; deploy/review in stages and rerun preflight before cleanup." });
    } else {
      archiveChecks = await Promise.all(archivePairs.map(([source, archive]) => archiveInventory(source, archive)));
      for (const check of archiveChecks) {
        if (check.blocker) blockers.push({ code: "ARCHIVE_SOURCE_MISSING", source: check.source, archive: check.archive });
        if (check.archiveExists && !check.shapeMatches) blockers.push({ code: "ARCHIVE_SHAPE_MISMATCH", source: check.source, archive: check.archive });
        if (Number(check.conflictRows ?? 0) > 0) blockers.push({ code: "ARCHIVE_PAYLOAD_CONFLICT", source: check.source, archive: check.archive, conflictRows: check.conflictRows });
      }
    }
  }

  let existingIndexes = [];
  if (pending.includes(indexMigration)) {
    const indexNamesSql = resumeIndexSpecs.map(({ name }) => `'${name.replaceAll("'", "''")}'`).join(", ");
    existingIndexes = await prisma.$queryRawUnsafe(`
      SELECT idx.relname AS name, tbl.relname AS table_name,
             i.indisvalid AS valid, i.indisready AS ready, i.indisunique AS unique,
             am.amname AS method, i.indnatts::int AS attribute_count,
             i.indnkeyatts::int AS key_attribute_count,
             i.indoption::smallint[] AS order_options,
             i.indcollation::oid[] AS collations,
             NOT EXISTS (
               SELECT 1
               FROM unnest(i.indclass::oid[]) AS opclass_keys(opclass_oid)
               JOIN pg_opclass opc ON opc.oid = opclass_keys.opclass_oid
               WHERE NOT opc.opcdefault
             ) AS default_opclasses,
             pg_get_expr(i.indpred, i.indrelid) AS predicate,
             pg_get_expr(i.indexprs, i.indrelid) AS expressions,
             ARRAY(
               SELECT att.attname::text
               FROM unnest(i.indkey::smallint[]) WITH ORDINALITY AS key(attnum, ordinality)
               JOIN pg_attribute att ON att.attrelid = i.indrelid AND att.attnum = key.attnum
               WHERE key.ordinality <= i.indnkeyatts
               ORDER BY key.ordinality
             ) AS columns,
             ARRAY(
               SELECT att.attcollation::oid
               FROM unnest(i.indkey::smallint[]) WITH ORDINALITY AS key(attnum, ordinality)
               JOIN pg_attribute att ON att.attrelid = i.indrelid AND att.attnum = key.attnum
               WHERE key.ordinality <= i.indnkeyatts
               ORDER BY key.ordinality
             ) AS column_collations,
             pg_get_indexdef(i.indexrelid) AS definition
      FROM pg_index i
      JOIN pg_class idx ON idx.oid = i.indexrelid
      JOIN pg_class tbl ON tbl.oid = i.indrelid
      JOIN pg_am am ON am.oid = idx.relam
      WHERE idx.relnamespace = 'public'::regnamespace
        AND idx.relname IN (${indexNamesSql})
      ORDER BY idx.relname`);
    const incompatibleIndexes = existingIndexes.filter((index) => {
      const spec = resumeIndexSpecs.find(({ name }) => name === index.name);
      return !spec
        || index.table_name !== spec.table
        || index.valid !== true
        || index.ready !== true
        || index.unique !== false
        || index.method !== "btree"
        || index.attribute_count !== spec.columns.length
        || index.key_attribute_count !== spec.columns.length
        || index.default_opclasses !== true
        || JSON.stringify(index.order_options.map(Number)) !== JSON.stringify(spec.columns.map(() => 0))
        || JSON.stringify(index.collations.map(Number)) !== JSON.stringify(index.column_collations.map(Number))
        || index.predicate !== null
        || index.expressions !== null
        || JSON.stringify(index.columns) !== JSON.stringify(spec.columns);
    });
    if (incompatibleIndexes.length) blockers.push({ code: "INDEX_DEFINITION_MISMATCH_BEFORE_MIGRATION", indexes: incompatibleIndexes });
  }

  const result = {
    target: { host: endpoint.hostname, database: identity.database_name, schema: identity.schema_name, serverAddress: identity.server_address, serverPort: identity.server_port },
    migrationCount: migrations.length,
    appliedCount: completed.size,
    allowlistedChecksumMismatches: allowlistedMatches,
    ownerAcceptanceRequired,
    ownerAcceptanceInvalid,
    pending,
    failed,
    archiveChecks,
    existingIndexes,
    warnings,
    blockers,
    deploymentPerformed: false,
  };
  console.log(JSON.stringify(result, (_, value) => typeof value === "bigint" ? value.toString() : value, 2));
  if (blockers.length) process.exitCode = 2;
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main()
    .catch((error) => {
      console.error(`Migration preflight failed closed: ${error instanceof Error ? error.message : "unknown error"}`);
      process.exitCode = 2;
    })
    .finally(async () => prisma.$disconnect());
}
