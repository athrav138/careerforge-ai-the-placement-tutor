import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const verifierPath = join(__dirname, "..", "integration", "verify-target.mjs");

test("integration baseline comparison accepts and preserves a nonempty identity baseline", async () => {
  const { compareIntegrationBaseline } = await import(pathToFileURL(verifierPath).href);
  const baseline = {
    authUsers: [{ id: "existing-auth-id", email: "existing@example.invalid" }],
    authSessions: [{ id: "existing-session-id", userId: "existing-auth-id" }],
    authAccounts: [{ id: "existing-account-id", userId: "existing-auth-id", providerId: "google" }],
    applicationUsers: [{ id: "existing-app-user-id", email: "existing@example.invalid" }],
    studentProfiles: [{ id: "existing-profile-id", userId: "existing-app-user-id" }],
    mentorConversations: [{ id: "existing-mentor-id", owner: "existing-profile-id" }],
    portfolioProjects: [{ id: "existing-project-id", owner: "existing-profile-id" }],
    interviewSessions: [{ id: "existing-interview-id", owner: "existing-profile-id" }],
    careerActions: [{ id: "existing-action-id", owner: "existing-profile-id" }],
  };
  const after = structuredClone(baseline);

  expect(compareIntegrationBaseline(baseline, after)).toBe(true);
  expect(baseline.authUsers[0].id).toBe("existing-auth-id");
  expect(baseline.authSessions[0].id).toBe("existing-session-id");
});

test("integration baseline comparison fails when a baseline record changes or a test record remains", async () => {
  const { compareIntegrationBaseline } = await import(pathToFileURL(verifierPath).href);
  const baseline = {
    authUsers: [{ id: "existing-auth-id", email: "existing@example.invalid" }],
    authSessions: [{ id: "existing-session-id", userId: "existing-auth-id" }],
    authAccounts: [], applicationUsers: [], studentProfiles: [], mentorConversations: [],
    portfolioProjects: [], interviewSessions: [], careerActions: [],
  };
  const changed = structuredClone(baseline);
  changed.authSessions[0].id = "changed-session-id";
  expect(compareIntegrationBaseline(baseline, changed)).toBe(false);

  const leaked = structuredClone(baseline);
  leaked.portfolioProjects.push({ id: "unremoved-test-project", owner: "synthetic-profile" });
  expect(compareIntegrationBaseline(baseline, leaked)).toBe(false);
});

test("integration cleanup uses recorded exact IDs and rejects baseline identity overlap", () => {
  const cleanup = readFileSync(join(__dirname, "..", "integration", "cleanup-synthetic-users.mjs"), "utf8");
  expect(cleanup).toContain("baselineAuthIds.has(row.id)");
  expect(cleanup).toContain("baselineAppIds.has(row.id)");
  expect(cleanup).toContain('where: { id: { in: appUserIds } }');
  expect(cleanup).toContain('WHERE id::text IN (${Prisma.join(authUserIds)})');
  expect(cleanup).not.toContain('DELETE FROM neon_auth."user" WHERE email');
  expect(cleanup).not.toContain("TRUNCATE");
});

test("integration runner validates the migrated target and no longer requires an empty baseline", () => {
  const verifier = readFileSync(verifierPath, "utf8");
  expect(verifier).toContain("assertMigrationHistory(records, expected)");
  expect(verifier).toContain("read-only integration baseline capture");
  expect(verifier).toContain("Post-test identity or resource snapshot differs");
  expect(verifier).not.toContain("Auth test target contains prior identities");
});

test("integration target validation rejects a non-approved endpoint", async () => {
  const { requireTargetEnvironment } = await import(pathToFileURL(verifierPath).href);
  const saved = {
    DIRECT_URL: process.env.DIRECT_URL,
    DATABASE_URL: process.env.DATABASE_URL,
    NEON_AUTH_BASE_URL: process.env.NEON_AUTH_BASE_URL,
  };
  process.env.DIRECT_URL = "postgresql://user:pass@unexpected.example/neondb";
  process.env.DATABASE_URL = "postgresql://user:pass@ep-rough-waterfall-bdlpur2w-pooler.c-8.us-east-2.aws.neon.tech/neondb";
  process.env.NEON_AUTH_BASE_URL = "https://ep-rough-waterfall-bdlpur2w.neonauth.c-8.us-east-2.aws.neon.tech/neondb/auth";
  try {
    expect(() => requireTargetEnvironment()).toThrow("does not match the approved integration project");
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
