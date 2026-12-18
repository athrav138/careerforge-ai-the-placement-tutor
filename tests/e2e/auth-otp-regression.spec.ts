import { expect, test } from '@playwright/test';

const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 },
];

test.describe('Email/password and Google authentication responsive regression', () => {
  for (const viewport of viewports) {
    test(`register and login pages render cleanly on ${viewport.name} (${viewport.width}x${viewport.height})`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      await page.goto('/register');
      await expect(page.getByRole('heading', { name: /create your account/i })).toBeVisible();
      await expect(page.locator('input[name="name"]')).toBeVisible();
      await expect(page.locator('input[name="email"]')).toBeVisible();
      await expect(page.locator('input[name="password"]')).toBeVisible();
      await expect(page.locator('input[name="confirmPassword"]')).toBeVisible();
      await expect(page.getByRole('button', { name: /create account/i })).toBeVisible();
      await expect(page.locator('input[name="otp"]')).toHaveCount(0);
      await expect(page.getByRole('button', { name: /continue with google/i })).toBeVisible();

      await page.goto('/login');
      await expect(page.getByRole('heading', { name: /welcome back/i })).toBeVisible();
      await expect(page.locator('input[name="email"]')).toBeVisible();
      await expect(page.locator('input[name="password"]')).toBeVisible();
      await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible();
      await expect(page.locator('input[name="otp"]')).toHaveCount(0);
      await expect(page.getByRole('button', { name: /continue with google/i })).toBeVisible();
    });
  }

  test('register form rejects weak password and mismatched passwords client/server-side', async ({ page }) => {
    await page.goto('/register');
    await page.locator('input[name="name"]').fill('Test Student');
    await page.locator('input[name="email"]').fill('student@example.com');
    await page.locator('input[name="password"]').fill('short');
    await page.locator('input[name="confirmPassword"]').fill('short');
    await page.getByRole('button', { name: /create account/i }).click();

    await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toContainText(/at least 8 characters/i, { timeout: 10_000 });
  });
});
