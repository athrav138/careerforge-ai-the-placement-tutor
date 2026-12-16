import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';

const root = process.cwd();
const cleanupPath = join(root, 'test-results', 'neon-auth-cleanup.json');
const baselinePath = join(root, '.integration-state', 'neon-auth-baseline.json');
const branchId = 'br-morning-snow-bd5vw0bv';
const endpointId = 'ep-rough-waterfall-bdlpur2w';
const endpointHost = `${endpointId}.c-8.us-east-2.aws.neon.tech`;
const productionId = 'ep-fancy-bread-axzex13s';

async function main() {
  let phase = 'target and cleanup-list validation';
  if (existsSync(baselinePath)) throw new Error('A baseline already exists; recovery is unnecessary and will not replace it.');
  if (!existsSync(cleanupPath)) throw new Error('No exact per-run synthetic identity list exists.');
  if (process.env.PLAYWRIGHT_TEST_BRANCH_ID !== branchId) throw new Error('Recovery branch is not the approved C-8 integration branch.');
  const direct = new URL(process.env.DIRECT_URL ?? '');
  if (direct.protocol !== 'postgresql:' || direct.hostname !== endpointHost || direct.pathname !== '/neondb' || direct.hostname.includes(productionId)) {
    throw new Error('Recovery database does not match the approved C-8 endpoint.');
  }

  const emails = JSON.parse(readFileSync(cleanupPath, 'utf8'));
  if (!Array.isArray(emails) || emails.length !== 2 || emails.some((email) => typeof email !== 'string' || !/^careerforge-integration-[0-9a-f-]+@example\.invalid$/.test(email))) {
    throw new Error('Recovery requires the two uniquely generated emails reserved by the interrupted isolation test.');
  }

  const prisma = new PrismaClient({ datasources: { db: { url: direct.toString() } } });
  try {
    phase = 'synthetic identity resolution';
    const authUsers = await prisma.$queryRaw`SELECT id, email FROM neon_auth."user" ORDER BY id`;
    const appUsers = await prisma.user.findMany({ select: { id: true, email: true }, orderBy: { id: 'asc' } });
    const candidateAuth = authUsers.filter((row) => emails.includes(row.email));
    const candidateApp = appUsers.filter((row) => emails.includes(row.email));
    if (candidateAuth.length !== 2 || candidateApp.length !== 2) throw new Error('The interrupted run does not resolve to exactly two Auth and two application accounts.');

    const syntheticAuthIds = candidateAuth.map((row) => row.id);
    const syntheticAppIds = candidateApp.map((row) => row.id);
    phase = 'identity and session snapshot query';
    const allSessions = await prisma.$queryRaw`SELECT id, "userId" FROM neon_auth.session ORDER BY id`;
    const allAccounts = await prisma.$queryRaw`SELECT id, "userId", "providerId" FROM neon_auth.account ORDER BY id`;
    phase = 'profile and protected resource snapshot';
    const profiles = await prisma.studentProfile.findMany({ select: { id: true, userId: true }, orderBy: { id: 'asc' } });
    const syntheticProfileIds = profiles.filter((row) => syntheticAppIds.includes(row.userId)).map((row) => row.id);
    const mentorConversations = await prisma.$queryRaw`SELECT id, "studentProfileId" AS owner FROM public."MentorConversation" ORDER BY id`;
    const portfolioProjects = await prisma.$queryRaw`SELECT id, "studentProfileId" AS owner FROM public."PortfolioProject" ORDER BY id`;
    const interviewSessions = await prisma.$queryRaw`SELECT id, "studentProfileId" AS owner FROM public."InterviewSession" ORDER BY id`;
    const careerActions = await prisma.$queryRaw`SELECT id, "studentProfileId" AS owner FROM public."CareerAction" ORDER BY id`;

    const baseline = {
      branchId,
      endpointId,
      database: 'neondb',
      capturedAt: new Date().toISOString(),
      authUsers: authUsers.filter((row) => !syntheticAuthIds.includes(row.id)).map(({ id, email }) => ({ id, email })),
      authSessions: allSessions.filter((row) => !syntheticAuthIds.includes(row.userId)).map(({ id, userId }) => ({ id, userId })),
      authAccounts: allAccounts.filter((row) => !syntheticAuthIds.includes(row.userId)).map(({ id, userId, providerId }) => ({ id, userId, providerId })),
      applicationUsers: appUsers.filter((row) => !syntheticAppIds.includes(row.id)).map(({ id, email }) => ({ id, email })),
      studentProfiles: profiles.filter((row) => !syntheticAppIds.includes(row.userId)),
      mentorConversations: mentorConversations.filter((row) => !syntheticProfileIds.includes(row.owner)),
      portfolioProjects: portfolioProjects.filter((row) => !syntheticProfileIds.includes(row.owner)),
      interviewSessions: interviewSessions.filter((row) => !syntheticProfileIds.includes(row.owner)),
      careerActions: careerActions.filter((row) => !syntheticProfileIds.includes(row.owner)),
    };

    // The interrupted preflight reported these exact counts before test data was created.
    phase = 'recorded pre-run count comparison';
    if (baseline.authUsers.length !== 1 || baseline.authSessions.length !== 4 || baseline.authAccounts.length !== 1 || baseline.applicationUsers.length !== 1) {
      throw new Error('Reconstructed baseline does not match the recorded pre-run Auth and application-user counts.');
    }

    mkdirSync(join(root, '.integration-state'), { recursive: true });
    writeFileSync(baselinePath, JSON.stringify(baseline), { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    console.log(`Read-only baseline recovery verified: ${baseline.authUsers.length} Auth users, ${baseline.authSessions.length} sessions, ${baseline.authAccounts.length} accounts, ${baseline.applicationUsers.length} application users. No database rows were changed.`);
  } catch (error) {
    if (error && typeof error === 'object') error.phase = phase;
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  const code = typeof error?.code === 'string' && /^[A-Z0-9]{5}$/.test(error.code) ? ` code ${error.code}` : '';
  const name = typeof error?.name === 'string' && /^[A-Za-z][A-Za-z0-9]{0,48}$/.test(error.name) ? error.name : 'Error';
  console.error(`Integration baseline recovery stopped during ${error?.phase ?? 'validation'} (${name}${code}); no database writes were issued.`);
  process.exitCode = 1;
});
