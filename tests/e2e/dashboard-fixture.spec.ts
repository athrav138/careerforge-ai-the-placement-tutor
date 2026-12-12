import { expect, test } from "@playwright/test";

/**
 * Offline E2E tests for the actual /dashboard/roadmap route using
 * controlled /api/roadmap route interception.
 * Note: This does NOT substitute for live Neon Auth OTP/session E2E.
 */

const VIEWPORTS = [
  { name: "small-mobile", width: 320, height: 720 },
  { name: "mobile", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "laptop", width: 1280, height: 800 },
  { name: "large-desktop", width: 1920, height: 1080 },
] as const;

function buildRoadmapPayload(overrides?: {
  skillImprovementHistoryAvailable?: boolean;
  skillImprovementTrends?: Array<{
    skillName: string;
    previousState: string;
    currentState: string;
    delta: number;
    direction: "IMPROVING" | "DECLINING" | "STABLE";
    measurementCount: number;
    firstMeasuredAt: string;
    lastMeasuredAt: string;
  }>;
}) {
  return {
    roadmap: {
      id: "rm-1",
      title: "Full-Stack Placement Roadmap",
      description: "Evidence-driven roadmap",
      progress: 50,
      status: "ACTIVE",
      careerRole: { title: "Full-Stack Developer" },
      tasks: [
        {
          id: "t1",
          title: "Complete TypeScript assessment",
          description: "Verify TypeScript fundamentals",
          category: "TECHNICAL",
          status: "PENDING",
          source: "CAREER_GAP",
          priority: "HIGH",
          verificationState: "UNVERIFIED",
          completionCriteria: "Score >= 70%",
        },
      ],
    },
    learningPlan: {
      careerRoleTitle: "Full-Stack Developer",
      priorities: [],
    },
    learningAnalytics: {
      totalActivities: 1,
      activitiesStarted: 0,
      activitiesCompleted: 0,
      activitiesVerified: 0,
      needsRevalidation: 0,
      skillImprovementHistoryAvailable: overrides?.skillImprovementHistoryAvailable ?? false,
      skillImprovementTrends: overrides?.skillImprovementTrends ?? [],
      assessmentAttempts: 2,
      demonstratedSkills: ["React"],
      outstandingSkillGaps: ["TypeScript"],
      assessmentResults: [],
      recentRoadmapActivity: [],
    },
  };
}

const authIntegrationEnabled = process.env.PLAYWRIGHT_AUTH_INTEGRATION === "true";

test.describe("/dashboard/roadmap E2E", () => {
  test("redirects unauthenticated visitors from /dashboard/roadmap to /login (no 404 or leak)", async ({ page }) => {
    const response = await page.goto("/dashboard/roadmap", { waitUntil: "networkidle" });
    expect(response?.status()).not.toBe(404);
    expect(page.url()).toContain("/login");
  });

  test("renders historical skill trends (improving, declining, stable) without 404 or page errors", async ({ page }) => {
    test.skip(!authIntegrationEnabled, "Requires authenticated session (PLAYWRIGHT_AUTH_INTEGRATION=true).");
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(String(err)));

    await page.route("**/api/roadmap", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          buildRoadmapPayload({
            skillImprovementHistoryAvailable: true,
            skillImprovementTrends: [
              {
                skillName: "TypeScript",
                previousState: "MISSING",
                currentState: "DEMONSTRATED",
                delta: 3,
                direction: "IMPROVING",
                measurementCount: 2,
                firstMeasuredAt: "2026-10-01T10:00:00.000Z",
                lastMeasuredAt: "2026-10-15T10:00:00.000Z",
              },
              {
                skillName: "SQL",
                previousState: "ASSESSED",
                currentState: "MISSING",
                delta: -2,
                direction: "DECLINING",
                measurementCount: 2,
                firstMeasuredAt: "2026-10-01T10:00:00.000Z",
                lastMeasuredAt: "2026-10-15T10:00:00.000Z",
              },
              {
                skillName: "React",
                previousState: "DEMONSTRATED",
                currentState: "DEMONSTRATED",
                delta: 0,
                direction: "STABLE",
                measurementCount: 2,
                firstMeasuredAt: "2026-10-01T10:00:00.000Z",
                lastMeasuredAt: "2026-10-15T10:00:00.000Z",
              },
            ],
          }),
        ),
      });
    });

    const response = await page.goto("/dashboard/roadmap", { waitUntil: "networkidle" });
    expect(response?.status()).not.toBe(404);

    await expect(page.getByRole("heading", { name: /Skill improvement over time/i })).toBeVisible();
    const list = page.getByRole("list", { name: "Historical skill improvement trends" });
    await expect(list).toBeVisible();

    await expect(list.getByText("TypeScript")).toBeVisible();
    await expect(list.getByText("improving", { exact: true })).toBeVisible();
    await expect(list.getByText(/missing → demonstrated/i)).toBeVisible();

    await expect(list.getByText("SQL")).toBeVisible();
    await expect(list.getByText("declining", { exact: true })).toBeVisible();

    await expect(list.getByText("React")).toBeVisible();
    await expect(list.getByText("stable", { exact: true })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("renders honest empty state when historical skill data is unavailable", async ({ page }) => {
    test.skip(!authIntegrationEnabled, "Requires authenticated session (PLAYWRIGHT_AUTH_INTEGRATION=true).");
    await page.route("**/api/roadmap", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(buildRoadmapPayload({ skillImprovementHistoryAvailable: false, skillImprovementTrends: [] })),
      });
    });

    await page.goto("/dashboard/roadmap", { waitUntil: "networkidle" });
    await expect(page.getByText(/unavailable until at least two comparable career analyses are recorded/i)).toBeVisible();
    await expect(page.getByRole("list", { name: "Historical skill improvement trends" })).toHaveCount(0);
  });

  test("handles loading and API error states gracefully without crashing", async ({ page }) => {
    test.skip(!authIntegrationEnabled, "Requires authenticated session (PLAYWRIGHT_AUTH_INTEGRATION=true).");
    await page.route("**/api/roadmap", async (route) => {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: "Unable to load your roadmap." }),
      });
    });

    await page.goto("/dashboard/roadmap", { waitUntil: "networkidle" });
    await expect(page.getByText(/Unable to load your roadmap/i)).toBeVisible();
  });

  for (const vp of VIEWPORTS) {
    test(`has no horizontal overflow at ${vp.name} (${vp.width}x${vp.height})`, async ({ page }) => {
      test.skip(!authIntegrationEnabled, "Requires authenticated session (PLAYWRIGHT_AUTH_INTEGRATION=true).");
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.route("**/api/roadmap", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(buildRoadmapPayload({ skillImprovementHistoryAvailable: false })),
        });
      });

      await page.goto("/dashboard/roadmap", { waitUntil: "networkidle" });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `horizontal overflow of ${overflow}px at ${vp.name}`).toBeLessThanOrEqual(1);
    });
  }
});
