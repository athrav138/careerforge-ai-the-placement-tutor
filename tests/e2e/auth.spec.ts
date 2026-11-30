import { expect, test } from '@playwright/test';

test.describe('Public authentication pages', () => {
  test('homepage presents the CareerForge product and registration action', async ({ page }) => {
    await page.goto('/');

    await expect(page).toHaveTitle(/CareerForge/i);
    await expect(page.getByRole('link', { name: /build your plan/i })).toBeVisible();
  });

  test('homepage creator credit animates before the unchanged footer', async ({ page }) => {
    await page.goto('/');

    const credit = page.getByRole('region', { name: 'Creator credit' });
    await expect(credit).toHaveText('Made By ATHARV SURYAVANSHI');
    await expect(credit.locator('+ footer')).toBeVisible();
    await expect(credit).toHaveCSS('animation-name', 'creator-credit-enter');

    await page.reload();
    await expect(page.getByRole('region', { name: 'Creator credit' })).toHaveCSS('animation-name', 'creator-credit-enter');
  });

  test('main navbar stays at the top across phone, tablet, laptop, and desktop widths', async ({ page }) => {
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1280, height: 800 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto('/');
      const header = page.locator('header').first();
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await expect.poll(async () => (await header.boundingBox())?.y).toBe(0);
    }
  });

  test('creator credit remains visible without motion when reduced motion is preferred', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    const credit = page.getByRole('region', { name: 'Creator credit' });
    await expect(credit).toHaveText('Made By ATHARV SURYAVANSHI');
    await expect(credit).toHaveCSS('animation-name', 'none');
  });

  test('registration action opens the registration page', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: /build your plan/i }).click();

    await expect(page).toHaveURL(/\/register$/);
    await expect(page.getByRole('heading', { name: /create your account/i })).toBeVisible();
  });

  test('registration page exposes all required form fields', async ({ page }) => {
    await page.goto('/register');

    await expect(page.getByRole('heading', { name: /create your account/i })).toBeVisible();
    for (const name of ['name', 'email', 'password', 'confirmPassword']) {
      await expect(page.locator(`input[name="${name}"]`)).toBeVisible();
    }
    await expect(page.getByRole('button', { name: /create account/i })).toBeVisible();
  });

  test('login page exposes email/password sign-in and recovery links', async ({ page }) => {
    await page.goto('/login');

    await expect(page.getByRole('heading', { name: /welcome back/i })).toBeVisible();
    await expect(page.locator('input[name="email"]')).toBeVisible();
    await expect(page.locator('input[name="password"]')).toBeVisible();
    await expect(page.getByRole('link', { name: /forgot password/i })).toHaveAttribute('href', '/forgot-password');
    await expect(page.getByRole('link', { name: /create account/i })).toHaveAttribute('href', '/register');
  });

  test('an unauthenticated browser is redirected away from the dashboard', async ({ page }) => {
    await page.goto('/dashboard');

    await expect(page).toHaveURL(/\/login(?:\?|$)/, { timeout: 15_000 });
    await expect(page.getByRole('heading', { name: /welcome back/i })).toBeVisible();
  });
});
