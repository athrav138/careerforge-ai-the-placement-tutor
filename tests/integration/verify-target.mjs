import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';

const projectRoot = process.cwd();
const migrationsRoot = join(projectRoot, 'prisma', 'migrations');
const expectedBranchId = process.env.PLAYWRIGHT_TEST_BRANCH_ID || 'br-sparkling-lake-axf1jtg1';
const expectedEndpointId = process.env.PLAYWRIGHT_TEST_ENDPOINT_ID || 'ep-falling-violet-axe7q5qh';
const expectedRegionCluster = process.env.PLAYWRIGHT_TEST_CLUSTER || 'c-4.us-east-2.aws.neon.tech';
const productionEndpointId = 'ep-fancy-bread-axzex13s';
const stage = process.argv[2] ?? 'before';
let phase = 'target configuration validation';

function requireTargetEnvironment() {
  if (!expectedBranchId || !expectedEndpointId) {
    throw new Error('Explicit integration branch and endpoint identifiers are required.');
  }
  if (process.env.PLAYWRIGHT_TEST_BRANCH_ID && process.env.PLAYWRIGHT_TEST_BRANCH_ID !== expectedBranchId) {
    throw new Error('The configured branch is not the approved integration-test branch.');
  }

  const direct = new URL(process.env.DIRECT_URL ?? '');
  const pooled = new URL(process.env.DATABASE_URL ?? '');
  const auth = new URL(process.env.NEON_AUTH_BASE_URL ?? '');
  if (
    direct.hostname !== `${expectedEndpointId}.${expectedRegionCluster}`
    || pooled.hostname !== `${expectedEndpointId}-pooler.${expectedRegionCluster}`
    || auth.hostname !== `${expectedEndpointId}.neonauth.${expectedRegionCluster}`
    || direct.pathname !== '/neondb'
    || pooled.pathname !== '/neondb'
    || auth.pathname.replace(/\/$/, '') !== '/neondb/auth'
    || direct.protocol !== 'postgresql:'
    || pooled.protocol !== 'postgresql:'
    || auth.protocol !== 'https:'
  ) {
    throw new Error('The database or Auth endpoint does not match the approved integration project.');
  }

  if ([direct.href, pooled.href, auth.href].some((value) => value.includes(productionEndpointId))) {
    throw new Error('Production endpoints are forbidden for integration operations.');
  }
  if (process.env.NEON_AUTH_COOKIE_SECRET?.length < 32) {
    throw new Error('A private test-only Auth cookie secret of at least 32 characters is required.');
  }
  if ((process.env.PLAYWRIGHT_TEST_PASSWORD?.length ?? 0) < 8) {
    throw new Error('A private test-only password of at least 8 characters is required.');
  }
}

function expectedMigrations() {
  return readdirSync(migrationsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const name = entry.name;
      const sqlPath = join(migrationsRoot, name, 'migration.sql');
      return { name, checksum: createHash('sha256').update(readFileSync(sqlPath)).digest('hex') };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

// Mirrors APPLIED_CHECKSUM_ALLOWLIST in scripts/migration-preflight.mjs: the
// Phase 4 assessment migration was applied with a different file checksum and
// that divergence is documented and accepted for applied history.
const APPLIED_CHECKSUM_ALLOWLIST = {
  '20260926150140_phase4_assessment_engine': {
    ledgerChecksum: 'ba38ef984ee46bb5c86279fbdd8f61439b5d73a48e6aaad35015e52f9a35845c',
    repoChecksum: 'f53295f2dabe9658477dbdeefe341ff9dd395dd5345abb157dbdedcea1c9285f',
  },
};

function assertMigrationHistory(records, expected) {
  if (records.length !== expected.length) throw new Error('The applied migration count does not match the repository.');
  const byName = new Map(records.map((record) => [record.migration_name, record]));
  for (const migration of expected) {
    const record = byName.get(migration.name);
    const allowed = APPLIED_CHECKSUM_ALLOWLIST[migration.name];
    const checksumAccepted = record?.checksum === migration.checksum
      || (allowed && record?.checksum === allowed.ledgerChecksum && migration.checksum === allowed.repoChecksum);
    if (!record || !record.finished_at || record.rolled_back_at || !checksumAccepted) {
      throw new Error('Prisma migration history is incomplete or differs from the checked-in migration files.');
    }
  }
}

async function main() {
  requireTargetEnvironment();
  if (stage !== 'migration-before') {
    phase = 'Neon Auth read-only probe';
    const authResponse = await fetch(`${process.env.NEON_AUTH_BASE_URL}/reference`, {
      signal: AbortSignal.timeout(10_000),
    });
    if (!authResponse.ok) throw new Error('The approved Neon Auth endpoint did not pass its read-only probe.');
  }

  const prisma = new PrismaClient();
  try {
    phase = 'database identity query';
    const [identity] = await prisma.$queryRaw`
      SELECT current_database() AS database_name,
             current_setting('server_version') AS postgres_version,
             to_regclass('public."_prisma_migrations"') IS NOT NULL AS has_migration_history,
             to_regclass('public."User"') IS NOT NULL AS has_user_table,
             (SELECT count(*)::int FROM information_schema.tables
              WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
                AND table_name <> '_prisma_migrations') AS public_table_count,
             (SELECT count(*)::int FROM neon_auth."user") AS auth_user_count,
             (SELECT count(*)::int FROM neon_auth.session) AS auth_session_count,
             (SELECT count(*)::int FROM neon_auth.account) AS auth_account_count
    `;
    if (identity.database_name !== 'neondb' || !identity.postgres_version.startsWith('18.')) {
      throw new Error('The target database identity or PostgreSQL version does not match the approved test environment.');
    }

    const expected = expectedMigrations();
    if (expected.length !== 33) throw new Error('Expected 33 reviewed checked-in Prisma migrations.');
    let applicationUserCount = 0;
    if (identity.has_user_table) {
      const [applicationUsers] = await prisma.$queryRaw`SELECT count(*)::int AS count FROM public."User"`;
      applicationUserCount = applicationUsers.count;
    }

    if (stage === 'migration-before') {
      phase = 'pre-migration schema and history verification';
      const relationMigration = '20261205150000_reconcile_learning_resource_skill_relation';
      const resumeMigration = '20261205151000_resume_analysis_legacy_compatibility';
      const githubMigration = '20261210120000_github_portfolio_intelligence';
      const portfolioMigration = '20261211120000_career_portfolio_core';
      const jobMigration = '20261212120000_job_matching_core';
      const careerSnapshotMigration = '20261212130000_career_analysis_evidence_snapshot';
      const roadmapVerificationMigration = '20261212140000_roadmap_task_verification';
      const roadmapOutboxMigration = '20261212150000_roadmap_sync_outbox';
      const linkedinImportMigration = '20261213120000_linkedin_import_provenance';
      if (
        expected.slice(-9).map(({ name }) => name).join(',') !== [
          relationMigration,
          resumeMigration,
          githubMigration,
          portfolioMigration,
          jobMigration,
          careerSnapshotMigration,
          roadmapVerificationMigration,
          roadmapOutboxMigration,
          linkedinImportMigration,
        ].join(',')
        || !identity.has_migration_history
      ) {
        throw new Error('The reviewed compatibility, GitHub, portfolio, job-matching, career-snapshot, roadmap-verification, and roadmap-outbox migrations are not the final migrations or the target has no migration history.');
      }
      const records = await prisma.$queryRaw`
        SELECT migration_name, checksum, finished_at, rolled_back_at
        FROM public."_prisma_migrations"
      `;
      assertMigrationHistory(records, expected.slice(0, -1));

      phase = 'GitHub repository duplicate preflight';
      const [githubTables] = await prisma.$queryRaw`
        SELECT to_regclass('public."GitHubRepository"') IS NOT NULL AS has_repository,
               to_regclass('public."GitHubConnection"') IS NOT NULL AS has_connection
      `;
      if (githubTables.has_repository !== githubTables.has_connection) {
        throw new Error('GitHub connection and repository tables are in an unexpected partial state.');
      }
      if (githubTables.has_repository) {
        const duplicates = await prisma.$queryRaw`
          SELECT 1
          FROM public."GitHubRepository"
          GROUP BY "connectionId", "repositoryId"
          HAVING count(*) > 1
          LIMIT 1
        `;
        if (duplicates.length !== 0) {
          throw new Error('Duplicate GitHub repository keys exist; the unique-index migration requires manual review.');
        }
      }

      const tables = await prisma.$queryRaw`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name IN (
            '_RemovedModule_JobOpportunityArchive',
            '_RemovedModule_JobRecommendationArchive',
            '_RemovedModule_JobApplicationArchive',
            '_RemovedModule_NotificationArchive'
          )
      `;
      if (tables.length !== 0) throw new Error('Archive tables already exist; manual migration-state review is required.');

      phase = 'baseline student-linked row counts';
      const [dataCounts] = await prisma.$queryRaw`
        SELECT (SELECT count(*)::int FROM public."JobOpportunity") AS job_opportunity_count,
               (SELECT count(*)::int FROM public."JobRecommendation") AS job_recommendation_count,
               (SELECT count(*)::int FROM public."JobApplication") AS job_application_count,
               (SELECT count(*)::int FROM public."Notification") AS notification_count,
               (SELECT count(*)::int FROM public."CareerAction" WHERE "category" IN ('JOB', 'APPLICATION')) AS legacy_action_count
      `;
      console.log(JSON.stringify({
        database: identity.database_name,
        postgres: identity.postgres_version,
        appliedMigrations: records.length,
        applicationUsers: applicationUserCount,
        authUsers: identity.auth_user_count,
        authSessions: identity.auth_session_count,
        authAccounts: identity.auth_account_count,
        expectedArchivedRows: dataCounts,
      }));
      return;
    }

    if (stage === 'before') {
      if (!identity.has_migration_history && identity.public_table_count !== 0) {
        throw new Error('Refusing to migrate: public application tables exist without Prisma migration history.');
      }
      if (identity.has_migration_history) {
        const records = await prisma.$queryRaw`
          SELECT migration_name, checksum, finished_at, rolled_back_at
          FROM public."_prisma_migrations"
        `;
        assertMigrationHistory(records, expected);
      }
      if (identity.auth_user_count !== 0 || identity.auth_session_count !== 0 || identity.auth_account_count !== 0) {
        throw new Error('Refusing to start: the isolated Auth test target contains prior identities or sessions.');
      }
      if (applicationUserCount !== 0) {
        throw new Error('Refusing to start: the isolated application schema contains prior users.');
      }
      console.log(`Preflight passed: ${identity.database_name}, PostgreSQL ${identity.postgres_version}, ${expected.length} repository migrations.`);
      return;
    }

    const records = await prisma.$queryRaw`
      SELECT migration_name, checksum, finished_at, rolled_back_at
      FROM public."_prisma_migrations"
    `;
    assertMigrationHistory(records, expected);

    if (stage === 'after-test') {
      const [counts] = await prisma.$queryRaw`
        SELECT (SELECT count(*)::int FROM public."User") AS application_user_count,
               (SELECT count(*)::int FROM neon_auth."user") AS auth_user_count,
               (SELECT count(*)::int FROM neon_auth.session) AS auth_session_count,
               (SELECT count(*)::int FROM neon_auth.account) AS auth_account_count
      `;
      if (Object.values(counts).some((count) => Number(count) !== 0)) {
        throw new Error('Synthetic account cleanup did not leave the disposable test target empty.');
      }
      console.log(`Post-test cleanup verified: ${records.length} migrations remain; synthetic account and profile tables are empty.`);
      return;
    }

    console.log(`Migration history verified: ${records.length} successful migrations match checked-in checksums.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  const errorName = typeof error?.name === 'string' && /^[A-Za-z][A-Za-z0-9]{0,48}Error$/.test(error.name)
    ? ` (${error.name})`
    : '';
  const code = typeof error?.code === 'string' && /^[A-Z][A-Z0-9]{2,7}$/.test(error.code)
    ? ` (code ${error.code})`
    : '';
  console.error(`Isolated Neon target verification failed at stage "${stage}" during ${phase}${errorName}${code}. Details are suppressed to avoid printing connection data.`);
  process.exitCode = 1;
});
