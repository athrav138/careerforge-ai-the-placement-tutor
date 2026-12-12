import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const enabled = process.env.PLAYWRIGHT_AUTH_INTEGRATION === 'true';
const password = process.env.PLAYWRIGHT_TEST_PASSWORD;
const expectedTestBranchId = process.env.PLAYWRIGHT_TEST_BRANCH_ID || 'br-sparkling-lake-axf1jtg1';
const createdEmails = new Set<string>();
const cleanupEmailPattern = /^careerforge-(?:integration|session)-[0-9a-f-]+@example\.invalid$/;
const integrationPrisma = new PrismaClient();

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
  createdEmails.add(email);
  queueCleanupEmails([email]);
  await page.goto('/register');
  await page.locator('input[name="name"]').fill('CareerForge Integration User');
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('input[name="confirmPassword"]').fill(password);
  await page.getByRole('button', { name: /^create account$/i }).click();

  const accountCreatedStatus = page.getByRole('status').filter({ hasText: /account was created/i });
  const populatedAlert = page.getByRole('alert').filter({ hasText: /\S/ });
  const otpField = page.locator('input[name="otp"]');
  const signupOutcome = await Promise.race([
    page.waitForURL(/\/dashboard(?:\/|$)/, { timeout: 10_000 }).then(() => 'dashboard' as const).catch(() => 'timeout' as const),
    accountCreatedStatus.waitFor({ state: 'visible', timeout: 10_000 }).then(() => 'created-message' as const).catch(() => 'timeout' as const),
    populatedAlert.waitFor({ state: 'visible', timeout: 10_000 }).then(() => 'error' as const).catch(() => 'timeout' as const),
    otpField.waitFor({ state: 'visible', timeout: 10_000 }).then(() => 'otp' as const).catch(() => 'timeout' as const),
  ]);
  if (signupOutcome === 'error') {
    const visibleError = (await populatedAlert.innerText()).replace(/\s+/g, ' ').trim().slice(0, 240);
    throw new Error(`Registration returned an application error: ${visibleError || 'no safe error text was available'}`);
  }
  if (signupOutcome === 'timeout') {
    throw new Error('Registration neither navigated nor returned an account-created status.');
  }

  if (signupOutcome === 'otp') {
    // Neon Auth requires email OTP verification and the shared sender cannot
    // deliver to example.invalid addresses. The OTP is stored hashed, so the
    // synthetic identity is marked verified directly, then sign-in is
    // completed through the real login form.
    await integrationPrisma.$executeRaw`UPDATE neon_auth."user" SET "emailVerified" = true WHERE email = ${email}`;
    await page.goto('/login');
    await page.locator('input[name="email"]').fill(email);
    await page.locator('input[name="password"]').fill(password);
    await page.getByRole('button', { name: /^sign in$/i }).click();
    await expect(page).toHaveURL(/\/dashboard(?:\/|$)/, { timeout: 20_000 });
  } else if (signupOutcome === 'created-message') {
    await expect(page.getByRole('status')).toContainText(/account was created/i);
    const currentSession = await page.evaluate(async () => {
      const response = await fetch('/api/auth/me', { cache: 'no-store' });
      return response.status;
    });
    if (currentSession === 200) {
      await page.goto('/dashboard');
    } else {
      await page.goto('/login');
      await page.locator('input[name="email"]').fill(email);
      await page.locator('input[name="password"]').fill(password);
      await page.getByRole('button', { name: /^sign in$/i }).click();
      const loginOutcome = await Promise.race([
        page.waitForURL(/\/dashboard(?:\/|$)/, { timeout: 20_000 }).then(() => 'dashboard' as const).catch(() => 'timeout' as const),
        populatedAlert.waitFor({ state: 'visible', timeout: 20_000 }).then(() => 'error' as const).catch(() => 'timeout' as const),
      ]);
      if (loginOutcome === 'error') {
        const visibleError = (await populatedAlert.innerText()).replace(/\s+/g, ' ').trim().slice(0, 240);
        throw new Error(`Account creation succeeded, but follow-up sign-in failed: ${visibleError}`);
      }
      if (loginOutcome === 'timeout') {
        throw new Error('Account creation succeeded, but follow-up sign-in neither navigated nor showed an error.');
      }
    }
  }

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

  test.afterAll(async () => {
    const emails = [...createdEmails];
    if (enabled && emails.length > 0) queueCleanupEmails(emails);
    await integrationPrisma.$disconnect();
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
    const targetRole = rolesResponse.body.roles.find((role: { title: string; requiredSkills: string[] }) => role.title === 'Backend Developer')
      ?? rolesResponse.body.roles.find((role: { requiredSkills: string[] }) => role.requiredSkills.length > 0);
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
    await expect(page).toHaveURL(/\/$/);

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
    await expect(page).toHaveURL(/\/$/);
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
    await expect(page).toHaveURL(/\/$/);
    await expectSignedOut(page);
  });

  test('email OTP endpoints accept send requests and reject invalid codes', async ({ page }) => {
    if (!password) {
      throw new Error('PLAYWRIGHT_TEST_PASSWORD must be configured for auth integration tests.');
    }

    // The shared Neon Auth sender cannot deliver to example.invalid addresses
    // and the stored OTP is hashed, so end-to-end delivery and correct-code
    // submission cannot be exercised here. What can be verified against the
    // real service is that send requests succeed and invalid codes are
    // rejected with a client error.
    const otpEmail = `careerforge-integration-${randomUUID()}@example.invalid`;
    createdEmails.add(otpEmail);
    queueCleanupEmails([otpEmail]);

    await page.goto('/');
    const signup = await page.evaluate(async ({ name, email, password }) => {
      const response = await fetch('/api/auth/sign-up/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      return { status: response.status };
    }, { name: 'CareerForge Integration User', email: otpEmail, password });
    expect(signup.status).toBe(200);

    const sendOtp = await page.evaluate(async (email) => {
      const response = await fetch('/api/auth/email-otp/send-verification-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, type: 'email-verification' }),
      });
      return { status: response.status, body: await response.json() };
    }, otpEmail);
    expect(sendOtp.status).toBe(200);

    const wrongOtp = await page.evaluate(async (email) => {
      const response = await fetch('/api/auth/email-otp/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp: '000000' }),
      });
      return { status: response.status, body: await response.json() };
    }, otpEmail);
    expect(wrongOtp.status).toBe(400);
    expect(wrongOtp.body.code).toBe('INVALID_OTP');

    const verifiedRow = await integrationPrisma.$queryRaw<Array<{ emailVerified: boolean }>>`
      SELECT "emailVerified" FROM neon_auth."user" WHERE email = ${otpEmail}
    `;
    expect(verifiedRow).toHaveLength(1);
    expect(verifiedRow[0].emailVerified).toBe(false);
  });
});
