import { readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Prisma, PrismaClient } from '@prisma/client';

const cleanupFile = join(process.cwd(), 'test-results', 'neon-auth-cleanup.json');
const baselineFile = join(process.cwd(), '.integration-state', 'neon-auth-baseline.json');
const resolvedCleanupFile = join(process.cwd(), 'test-results', 'neon-auth-cleanup-resolved.json');
const expectedBranchId = 'br-morning-snow-bd5vw0bv';
const expectedEndpointId = 'ep-rough-waterfall-bdlpur2w';
const expectedCluster = 'c-8.us-east-2.aws.neon.tech';
const expectedHost = `${expectedEndpointId}.${expectedCluster}`;
const productionEndpointId = 'ep-fancy-bread-axzex13s';
const emails = JSON.parse(readFileSync(cleanupFile, 'utf8'));
let cleanupPhase = 'target validation';

async function main() {
  if (!Array.isArray(emails) || emails.some((email) => (
    typeof email !== 'string'
    || !/^careerforge-(?:(?:integration|session)-[0-9a-f-]+@example\.invalid|diagnostic-[0-9a-f-]+@example\.com)$/.test(email)
  ))) {
    throw new Error('Cleanup list contains an identity outside the generated synthetic format.');
  }
  if (process.env.PLAYWRIGHT_TEST_BRANCH_ID !== expectedBranchId) {
    throw new Error('Cleanup target branch is not the approved integration-test branch.');
  }
  const directUrl = new URL(process.env.DIRECT_URL ?? '');
  if (
    directUrl.protocol !== 'postgresql:'
    || directUrl.hostname !== expectedHost
    || directUrl.pathname !== '/neondb'
    || directUrl.hostname.includes('c-4.')
    || directUrl.hostname.includes(productionEndpointId)
    || directUrl.href.includes(productionEndpointId)
  ) {
    throw new Error('Cleanup database is not the approved integration-test project.');
  }

  const prisma = new PrismaClient({ datasources: { db: { url: directUrl.toString() } } });
  try {
    if (!Array.isArray(emails) || emails.length === 0 || emails.length !== new Set(emails).size) {
      throw new Error('Cleanup requires a non-empty, unique synthetic identity list.');
    }
    const baseline = JSON.parse(readFileSync(baselineFile, 'utf8'));
    if (baseline.branchId !== expectedBranchId || baseline.endpointId !== expectedEndpointId || baseline.database !== 'neondb') {
      throw new Error('Cleanup baseline does not match the approved integration target.');
    }
    const [identity] = await prisma.$queryRaw`
      SELECT current_database() AS database_name
    `;
    if (identity.database_name !== 'neondb') {
      throw new Error('Cleanup database identity does not match the approved integration database.');
    }

    cleanupPhase = 'resolve synthetic application and Auth user IDs';
    const appUsers = await prisma.user.findMany({ where: { email: { in: emails } }, select: { id: true, email: true } });
    const authUsers = await prisma.$queryRaw`SELECT id, email FROM neon_auth."user" WHERE email IN (${Prisma.join(emails)})`;
    const baselineAuthIds = new Set((baseline.authUsers ?? []).map((row) => row.id));
    const baselineAppIds = new Set((baseline.applicationUsers ?? []).map((row) => row.id));
    if (appUsers.some((row) => baselineAppIds.has(row.id)) || authUsers.some((row) => baselineAuthIds.has(row.id))) {
      throw new Error('Cleanup candidate overlaps a pre-existing baseline identity; no deletion was attempted.');
    }
    const appUserIds = appUsers.map((row) => row.id);
    const authUserIds = authUsers.map((row) => row.id);
    cleanupPhase = 'resolve synthetic session and account IDs';
    const sessions = authUserIds.length
      ? await prisma.$queryRaw`SELECT id, "userId" FROM neon_auth.session WHERE "userId"::text IN (${Prisma.join(authUserIds)})`
      : [];
    const accounts = authUserIds.length
      ? await prisma.$queryRaw`SELECT id, "userId" FROM neon_auth.account WHERE "userId"::text IN (${Prisma.join(authUserIds)})`
      : [];
    cleanupPhase = 'resolve synthetic profile and protected resource IDs';
    const profiles = appUserIds.length
      ? await prisma.studentProfile.findMany({ where: { userId: { in: appUserIds } }, select: { id: true, userId: true } })
      : [];
    const profileIds = profiles.map((row) => row.id);
    const scopedProfileIds = profileIds.length ? profileIds : ['__no_synthetic_profile__'];
    const [resources] = await prisma.$queryRaw`
      SELECT
        coalesce((SELECT jsonb_agg(jsonb_build_object('id', id, 'owner', "studentProfileId") ORDER BY id) FROM public."MentorConversation" WHERE "studentProfileId" IN (${Prisma.join(scopedProfileIds)})), '[]'::jsonb) AS mentor_conversations,
        coalesce((SELECT jsonb_agg(jsonb_build_object('id', id, 'owner', "studentProfileId") ORDER BY id) FROM public."PortfolioProject" WHERE "studentProfileId" IN (${Prisma.join(scopedProfileIds)})), '[]'::jsonb) AS portfolio_projects,
        coalesce((SELECT jsonb_agg(jsonb_build_object('id', id, 'owner', "studentProfileId") ORDER BY id) FROM public."InterviewSession" WHERE "studentProfileId" IN (${Prisma.join(scopedProfileIds)})), '[]'::jsonb) AS interview_sessions,
        coalesce((SELECT jsonb_agg(jsonb_build_object('id', id, 'owner', "studentProfileId") ORDER BY id) FROM public."CareerAction" WHERE "studentProfileId" IN (${Prisma.join(scopedProfileIds)})), '[]'::jsonb) AS career_actions
    `;
    const manifest = {
      branchId: expectedBranchId,
      endpointId: expectedEndpointId,
      emails,
      authUserIds,
      appUserIds,
      sessionIds: sessions.map((row) => row.id),
      accountIds: accounts.map((row) => row.id),
      profileIds,
      resources,
    };
    cleanupPhase = 'write exact-ID cleanup manifest';
    writeFileSync(resolvedCleanupFile, JSON.stringify(manifest), { encoding: 'utf8', mode: 0o600, flag: 'wx' });

    cleanupPhase = 'delete exact synthetic IDs';
    await prisma.$transaction(async (transaction) => {
      if (manifest.sessionIds.length) await transaction.$executeRaw`DELETE FROM neon_auth.session WHERE id::text IN (${Prisma.join(manifest.sessionIds)})`;
      if (manifest.accountIds.length) await transaction.$executeRaw`DELETE FROM neon_auth.account WHERE id::text IN (${Prisma.join(manifest.accountIds)})`;
      if (appUserIds.length) await transaction.user.deleteMany({ where: { id: { in: appUserIds } } });
      if (authUserIds.length) await transaction.$executeRaw`DELETE FROM neon_auth."user" WHERE id::text IN (${Prisma.join(authUserIds)})`;
    });

    cleanupPhase = 'verify exact-ID deletion';
    const remainingApp = await prisma.user.findMany({ where: { id: { in: appUserIds } }, select: { id: true } });
    const remainingAuth = authUserIds.length
      ? await prisma.$queryRaw`SELECT id FROM neon_auth."user" WHERE id::text IN (${Prisma.join(authUserIds)})`
      : [];
    const remainingSessions = manifest.sessionIds.length
      ? await prisma.$queryRaw`SELECT id FROM neon_auth.session WHERE id::text IN (${Prisma.join(manifest.sessionIds)})`
      : [];
    const remainingAccounts = manifest.accountIds.length
      ? await prisma.$queryRaw`SELECT id FROM neon_auth.account WHERE id::text IN (${Prisma.join(manifest.accountIds)})`
      : [];
    const remainingProfiles = profileIds.length
      ? await prisma.studentProfile.findMany({ where: { id: { in: profileIds } }, select: { id: true } })
      : [];
    if (remainingApp.length || remainingAuth.length || remainingSessions.length || remainingAccounts.length || remainingProfiles.length) {
      throw new Error('One or more recorded synthetic IDs remain after exact-ID cleanup.');
    }
    unlinkSync(cleanupFile);
    unlinkSync(resolvedCleanupFile);
    console.log(`Removed and verified exact-ID cleanup of ${authUserIds.length} Auth users and ${appUserIds.length} application users created by this run.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  const safeError = error && typeof error === 'object'
    ? {
      name: typeof error.name === 'string' ? error.name : 'Error',
      code: typeof error.code === 'string' ? error.code : undefined,
      databaseCode: typeof error.meta?.code === 'string' && /^[A-Z0-9]{5}$/.test(error.meta.code) ? error.meta.code : undefined,
      prismaCode: typeof error.errorCode === 'string' ? error.errorCode : undefined,
    }
    : { name: 'Error' };
  console.error(`Synthetic identity cleanup stopped during ${cleanupPhase}; safe error details:`, safeError);
  console.error('The exact per-run cleanup list was retained for investigation.');
  process.exitCode = 1;
});
