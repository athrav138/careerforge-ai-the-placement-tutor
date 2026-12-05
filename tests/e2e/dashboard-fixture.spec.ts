import { expect, test } from "@playwright/test";

/**
 * UI FIXTURE tests — these verify layout/responsive behavior of dashboard
 * widgets rendered with synthetic data. They are NOT authenticated end-to-end
 * verification of the real dashboard.
 */

const VIEWPORTS = [
  { name: "small-mobile", width: 320, height: 720 },
  { name: "mobile", width: 390, height: 844 },
  { name: "large-mobile", width: 430, height: 932 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "small-laptop", width: 1024, height: 768 },
  { name: "laptop", width: 1366, height: 768 },
  { name: "desktop", width: 1440, height: 900 },
  { name: "large-desktop", width: 1920, height: 1080 },
] as const;

for (const vp of VIEWPORTS) {
  test(`dashboard fixture has no horizontal overflow at ${vp.name} (${vp.width}x${vp.height})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(String(err)));
    await page.goto("/dashboard-fixture", { waitUntil: "networkidle" });

    await expect(page.getByText("UI FIXTURE", { exact: false }).first()).toBeVisible();
    for (const label of ["Placement readiness", "Career analysis", "Roadmap progress", "Resume analysis", "GitHub & LinkedIn", "Next best actions", "Career mentor"]) {
      await expect(page.getByText(label).first()).toBeVisible();
    }

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `horizontal overflow of ${overflow}px at ${vp.name}`).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
}

test("dashboard fixture empty state renders prompts at mobile and desktop", async ({ page }) => {
  for (const vp of [VIEWPORTS[0], VIEWPORTS[6]]) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto("/dashboard-fixture?state=empty", { waitUntil: "networkidle" });
    for (const label of ["No career analysis yet", "No resume uploaded", "You're all caught up", "Mentor available"]) {
      await expect(page.getByText(label).first()).toBeVisible();
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }
});
