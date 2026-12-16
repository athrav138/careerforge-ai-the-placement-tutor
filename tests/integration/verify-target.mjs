import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

const projectRoot = process.cwd();
const migrationsRoot = join(projectRoot, 'prisma', 'migrations');
const expectedBranchId = process.env.PLAYWRIGHT_TEST_BRANCH_ID || 'br-morning-snow-bd5vw0bv';
const expectedEndpointId = process.env.PLAYWRIGHT_TEST_ENDPOINT_ID || 'ep-rough-waterfall-bdlpur2w';
const expectedRegionCluster = process.env.PLAYWRIGHT_TEST_CLUSTER || 'c-8.us-east-2.aws.neon.tech';
const productionEndpointId = 'ep-fancy-bread-axzex13s';
const baselinePath = join(projectRoot, '.integration-state', 'neon-auth-baseline.json');

const ARCHIVE_MIGRATION = '20261205120000_remove_unlisted_job_and_notification_modules';
const ARCHIVE_TABLES = [
  '_RemovedModule_JobOpportunityArchive',
  '_RemovedModule_JobRecommendationArchive',
  '_RemovedModule_JobApplicationArchive',
  '_RemovedModule_NotificationArchive',
];
const LEGACY_SOURCE_TABLES = [
  'JobOpportunity',
  'JobRecommendation',
  'JobApplication',
  'Notification',
];

export function isReconciledArchiveState(tableNames, migrationRecords) {
  const existingTables = new Set(tableNames);
  const appliedMigrations = new Set(
    migrationRecords
      .filter((record) => record.finished_at && !record.rolled_back_at)
      .map((record) => record.migration_name),
  );
  const existingArchiveTables = new Set(
    [...existingTables].filter((name) => name.startsWith('_RemovedModule_') && name.endsWith('Archive')),
  );
  const anyArchiveExists = existingArchiveTables.size > 0;
  const archiveMigrationApplied = appliedMigrations.has(ARCHIVE_MIGRATION);

  if (!anyArchiveExists && !archiveMigrationApplied) return true;

  // 20261205120000_remove_unlisted_job_and_notification_modules archived the four
  // legacy tables and dropped their source tables; later migrations added
  // JobListing/OpportunityApplication without recreating the legacy tables.
  return archiveMigrationApplied
    && existingArchiveTables.size === ARCHIVE_TABLES.length
    && ARCHIVE_TABLES.every((name) => existingTables.has(name))
    && LEGACY_SOURCE_TABLES.every((name) => !existingTables.has(name));
}
const cliStage = process.argv[2] ?? 'before';

export function requireTargetEnvironment() {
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
  if (records.length !== expected.length) {
    const error = new Error('The applied migration count does not match the repository.');
    error.safeDiagnostic = `Applied migration count ${records.length} expected ${expected.length}.`;
    throw error;
  }
  const byName = new Map(records.map((record) => [record.migration_name, record]));
  for (const migration of expected) {
    const record = byName.get(migration.name);
    const allowed = APPLIED_CHECKSUM_ALLOWLIST[migration.name];
    const checksumAccepted = record?.checksum === migration.checksum
      || (allowed && record?.checksum === allowed.ledgerChecksum && migration.checksum === allowed.repoChecksum);
    if (!record) {
      const error = new Error('Prisma migration history is incomplete or differs from the checked-in migration files.');
      error.safeDiagnostic = `Migration ${migration.name} is missing from the applied ledger.`;
      throw error;
    }
    if (!record.finished_at || record.rolled_back_at) {
      const error = new Error('Prisma migration history is incomplete or differs from the checked-in migration files.');
      error.safeDiagnostic = `Migration ${migration.name} is unfinished or rolled back.`;
      throw error;
    }
    if (!checksumAccepted) {
      const error = new Error('Prisma migration history is incomplete or differs from the checked-in migration files.');
      error.safeDiagnostic = `Migration ${migration.name} checksum does not match the reviewed allowlist.`;
      throw error;
    }
  }
}

export function formatVerificationFailure(stage, phase, error) {
  const errorName = typeof error?.name === 'string' && /^[A-Za-z][A-Za-z0-9]{0,48}Error$/.test(error.name)
    ? ` (${error.name})`
    : '';
  const code = typeof error?.code === 'string'
    && (/^[A-Z][A-Z0-9]{2,7}$/.test(error.code) || /^[0-9A-Z]{5}$/.test(error.code))
    ? ` (code ${error.code})`
    : '';
  const diagnostic = typeof error?.safeDiagnostic === 'string'
    && /^[A-Za-z0-9_.: ,-]{1,180}$/.test(error.safeDiagnostic)
    ? ` ${error.safeDiagnostic}`
    : '';
  return `Isolated Neon target verification failed at stage "${stage}" during ${phase}${errorName}${code}.${diagnostic} Details are suppressed to avoid printing connection data.`;
}

export function compareIntegrationBaseline(baseline, current) {
  return getIntegrationBaselineDifferences(baseline, current).length === 0;
}

export function getIntegrationBaselineDifferences(baseline, current) {
  if (!baseline || !current || typeof baseline !== 'object' || typeof current !== 'object') return ['invalid_snapshot'];
  const fields = ['authUsers', 'authSessions', 'authAccounts', 'applicationUsers', 'studentProfiles', 'mentorConversations', 'portfolioProjects', 'interviewSessions', 'careerActions'];
  return fields.filter((field) => {
    if (field !== 'authSessions') return JSON.stringify(baseline[field]) !== JSON.stringify(current[field]);
    const identity = (sessions) => (sessions ?? []).map(({ id, userId }) => ({ id, userId }));
    return JSON.stringify(identity(baseline[field])) !== JSON.stringify(identity(current[field]));
  });
}

export async function runTargetVerification({
  stage = cliStage,
  prisma = new PrismaClient(),
  onPhaseChange = null,
} = {}) {
  let phase = 'target configuration validation';
  const setPhase = (nextPhase) => {
    phase = nextPhase;
    if (onPhaseChange) onPhaseChange(nextPhase);
  };
  setPhase(phase);

  try {
    requireTargetEnvironment();
    if (stage !== 'migration-before') {
      setPhase('Neon Auth read-only probe');
      const authResponse = await fetch(`${process.env.NEON_AUTH_BASE_URL}/reference`, {
        signal: AbortSignal.timeout(10_000),
      });
      if (!authResponse.ok) throw new Error('The approved Neon Auth endpoint did not pass its read-only probe.');
    }

    try {
      setPhase('database identity query');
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

    setPhase('repository migration inventory validation');
    const expected = expectedMigrations();
    setPhase('repository migration count validation');
    if (expected.length !== 34) {
      const error = new Error('Expected 34 reviewed checked-in Prisma migrations.');
      error.safeDiagnostic = `Repository migration count ${expected.length} expected 34.`;
      throw error;
    }
    let applicationUserCount = 0;
    if (identity.has_user_table) {
      setPhase('isolated application-user count preflight');
      try {
        const [applicationUsers] = await prisma.$queryRaw`SELECT count(*)::int AS count FROM public."User"`;
        applicationUserCount = applicationUsers.count;
      } catch (error) {
        const candidates = [error?.code, error?.meta?.code, error?.cause?.code];
        const databaseCode = candidates.find((value) => typeof value === 'string' && /^[A-Z0-9]{5}$/.test(value));
        const category = typeof error?.constructor?.name === 'string'
          && /^[A-Za-z][A-Za-z0-9]{0,48}$/.test(error.constructor.name)
          ? error.constructor.name
          : 'unknown error';
        const diagnosticError = new Error('The isolated application-user count query failed.');
        diagnosticError.safeDiagnostic = databaseCode
          ? `Application-user count query returned database code ${databaseCode}.`
          : `Application-user count query failed with ${category}.`;
        throw diagnosticError;
      }
    }

    if (stage === 'migration-before') {
      setPhase('pre-migration migration-tail validation');
      const resumeMigration = '20261205151000_resume_analysis_legacy_compatibility';
      const githubMigration = '20261210120000_github_portfolio_intelligence';
      const portfolioMigration = '20261211120000_career_portfolio_core';
      const jobMigration = '20261212120000_job_matching_core';
      const careerSnapshotMigration = '20261212130000_career_analysis_evidence_snapshot';
      const roadmapVerificationMigration = '20261212140000_roadmap_task_verification';
      const roadmapOutboxMigration = '20261212150000_roadmap_sync_outbox';
      const linkedinImportMigration = '20261213120000_linkedin_import_provenance';
      const githubAppMigration = '20261214120000_github_app_public_auth';
      if (
        expected.slice(-9).map(({ name }) => name).join(',') !== [
          resumeMigration,
          githubMigration,
          portfolioMigration,
          jobMigration,
          careerSnapshotMigration,
          roadmapVerificationMigration,
          roadmapOutboxMigration,
          linkedinImportMigration,
          githubAppMigration,
        ].join(',')
        || !identity.has_migration_history
      ) {
        throw new Error('The reviewed compatibility, GitHub, portfolio, job-matching, career-snapshot, roadmap-verification, roadmap-outbox, LinkedIn import, and GitHub App migrations are not the final migrations or the target has no migration history.');
      }
      setPhase('pre-migration applied-ledger read');
      const records = await prisma.$queryRaw`
        SELECT migration_name, checksum, finished_at, rolled_back_at
        FROM public."_prisma_migrations"
      `;
      setPhase('pre-migration ledger checksum comparison');
      assertMigrationHistory(records, expected.slice(0, -1));

      setPhase('GitHub repository duplicate preflight');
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

      setPhase('archive-table safety check');
      const tables = await prisma.$queryRaw`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND (
            table_name ~ '^_RemovedModule_.*Archive$'
            OR table_name IN (
            'JobOpportunity',
            'JobRecommendation',
            'JobApplication',
            'Notification'
            )
          )
      `;
      if (!isReconciledArchiveState(tables.map(({ table_name }) => table_name), records)) {
        throw new Error('Archive tables and legacy source tables do not match the verified migration history; manual review is required.');
      }

      if (tables.length > 0) {
        const archiveStructures = await prisma.$queryRaw`
          SELECT c.conrelid::regclass::text AS table_name
          FROM pg_constraint c
          WHERE c.contype = 'p'
            AND c.conrelid IN (
              to_regclass('public."_RemovedModule_JobOpportunityArchive"'),
              to_regclass('public."_RemovedModule_JobRecommendationArchive"'),
              to_regclass('public."_RemovedModule_JobApplicationArchive"'),
              to_regclass('public."_RemovedModule_NotificationArchive"')
            )
        `;
        if (archiveStructures.length !== ARCHIVE_TABLES.length) {
          throw new Error('Archive tables are missing expected primary key constraints; manual review is required.');
        }
      }

      setPhase('baseline student-linked row counts');
      const [dataCounts] = tables.length > 0
        ? await prisma.$queryRaw`
          SELECT (SELECT count(*)::int FROM public."_RemovedModule_JobOpportunityArchive") AS job_opportunity_count,
                 (SELECT count(*)::int FROM public."_RemovedModule_JobRecommendationArchive") AS job_recommendation_count,
                 (SELECT count(*)::int FROM public."_RemovedModule_JobApplicationArchive") AS job_application_count,
                 (SELECT count(*)::int FROM public."_RemovedModule_NotificationArchive") AS notification_count,
                 (SELECT count(*)::int FROM public."CareerAction" WHERE "category" IN ('JOB', 'APPLICATION')) AS legacy_action_count
        `
        : await prisma.$queryRaw`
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
      setPhase('pre-migration clean-schema validation');
      if (!identity.has_migration_history && identity.public_table_count !== 0) {
        throw new Error('Refusing to migrate: public application tables exist without Prisma migration history.');
      }
      if (identity.has_migration_history) {
        setPhase('full applied-ledger read');
        const records = await prisma.$queryRaw`
          SELECT migration_name, checksum, finished_at, rolled_back_at
          FROM public."_prisma_migrations"
        `;
        setPhase('full migration-history comparison');
        assertMigrationHistory(records, expected);
      }
      setPhase('baseline artifact safety check');
      if (existsSync(baselinePath)) {
        throw new Error('A previous integration baseline is still present; reconcile that run before starting another.');
      }
      setPhase('read-only integration baseline capture');
      const [baselineRows] = await prisma.$queryRaw`
        SELECT
          (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'email', email) ORDER BY id), '[]'::jsonb) FROM neon_auth."user") AS auth_users,
          (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'userId', "userId") ORDER BY id), '[]'::jsonb) FROM neon_auth.session) AS auth_sessions,
          (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'userId', "userId", 'providerId', "providerId") ORDER BY id), '[]'::jsonb) FROM neon_auth.account) AS auth_accounts,
          (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'email', email) ORDER BY id), '[]'::jsonb) FROM public."User") AS application_users,
          (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'userId', "userId") ORDER BY id), '[]'::jsonb) FROM public."StudentProfile") AS student_profiles,
          (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'owner', "studentProfileId") ORDER BY id), '[]'::jsonb) FROM public."MentorConversation") AS mentor_conversations,
          (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'owner', "studentProfileId") ORDER BY id), '[]'::jsonb) FROM public."PortfolioProject") AS portfolio_projects,
          (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'owner', "studentProfileId") ORDER BY id), '[]'::jsonb) FROM public."InterviewSession") AS interview_sessions,
          (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'owner', "studentProfileId") ORDER BY id), '[]'::jsonb) FROM public."CareerAction") AS career_actions
      `;
      const baseline = {
        branchId: expectedBranchId,
        endpointId: expectedEndpointId,
        database: identity.database_name,
        capturedAt: new Date().toISOString(),
        authUsers: baselineRows.auth_users,
        authSessions: baselineRows.auth_sessions,
        authAccounts: baselineRows.auth_accounts,
        applicationUsers: baselineRows.application_users,
        studentProfiles: baselineRows.student_profiles,
        mentorConversations: baselineRows.mentor_conversations,
        portfolioProjects: baselineRows.portfolio_projects,
        interviewSessions: baselineRows.interview_sessions,
        careerActions: baselineRows.career_actions,
      };
      mkdirSync(join(projectRoot, '.integration-state'), { recursive: true });
      writeFileSync(baselinePath, JSON.stringify(baseline), { encoding: 'utf8', mode: 0o600, flag: 'wx' });
      console.log(`Preflight passed: ${identity.database_name}, PostgreSQL ${identity.postgres_version}, ${expected.length} repository migrations; baseline captured with ${baseline.authUsers.length} Auth users, ${baseline.authSessions.length} sessions, and ${baseline.applicationUsers.length} application users.`);
      return;
    }

    const records = await prisma.$queryRaw`
      SELECT migration_name, checksum, finished_at, rolled_back_at
      FROM public."_prisma_migrations"
    `;
    assertMigrationHistory(records, expected);

    if (stage === 'after-test') {
      setPhase('integration baseline presence check');
      if (!existsSync(baselinePath)) throw new Error('Integration baseline is missing; cannot prove preservation of pre-existing records.');
      const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'));
      if (baseline.branchId !== expectedBranchId || baseline.endpointId !== expectedEndpointId || baseline.database !== identity.database_name) {
        throw new Error('Integration baseline target identity does not match the verified C-8 target.');
      }
      setPhase('post-test identity and resource snapshot');
      const [currentRows] = await prisma.$queryRaw`
        SELECT
          (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'email', email) ORDER BY id), '[]'::jsonb) FROM neon_auth."user") AS auth_users,
          (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'userId', "userId") ORDER BY id), '[]'::jsonb) FROM neon_auth.session) AS auth_sessions,
          (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'userId', "userId", 'providerId', "providerId") ORDER BY id), '[]'::jsonb) FROM neon_auth.account) AS auth_accounts,
          (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'email', email) ORDER BY id), '[]'::jsonb) FROM public."User") AS application_users,
          (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'userId', "userId") ORDER BY id), '[]'::jsonb) FROM public."StudentProfile") AS student_profiles,
          (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'owner', "studentProfileId") ORDER BY id), '[]'::jsonb) FROM public."MentorConversation") AS mentor_conversations,
          (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'owner', "studentProfileId") ORDER BY id), '[]'::jsonb) FROM public."PortfolioProject") AS portfolio_projects,
          (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'owner', "studentProfileId") ORDER BY id), '[]'::jsonb) FROM public."InterviewSession") AS interview_sessions,
          (SELECT coalesce(jsonb_agg(jsonb_build_object('id', id, 'owner', "studentProfileId") ORDER BY id), '[]'::jsonb) FROM public."CareerAction") AS career_actions
      `;
      const current = {
        authUsers: currentRows.auth_users,
        authSessions: currentRows.auth_sessions,
        authAccounts: currentRows.auth_accounts,
        applicationUsers: currentRows.application_users,
        studentProfiles: currentRows.student_profiles,
        mentorConversations: currentRows.mentor_conversations,
        portfolioProjects: currentRows.portfolio_projects,
        interviewSessions: currentRows.interview_sessions,
        careerActions: currentRows.career_actions,
      };
      const differences = getIntegrationBaselineDifferences(baseline, current);
      if (differences.length > 0) {
        const error = new Error('Post-test identity or resource snapshot differs from the captured baseline; baseline retained for investigation.');
        error.safeDiagnostic = `Changed baseline fields: ${differences.join(', ')}.`;
        throw error;
      }
      unlinkSync(baselinePath);
      console.log(`Post-test cleanup verified: ${records.length} migrations remain; preserved ${baseline.authUsers.length} Auth users, ${baseline.authSessions.length} sessions, ${baseline.authAccounts.length} accounts, ${baseline.applicationUsers.length} app users, and all baseline profiles and protected-resource IDs.`);
      return;
    }

    console.log(`Migration history verified: ${records.length} successful migrations match checked-in checksums.`);
    } finally {
      await prisma.$disconnect();
    }
  } catch (error) {
    error.verificationStage = stage;
    error.verificationPhase = phase;
    error.formattedMessage = formatVerificationFailure(stage, phase, error);
    throw error;
  }
}

const isEntrypoint = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  runTargetVerification().catch((error) => {
    console.error(error?.formattedMessage ?? formatVerificationFailure(cliStage, 'target verification', error));
    process.exitCode = 1;
  });
}
