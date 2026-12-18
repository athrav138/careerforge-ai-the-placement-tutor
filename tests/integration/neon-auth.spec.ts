import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const enabled = process.env.PLAYWRIGHT_AUTH_INTEGRATION === 'true';
const password = process.env.PLAYWRIGHT_TEST_PASSWORD;
const expectedTestBranchId = process.env.PLAYWRIGHT_TEST_BRANCH_ID || 'br-morning-snow-bd5vw0bv';
const createdEmails = new Set<string>();
const cleanupEmailPattern = /^careerforge-(?:integration|session)-[0-9a-f-]+@example\.invalid$/;
const integrationPrisma = new PrismaClient();
let fixtureCareerRoleId: string | undefined;
let fixtureCareerRoleTitle: string | undefined;
let fixtureSkillIds: string[] = [];

function queueCleanupEmails(emails: string[]) {
  if (emails.some((email) => !cleanupEmailPattern.test(email))) {
    throw new Error('Refusing to queue cleanup because a test email is outside the generated synthetic identity pattern.');
  }
  if (process.env.PLAYWRIGHT_TEST_BRANCH_ID !== expectedTestBranchId) {
    throw new Error('Refusing to queue cleanup because the verified test database identity is unavailable.');
  }

  const cleanupFile = join(process.cwd(), 'test-results', 'neon-auth-cleanup.json');
  mkdirSync(dirname(cleanupFile), { recursive: true });
  let pending: string[] = [];
  if (existsSync(cleanupFile)) {
    const existing = JSON.parse(readFileSync(cleanupFile, 'utf8')) as unknown;
    if (!Array.isArray(existing) || existing.some((email) => typeof email !== 'string' || !cleanupEmailPattern.test(email))) {
      throw new Error('Refusing to replace an invalid or unexpected synthetic cleanup list.');
    }
    pending = existing;
  }

  const merged = [...new Set([...pending, ...emails])];
  const temporaryFile = `${cleanupFile}.tmp`;
  writeFileSync(temporaryFile, JSON.stringify(merged), { encoding: 'utf8', mode: 0o600 });
  renameSync(temporaryFile, cleanupFile);
}

async function register(page: Page, email: string, password: string) {
  const [existingApplicationUser, existingAuthUsers] = await Promise.all([
    integrationPrisma.user.findUnique({ where: { email }, select: { id: true } }),
    integrationPrisma.$queryRaw<Array<{ id: string }>>`SELECT id FROM neon_auth."user" WHERE email = ${email}`,
  ]);
  if (existingApplicationUser || existingAuthUsers.length > 0) {
    throw new Error('Refusing to register a synthetic integration email that already exists.');
  }
  createdEmails.add(email);
  queueCleanupEmails([email]);
  await page.goto('/register');
  await page.locator('input[name="name"]').fill('CareerForge Integration User');
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('input[name="confirmPassword"]').fill(password);
  await page.getByRole('button', { name: /^create account$/i }).click();

  const populatedAlert = page.getByRole('alert').filter({ hasText: /\S/ });
  const otpField = page.locator('input[name="otp"]');
  const signupOutcome = await Promise.race([
    page.waitForURL(/\/dashboard(?:\/|$)/, { timeout: 30_000 }).then(() => 'dashboard' as const).catch(() => 'timeout' as const),
    populatedAlert.waitFor({ state: 'visible', timeout: 30_000 }).then(() => 'error' as const).catch(() => 'timeout' as const),
  ]);
  if (signupOutcome === 'error') {
    const visibleError = (await populatedAlert.innerText()).replace(/\s+/g, ' ').trim().slice(0, 240);
    throw new Error(`Registration returned an application error: ${visibleError || 'no safe error text was available'}`);
  }
  if (signupOutcome === 'timeout') {
    throw new Error('Registration neither opened the dashboard nor returned an application error.');
  }

  const cookies = await page.context().cookies();
  for (const cookieName of ['__Secure-neon-auth.session_token', '__Secure-neon-auth.local.session_data']) {
    const cookie = cookies.find(({ name }) => name === cookieName);
    expect(cookie, `${cookieName} should be present after signup`).toBeDefined();
    expect(cookie?.secure).toBe(true);
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.path).toBe('/');
  }

  await expect(otpField).toHaveCount(0);
  await expect(page).toHaveURL(/\/dashboard(?:\/|$)/, { timeout: 20_000 });
  await expect(page.getByRole('button', { name: /log ?out/i })).toBeVisible();
}

async function readAuthIdentity(page: Page) {
  return page.evaluate(async () => {
    const response = await fetch('/api/auth/me', { cache: 'no-store' });
    return { status: response.status, body: await response.json() };
  });
}

async function expectSignedOut(page: Page) {
  const [auth, profile] = await Promise.all([
    readAuthIdentity(page),
    page.evaluate(async () => {
      const response = await fetch('/api/profile', { cache: 'no-store' });
      return { status: response.status, body: await response.json() };
    }),
  ]);
  expect(auth.status).toBe(401);
  expect(auth.body.user).toBeNull();
  expect(profile.status).toBe(401);
}

test.describe('Neon Auth integration', () => {
  test.describe.configure({ timeout: 300_000 });
  test.skip(!enabled, 'Requires an explicitly configured isolated Neon integration project and test password.');

  test.beforeAll(async () => {
    if (!enabled) return;

    const fixtureId = randomUUID();
    const roleTitle = `CareerForge Integration Role ${fixtureId}`;
    fixtureCareerRoleTitle = roleTitle;
    const fixtureSkills = await Promise.all([1, 2, 3].map((index) => integrationPrisma.skill.create({
      data: {
        name: `careerforge integration skill ${fixtureId} ${index}`,
        category: 'INTEGRATION_TEST',
      },
      select: { id: true },
    })));
    fixtureSkillIds = fixtureSkills.map(({ id }) => id);

    const fixtureRole = await integrationPrisma.careerRole.create({
      data: {
        title: roleTitle,
        domain: 'Integration Testing',
        description: 'Temporary role created by the isolated authentication integration suite.',
        requiredSkills: fixtureSkillIds,
        skillRelations: { connect: fixtureSkillIds.map((id) => ({ id })) },
      },
      select: { id: true },
    });
    fixtureCareerRoleId = fixtureRole.id;
  });

  test.afterAll(async () => {
    const emails = [...createdEmails];
    if (enabled && emails.length > 0) queueCleanupEmails(emails);
    try {
      if (fixtureCareerRoleId) {
        await integrationPrisma.careerRole.deleteMany({ where: { id: fixtureCareerRoleId } });
        const remainingRole = await integrationPrisma.careerRole.findUnique({ where: { id: fixtureCareerRoleId }, select: { id: true } });
        expect(remainingRole).toBeNull();
      }
      if (fixtureSkillIds.length > 0) {
        await integrationPrisma.skill.deleteMany({ where: { id: { in: fixtureSkillIds } } });
        const remainingSkills = await integrationPrisma.skill.findMany({ where: { id: { in: fixtureSkillIds } }, select: { id: true } });
        expect(remainingSkills).toHaveLength(0);
      }
    } finally {
      await integrationPrisma.$disconnect();
    }
  });

  test('disposable account can register, persist a profile, use protected APIs, and sign out', async ({ page }) => {
    if (!password) {
      throw new Error('PLAYWRIGHT_TEST_PASSWORD must be configured for auth integration tests.');
    }

    const firstUserEmail = `careerforge-integration-${randomUUID()}@example.invalid`;
    await register(page, firstUserEmail, password);
    if (process.env.PLAYWRIGHT_AUTH_DIAGNOSTIC === 'true') {
      await expect(page).toHaveURL(/\/dashboard(?:\/|$)/);
      return;
    }

    // Stop the dashboard's independent summary requests before exercising the
    // profile and authorization APIs, so the integration assertions run serially.
    await page.goto('/');

    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/dashboard(?:\/|$)/);
    await page.goto('/login');
    await expect(page).toHaveURL(/\/dashboard(?:\/|$)/);
    await page.goto('/register');
    await expect(page).toHaveURL(/\/dashboard(?:\/|$)/);
    await page.goto('/');

    const authenticated = await readAuthIdentity(page);
    expect(authenticated.status).toBe(200);
    expect(authenticated.body.user.email).toBe(firstUserEmail);

    const rolesResponse = await page.evaluate(async () => {
      const response = await fetch('/api/career/roles', { cache: 'no-store' });
      return { status: response.status, body: await response.json() };
    });
    expect(rolesResponse.status).toBe(200);
    const targetRole = rolesResponse.body.roles.find((role: { id: string; title: string; requiredSkills: string[] }) => role.id === fixtureCareerRoleId);
    expect(targetRole).toBeTruthy();
    const declaredSkills = targetRole.requiredSkills.slice(0, 3);
    expect(declaredSkills.length).toBeGreaterThan(0);

    const profilePayload = {
      college: 'CareerForge Integration College',
      degree: 'B.Tech',
      branch: 'Computer Science',
      year: '2028',
      cgpa: '8.5',
      skills: declaredSkills.join(', '),
      targetRole: targetRole.title,
      interests: 'Testing isolated CareerForge flows',
    };
    const savedProfile = await page.evaluate(async (profile) => {
      const response = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
      });
      return { status: response.status, body: await response.json() };
    }, profilePayload);
    expect(savedProfile.status).toBe(200);

    const persistedProfile = await page.evaluate(async () => {
      const response = await fetch('/api/profile', { cache: 'no-store' });
      return { status: response.status, body: await response.json() };
    });
    expect(persistedProfile.status).toBe(200);
    expect(persistedProfile.body.profile.college).toBe(profilePayload.college);
    expect(persistedProfile.body.profile.skills).toBe(declaredSkills.map((skill: string) => skill.toLocaleLowerCase('en-US')).join(', '));
    expect(persistedProfile.body.profile.targetRole).toBe(profilePayload.targetRole);
    expect(persistedProfile.body.profile.targetCareerId).toBe(targetRole.id);

    const runCareerAnalysis = async () => page.evaluate(async (careerRoleId) => {
      const response = await fetch('/api/career/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ careerRoleId }),
      });
      return { status: response.status, body: await response.json() };
    }, targetRole.id);
    const careerAnalysis = await runCareerAnalysis();
    expect(careerAnalysis.status).toBe(200);
    expect(careerAnalysis.body.analysis.career).toBe(targetRole.title);
    expect(careerAnalysis.body.analysis.skillGapPersistenceStatus).toBe('PERSISTED');

    const skillGapResponse = await page.evaluate(async () => {
      const response = await fetch('/api/skills/analysis', { cache: 'no-store' });
      return { status: response.status, body: await response.json() };
    });
    expect(skillGapResponse.status).toBe(200);
    expect(skillGapResponse.body.analysis.careerRoleId).toBe(targetRole.id);
    expect(skillGapResponse.body.analysis.result.requiredSkillCount).toBeGreaterThan(0);

    const savedGaps = await integrationPrisma.$queryRaw<Array<{
      skillId: string;
      currentLevel: string;
      requiredLevel: string;
      gapLevel: string;
      priority: string;
    }>>`
      SELECT gap."skillId", gap."currentLevel", gap."requiredLevel", gap."gapLevel", gap."priority"
      FROM public."SkillGap" gap
      JOIN public."StudentProfile" profile ON profile."id" = gap."studentProfileId"
      JOIN public."User" app_user ON app_user."id" = profile."userId"
      WHERE app_user."email" = ${firstUserEmail}
        AND gap."careerRoleId" = ${targetRole.id}
        AND gap."careerAnalysisId" IS NULL
      ORDER BY gap."skillId"
    `;
    expect(savedGaps).toHaveLength(targetRole.requiredSkills.length);
    expect(savedGaps.every((gap) => gap.currentLevel && gap.requiredLevel && gap.gapLevel && gap.priority)).toBe(true);

    await page.goto('/dashboard/skills');
    await expect(page.getByRole('heading', { name: /skill gap analysis/i })).toBeVisible();
    await page.reload();
    await page.waitForResponse(
      (response) => response.url().includes('/api/skills/analysis') && response.request().method() === 'GET',
      { timeout: 30_000 },
    );
    await expect(page.getByText(targetRole.title, { exact: true })).toBeVisible({ timeout: 30_000 });
    const persistedSkillGapAfterReload = await page.evaluate(async () => {
      const response = await fetch('/api/skills/analysis', { cache: 'no-store' });
      return { status: response.status, body: await response.json() };
    });
    expect(persistedSkillGapAfterReload.status).toBe(200);
    expect(persistedSkillGapAfterReload.body.analysis.careerRoleId).toBe(targetRole.id);

    const overlappingAnalyses = await Promise.all([runCareerAnalysis(), runCareerAnalysis()]);
    expect(overlappingAnalyses.every((result) => result.status === 200)).toBe(true);
    expect(overlappingAnalyses.every((result) => ['PERSISTED', 'STALE_ANALYSIS'].includes(result.body.analysis.skillGapPersistenceStatus))).toBe(true);
    expect(overlappingAnalyses.some((result) => result.body.analysis.skillGapPersistenceStatus === 'PERSISTED')).toBe(true);
    const gapKeysAfterOverlap = await integrationPrisma.$queryRaw<Array<{ skillId: string }>>`
      SELECT gap."skillId"
      FROM public."SkillGap" gap
      JOIN public."StudentProfile" profile ON profile."id" = gap."studentProfileId"
      JOIN public."User" app_user ON app_user."id" = profile."userId"
      WHERE app_user."email" = ${firstUserEmail}
        AND gap."careerRoleId" = ${targetRole.id}
        AND gap."careerAnalysisId" IS NULL
    `;
    expect(gapKeysAfterOverlap).toHaveLength(targetRole.requiredSkills.length);
    expect(new Set(gapKeysAfterOverlap.map((gap) => gap.skillId)).size).toBe(gapKeysAfterOverlap.length);

    const projectList = await page.evaluate(async () => {
      const response = await fetch('/api/projects', { cache: 'no-store' });
      return { status: response.status, body: await response.json() };
    });
    expect(projectList.status).toBe(200);
    expect(Array.isArray(projectList.body.projects)).toBe(true);
    if (projectList.body.projects.length > 0) {
      const projectDetail = await page.evaluate(async (projectId) => {
        const response = await fetch(`/api/projects/${projectId}`, { cache: 'no-store' });
        return { status: response.status, body: await response.json() };
      }, projectList.body.projects[0].id);
      expect(projectDetail.status).toBe(200);
      expect(projectDetail.body.project.id).toBe(projectList.body.projects[0].id);
    }
    const refreshedProjectRecommendations = await page.evaluate(async () => {
      const response = await fetch('/api/projects/recommendations/refresh', { method: 'POST' });
      return { status: response.status, body: await response.json() };
    });
    expect(refreshedProjectRecommendations.status).toBe(200);
    const projectRecommendations = await page.evaluate(async () => {
      const response = await fetch('/api/projects/recommendations', { cache: 'no-store' });
      return { status: response.status, body: await response.json() };
    });
    expect(projectRecommendations.status).toBe(200);
    expect(Array.isArray(projectRecommendations.body.recommendations)).toBe(true);
    if (projectRecommendations.body.recommendations.length > 0) {
      const recommendationId = projectRecommendations.body.recommendations[0].id;
      const recommendationDetail = await page.evaluate(async (id) => {
        const response = await fetch(`/api/projects/recommendations/${id}`, { cache: 'no-store' });
        return { status: response.status, body: await response.json() };
      }, recommendationId);
      expect(recommendationDetail.status).toBe(200);
      expect(recommendationDetail.body.recommendation.id).toBe(recommendationId);
    }

    const duplicateSignup = await page.evaluate(async ({ name, email, password }) => {
      const response = await fetch('/api/auth/sign-up/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      return { status: response.status };
    }, { name: 'CareerForge Integration User', email: firstUserEmail, password });
    // Neon Auth answers a duplicate sign-up with a synthetic 200 payload
    // instead of an error, so account enumeration cannot distinguish existing
    // addresses. The security invariant is that no second identity row is
    // created and the caller's existing session stays intact.
    expect(duplicateSignup.status).toBeLessThan(500);
    const authUserRows = await integrationPrisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT count(*)::bigint AS count FROM neon_auth."user" WHERE email = ${firstUserEmail}
    `;
    expect(Number(authUserRows[0].count)).toBe(1);
    const applicationProfileRows = await integrationPrisma.$queryRaw<Array<{ users: bigint; profiles: bigint }>>`
      SELECT count(DISTINCT app_user."id")::bigint AS users,
        count(DISTINCT profile."id")::bigint AS profiles
      FROM public."User" app_user
      LEFT JOIN public."StudentProfile" profile ON profile."userId" = app_user."id"
      WHERE app_user."email" = ${firstUserEmail}
    `;
    expect(Number(applicationProfileRows[0].users)).toBe(1);
    expect(Number(applicationProfileRows[0].profiles)).toBe(1);
    const afterDuplicate = await readAuthIdentity(page);
    expect(afterDuplicate.status).toBe(200);
    expect(afterDuplicate.body.user.email).toBe(firstUserEmail);
    const profileAfterDuplicate = await page.evaluate(async () => {
      const response = await fetch('/api/profile', { cache: 'no-store' });
      return { status: response.status, body: await response.json() };
    });
    expect(profileAfterDuplicate.status).toBe(200);
    expect(profileAfterDuplicate.body.profile.college).toBe(profilePayload.college);

    const generatedActions = await page.evaluate(async () => {
      const response = await fetch('/api/action-center', { method: 'POST' });
      return { status: response.status, body: await response.json() };
    });
    expect(generatedActions.status).toBe(200);
    expect(generatedActions.body.actions.length).toBeGreaterThan(0);

    await page.getByRole('button', { name: /log ?out/i }).click();
    await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });

    const signedOutProfile = await page.evaluate(async () => {
      const response = await fetch('/api/profile', { cache: 'no-store' });
      return { status: response.status, body: await response.json() };
    });
    expect(signedOutProfile.status).toBe(401);
    expect(signedOutProfile.body.error).toBeTruthy();

    const secondUserEmail = `careerforge-integration-${randomUUID()}@example.invalid`;
    await register(page, secondUserEmail, password);

    // Cross-account mutations are scoped by studentProfileId, so the API
    // answers 404 rather than confirming the resource exists. Verify at the
    // database level that the other user's action was not modified.
    const crossUserAction = await page.evaluate(async (actionId) => {
      const response = await fetch(`/api/action-center/${actionId}/complete`, { method: 'POST' });
      return { status: response.status, body: await response.json() };
    }, generatedActions.body.actions[0].id);
    expect(crossUserAction.status).toBe(404);
    const actionAfterCrossComplete = await integrationPrisma.careerAction.findUnique({
      where: { id: generatedActions.body.actions[0].id },
      select: { completed: true },
    });
    expect(actionAfterCrossComplete?.completed).toBe(false);

    const secondUserActions = await page.evaluate(async () => {
      const response = await fetch('/api/action-center', { cache: 'no-store' });
      return { status: response.status, body: await response.json() };
    });
    expect(secondUserActions.status).toBe(200);
    expect(secondUserActions.body.actions.some((action: { id: string }) => action.id === generatedActions.body.actions[0].id)).toBe(false);

    const crossUserDelete = await page.evaluate(async (actionId) => {
      const response = await fetch(`/api/action-center/${actionId}`, { method: 'DELETE' });
      return { status: response.status };
    }, generatedActions.body.actions[0].id);
    expect(crossUserDelete.status).toBe(404);
    const actionAfterCrossDelete = await integrationPrisma.careerAction.findUnique({
      where: { id: generatedActions.body.actions[0].id },
      select: { id: true },
    });
    expect(actionAfterCrossDelete).not.toBeNull();

    await page.goto('/dashboard/settings');
    await page.getByRole('button', { name: /^log out$/i }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('registered identity restores a persisted session and logout invalidates protected access', async ({ page, browser }) => {
    if (!password) {
      throw new Error('PLAYWRIGHT_TEST_PASSWORD must be configured for auth integration tests.');
    }

    const testEmail = `careerforge-session-${randomUUID()}@example.invalid`;
    await register(page, testEmail, password);

    await page.getByRole('button', { name: /log ?out/i }).click();
    await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });
    await page.goto('/login');
    await page.locator('input[name="email"]').fill(testEmail);
    await page.locator('input[name="password"]').fill(password);
    await page.getByRole('button', { name: /^sign in$/i }).click();

    await expect(page).toHaveURL(/\/dashboard(?:\/|$)/, { timeout: 20_000 });
    await expect(page.getByRole('button', { name: /log ?out/i })).toBeVisible();

    const authenticated = await readAuthIdentity(page);
    expect(authenticated.status).toBe(200);
    expect(authenticated.body.user.email).toBe(testEmail);

    await page.reload();
    await expect(page).toHaveURL(/\/dashboard(?:\/|$)/);
    await expect(page.getByRole('button', { name: /log ?out/i })).toBeVisible();

    const storageState = await page.context().storageState();
    const restoredContext = await browser.newContext({ storageState });
    try {
      const restoredPage = await restoredContext.newPage();
      await restoredPage.goto('/dashboard');
      await expect(restoredPage).toHaveURL(/\/dashboard(?:\/|$)/);
      await expect(restoredPage.getByRole('button', { name: /log ?out/i })).toBeVisible();
      const restoredIdentity = await readAuthIdentity(restoredPage);
      expect(restoredIdentity.status).toBe(200);
      expect(restoredIdentity.body.user.email).toBe(testEmail);

      await restoredPage.getByRole('button', { name: /log ?out/i }).click();
      await expect(restoredPage).toHaveURL(/\/$/);
      await expectSignedOut(restoredPage);
    } finally {
      await restoredContext.close();
    }

    await page.getByRole('button', { name: /log ?out/i }).click();
    await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });
    await expectSignedOut(page);
  });

  test('email/password rejects bad credentials without presenting an OTP challenge', async ({ page }) => {
    if (!password) {
      throw new Error('PLAYWRIGHT_TEST_PASSWORD must be configured for auth integration tests.');
    }

    const knownEmail = `careerforge-integration-${randomUUID()}@example.invalid`;
    await register(page, knownEmail, password);
    await page.getByRole('button', { name: /log ?out/i }).click();
    await expect(page).toHaveURL(/\/$/);

    for (const credentials of [
      { email: knownEmail, password: `${password}-incorrect` },
      { email: `careerforge-integration-${randomUUID()}@example.invalid`, password },
    ]) {
      await page.goto('/login');
      await page.locator('input[name="email"]').fill(credentials.email);
      await page.locator('input[name="password"]').fill(credentials.password);
      await page.getByRole('button', { name: /^sign in$/i }).click();
      await expect(page.getByRole('alert').filter({ hasText: /email or password is incorrect/i }))
        .toBeVisible();
      await expect(page.locator('input[name="otp"]')).toHaveCount(0);
    }

    await page.goto('/login');
    await expect(page.locator('input[name="email"]')).toHaveAttribute('required', '');
    await expect(page.locator('input[name="password"]')).toHaveAttribute('required', '');
    await expect(page.locator('input[name="otp"]')).toHaveCount(0);
  });

  test('unauthenticated callers receive 401 and authenticated users cannot access or mutate another student resources (IDOR)', async ({ browser, request }) => {
    if (!password) {
      throw new Error('PLAYWRIGHT_TEST_PASSWORD must be configured for auth integration tests.');
    }

    // 1. Unauthenticated requests must be rejected with 401
    for (const endpoint of [
      '/api/profile',
      '/api/mentor/conversations',
      '/api/interview/sessions',
      '/api/resume',
      '/api/roadmap',
      '/api/jobs/applications',
      '/api/settings/export',
    ]) {
      const res = await request.get(endpoint);
      expect(res.status(), `Unauthenticated GET ${endpoint} must return 401`).toBe(401);
    }

    const emailA = `careerforge-integration-${randomUUID()}@example.invalid`;
    const emailB = `careerforge-integration-${randomUUID()}@example.invalid`;
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();

    try {
      const pageA = await contextA.newPage();
      const pageB = await contextB.newPage();
      await register(pageA, emailA, password);
      await register(pageB, emailB, password);

      // User A creates a mentor conversation, portfolio project, and interview session
      const convRes = await contextA.request.post('/api/mentor/conversations', {
        data: { title: 'Private Mentor Thread' },
      });
      expect(convRes.status()).toBe(201);
      const { conversation } = await convRes.json();

      const projRes = await contextA.request.post('/api/portfolio/projects', {
        data: { title: 'Private Portfolio Project', description: 'Owner only' },
      });
      expect(projRes.status()).toBe(201);
      const { project } = await projRes.json();

      const sessionRes = await contextA.request.post('/api/interview/sessions', {
        data: { interviewType: 'TECHNICAL', difficulty: 'EASY', numQuestions: 5 },
      });
      expect(sessionRes.status()).toBe(200);
      const { session } = await sessionRes.json();

      // User B creates a matching set so isolation is proven in both directions.
      const convResB = await contextB.request.post('/api/mentor/conversations', {
        data: { title: 'Private Mentor Thread B' },
      });
      expect(convResB.status()).toBe(201);
      const { conversation: conversationB } = await convResB.json();

      const projResB = await contextB.request.post('/api/portfolio/projects', {
        data: { title: 'Private Portfolio Project B', description: 'Owner B only' },
      });
      expect(projResB.status()).toBe(201);
      const { project: projectB } = await projResB.json();

      const sessionResB = await contextB.request.post('/api/interview/sessions', {
        data: { interviewType: 'TECHNICAL', difficulty: 'EASY', numQuestions: 5 },
      });
      expect(sessionResB.status()).toBe(200);
      const { session: sessionB } = await sessionResB.json();

      const profileA = await integrationPrisma.user.findUniqueOrThrow({
        where: { email: emailA }, select: { studentProfile: { select: { id: true } } },
      });
      const profileB = await integrationPrisma.user.findUniqueOrThrow({
        where: { email: emailB }, select: { studentProfile: { select: { id: true } } },
      });
      const [actionA, actionB] = await Promise.all([
        integrationPrisma.careerAction.create({
          data: { studentProfileId: profileA.studentProfile!.id, title: 'Private action A', description: 'Owner A', category: 'SKILL', priority: 'LOW', reason: 'Integration fixture', source: `idor-a-${randomUUID()}` },
          select: { id: true },
        }),
        integrationPrisma.careerAction.create({
          data: { studentProfileId: profileB.studentProfile!.id, title: 'Private action B', description: 'Owner B', category: 'SKILL', priority: 'LOW', reason: 'Integration fixture', source: `idor-b-${randomUUID()}` },
          select: { id: true },
        }),
      ]);

      // Each account can read its own resources and perform an allowed update.
      expect((await contextA.request.get(`/api/mentor/conversations/${conversation.id}`)).status()).toBe(200);
      expect((await contextB.request.get(`/api/mentor/conversations/${conversationB.id}`)).status()).toBe(200);
      expect((await contextA.request.patch(`/api/portfolio/projects/${project.id}`, { data: { title: 'Owner A updated' } })).status()).toBe(200);
      expect((await contextB.request.patch(`/api/portfolio/projects/${projectB.id}`, { data: { title: 'Owner B updated' } })).status()).toBe(200);
      expect((await contextA.request.get(`/api/interview/sessions/${session.id}/active`)).status()).toBe(200);
      expect((await contextB.request.get(`/api/interview/sessions/${sessionB.id}/active`)).status()).toBe(200);
      expect((await contextA.request.get('/api/action-center')).status()).toBe(200);
      expect((await contextB.request.get('/api/action-center')).status()).toBe(200);
      expect((await contextA.request.post(`/api/action-center/${actionA.id}/complete`)).status()).toBe(200);
      expect((await contextB.request.post(`/api/action-center/${actionB.id}/complete`)).status()).toBe(200);

      // User B cannot read, update, or delete User A's resources.
      expect((await contextB.request.get(`/api/mentor/conversations/${conversation.id}`)).status()).toBe(403);
      expect((await contextB.request.delete(`/api/mentor/conversations/${conversation.id}`)).status()).toBe(403);
      expect(
        (await contextB.request.post(`/api/mentor/conversations/${conversation.id}/messages`, {
          data: { content: 'Unauthorized probe' },
        })).status(),
      ).toBe(403);

      expect(
        (await contextB.request.patch(`/api/portfolio/projects/${project.id}`, {
          data: { title: 'Tampered' },
        })).status(),
      ).toBe(404);
      expect((await contextB.request.delete(`/api/portfolio/projects/${project.id}`)).status()).toBe(404);

      expect((await contextB.request.get(`/api/interview/sessions/${session.id}/active`)).status()).toBe(403);
      expect((await contextB.request.post(`/api/interview/sessions/${session.id}/submit`)).status()).toBe(403);
      expect((await contextB.request.post(`/api/action-center/${actionA.id}/complete`)).status()).toBe(404);
      expect((await contextB.request.delete(`/api/action-center/${actionA.id}`)).status()).toBe(404);

      // Reciprocal attempts by A against B's records are denied as well.
      expect((await contextA.request.get(`/api/mentor/conversations/${conversationB.id}`)).status()).toBe(403);
      expect((await contextA.request.delete(`/api/mentor/conversations/${conversationB.id}`)).status()).toBe(403);
      expect((await contextA.request.patch(`/api/portfolio/projects/${projectB.id}`, { data: { title: 'Tampered by A' } })).status()).toBe(404);
      expect((await contextA.request.delete(`/api/portfolio/projects/${projectB.id}`)).status()).toBe(404);
      expect((await contextA.request.get(`/api/interview/sessions/${sessionB.id}/active`)).status()).toBe(403);
      expect((await contextA.request.post(`/api/interview/sessions/${sessionB.id}/submit`)).status()).toBe(403);
      expect((await contextA.request.post(`/api/action-center/${actionB.id}/complete`)).status()).toBe(404);
      expect((await contextA.request.delete(`/api/action-center/${actionB.id}`)).status()).toBe(404);

      const preservedActions = await integrationPrisma.careerAction.findMany({
        where: { id: { in: [actionA.id, actionB.id] } }, select: { id: true, completed: true },
      });
      expect(preservedActions).toHaveLength(2);
      expect(preservedActions.every((action) => action.completed)).toBe(true);

      // Ordinary authenticated student cannot trigger global jobs sync or send malformed JSON
      expect((await contextB.request.post('/api/jobs/sync')).status()).toBe(403);
      expect(
        (await contextB.request.put('/api/roadmap/tasks/nonexistent-task', {
          data: '{not-valid-json',
          headers: { 'content-type': 'application/json' },
        })).status(),
      ).toBe(400);
    } finally {
      await contextA.close();
      await contextB.close();
    }
  });
});
