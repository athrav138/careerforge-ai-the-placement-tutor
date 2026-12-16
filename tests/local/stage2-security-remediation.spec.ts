import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  createLinkedInOAuthTransaction,
  verifyLinkedInOAuthTransaction,
} from "../../src/lib/linkedin-oauth";
import { safePortfolioUrl } from "../../src/lib/public-portfolio-urls";

const root = join(__dirname, "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

test.describe("Stage 2 moderate security remediation", () => {
  test("LinkedIn OAuth state signing fails closed when secrets are missing", () => {
    const prevLinkedIn = process.env.LINKEDIN_CLIENT_SECRET;
    const prevAuth = process.env.AUTH_SECRET;
    delete process.env.LINKEDIN_CLIENT_SECRET;
    delete process.env.AUTH_SECRET;

    try {
      expect(() => createLinkedInOAuthTransaction("student-123")).toThrow(
        "LinkedIn OAuth state secret is not configured.",
      );
      expect(() =>
        verifyLinkedInOAuthTransaction("state", `payload.${"0".repeat(64)}`, "student-123"),
      ).toThrow("LinkedIn OAuth state secret is not configured.");
    } finally {
      if (prevLinkedIn !== undefined) process.env.LINKEDIN_CLIENT_SECRET = prevLinkedIn;
      if (prevAuth !== undefined) process.env.AUTH_SECRET = prevAuth;
    }

    const oauthSource = read("src/lib/linkedin-oauth.ts");
    expect(oauthSource).not.toContain("linkedin-oauth-fallback-secret");
  });

  test("LinkedIn OAuth callback validates state before processing provider error/detail", () => {
    const callbackSource = read("src/app/api/linkedin/callback/route.ts");
    const stateCheckIndex = callbackSource.indexOf("verifyLinkedInOAuthTransaction(");
    const errorParamIndex = callbackSource.indexOf('url.searchParams.get("error")');
    expect(stateCheckIndex).toBeGreaterThan(-1);
    expect(errorParamIndex).toBeGreaterThan(stateCheckIndex);
  });

  test("jobs sync route restricts global sync to worker/cron secret and rejects students with 403", () => {
    const syncSource = read("src/app/api/jobs/sync/route.ts");
    expect(syncSource).toContain("JOB_SYNC_WORKER_SECRET");
    expect(syncSource).toContain("CRON_SECRET");
    expect(syncSource).toContain("timingSafeEqual");
    expect(syncSource).toContain("status: 403");
    expect(syncSource).toContain("status: 401");
  });

  test("project recommendations PATCH validates repositoryUrl and demoUrl with safePortfolioUrl", () => {
    const routeSource = read("src/app/api/projects/recommendations/[id]/route.ts");
    expect(routeSource).toContain("safePortfolioUrl");
    expect(routeSource).toContain("Project links must use HTTP or HTTPS.");
    expect(safePortfolioUrl("javascript:alert(1)")).toBeNull();
    expect(safePortfolioUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(safePortfolioUrl("https://github.com/example/repo")).toBe("https://github.com/example/repo");
  });

  test("affected routes and updatePassword wrap auth and DB calls in try/catch", () => {
    const routes = [
      "src/app/api/jobs/route.ts",
      "src/app/api/jobs/[id]/route.ts",
      "src/app/api/jobs/applications/route.ts",
      "src/app/api/jobs/applications/[id]/route.ts",
      "src/app/api/jobs/sync/route.ts",
      "src/app/api/mentor/conversations/route.ts",
      "src/app/api/mentor/conversations/[id]/route.ts",
      "src/app/api/mentor/conversations/[id]/messages/route.ts",
      "src/app/api/github/connect/route.ts",
      "src/app/api/github/callback/route.ts",
      "src/app/api/linkedin/connect/route.ts",
      "src/app/api/linkedin/callback/route.ts",
      "src/app/api/readiness/route.ts",
      "src/app/api/readiness/history/route.ts",
      "src/app/api/readiness/summary/route.ts",
      "src/app/api/aptitude/assessments/[id]/route.ts",
      "src/app/api/aptitude/attempts/[id]/answers/route.ts",
      "src/app/api/aptitude/attempts/[id]/result/route.ts",
      "src/app/api/projects/recommendations/[id]/route.ts",
    ];

    for (const file of routes) {
      const content = read(file);
      const tryIndex = content.indexOf("try {");
      const getUserIndex = content.indexOf("getCurrentUser()");
      expect(tryIndex, `${file} must have a try/catch block`).toBeGreaterThan(-1);
      if (getUserIndex > -1) {
        expect(tryIndex, `${file} must call getCurrentUser() inside try/catch`).toBeLessThan(getUserIndex);
      }
    }

    const loginActions = read("src/app/login/actions.ts");
    const updatePwSection = loginActions.slice(loginActions.indexOf("export async function updatePassword"));
    expect(updatePwSection).toContain("try {");
    expect(updatePwSection).toContain("sanitizedAuthFailure");
  });
});
