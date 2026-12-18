import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

async function loadVerifier() {
  return import(pathToFileURL(join(__dirname, "..", "integration", "verify-target.mjs")).href);
}

const migrationsRoot = join(__dirname, "..", "..", "prisma", "migrations");

function loadAppliedRecords() {
  const dirs = readdirSync(migrationsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .slice(0, -1);

  return dirs.map((name) => ({
    migration_name: name,
    checksum: createHash("sha256")
      .update(readFileSync(join(migrationsRoot, name, "migration.sql")))
      .digest("hex"),
    finished_at: new Date("2026-12-12T05:09:00Z"),
    rolled_back_at: null,
  }));
}

function withTestTargetEnv(fn: () => Promise<void>) {
  const saved = {
    PLAYWRIGHT_TEST_BRANCH_ID: process.env.PLAYWRIGHT_TEST_BRANCH_ID,
    PLAYWRIGHT_TEST_ENDPOINT_ID: process.env.PLAYWRIGHT_TEST_ENDPOINT_ID,
    PLAYWRIGHT_TEST_CLUSTER: process.env.PLAYWRIGHT_TEST_CLUSTER,
    DIRECT_URL: process.env.DIRECT_URL,
    DATABASE_URL: process.env.DATABASE_URL,
    NEON_AUTH_BASE_URL: process.env.NEON_AUTH_BASE_URL,
    NEON_AUTH_COOKIE_SECRET: process.env.NEON_AUTH_COOKIE_SECRET,
    PLAYWRIGHT_TEST_PASSWORD: process.env.PLAYWRIGHT_TEST_PASSWORD,
  };

  process.env.PLAYWRIGHT_TEST_BRANCH_ID = "br-morning-snow-bd5vw0bv";
  process.env.PLAYWRIGHT_TEST_ENDPOINT_ID = "ep-rough-waterfall-bdlpur2w";
  process.env.PLAYWRIGHT_TEST_CLUSTER = "c-8.us-east-2.aws.neon.tech";
  process.env.DIRECT_URL = "postgresql://user:pass@ep-rough-waterfall-bdlpur2w.c-8.us-east-2.aws.neon.tech/neondb";
  process.env.DATABASE_URL = "postgresql://user:pass@ep-rough-waterfall-bdlpur2w-pooler.c-8.us-east-2.aws.neon.tech/neondb";
  process.env.NEON_AUTH_BASE_URL = "https://ep-rough-waterfall-bdlpur2w.neonauth.c-8.us-east-2.aws.neon.tech/neondb/auth";
  process.env.NEON_AUTH_COOKIE_SECRET = "0123456789abcdef0123456789abcdef";
  process.env.PLAYWRIGHT_TEST_PASSWORD = "test-password-123";

  return fn().finally(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });
}

function createMockPrisma({
  duplicateRows = [] as Array<{ "?column?": number }>,
  archiveTables = [] as Array<{ table_name: string }>,
  applicationUserError = null as unknown,
} = {}) {
  const executedQueries: string[] = [];
  let disconnected = false;
  const appliedRecords = loadAppliedRecords();

  return {
    executedQueries,
    get disconnected() {
      return disconnected;
    },
    async $queryRaw(strings: TemplateStringsArray) {
      const sql = strings.join("?");
      executedQueries.push(sql);

      if (sql.includes("current_database() AS database_name")) {
        return [{
          database_name: "neondb",
          postgres_version: "18.1",
          has_migration_history: true,
          has_user_table: true,
          public_table_count: 20,
          auth_user_count: 0,
          auth_session_count: 0,
          auth_account_count: 0,
        }];
      }
      if (sql.includes('FROM public."User"')) {
        if (applicationUserError) throw applicationUserError;
        return [{ count: 0 }];
      }
      if (sql.includes('FROM public."_prisma_migrations"')) {
        return appliedRecords;
      }
      if (sql.includes("AS has_repository")) {
        return [{ has_repository: true, has_connection: true }];
      }
      if (sql.includes('FROM public."GitHubRepository"')) {
        return duplicateRows;
      }
      if (sql.includes("_RemovedModule_JobOpportunityArchive") || sql.includes("^_RemovedModule_.*Archive$")) {
        return archiveTables;
      }
      if (sql.includes("AS job_opportunity_count")) {
        return [{
          job_opportunity_count: 0,
          job_recommendation_count: 0,
          job_application_count: 0,
          notification_count: 0,
          legacy_action_count: 0,
        }];
      }
      throw new Error(`Unexpected query in mock Prisma: ${sql}`);
    },
    async $disconnect() {
      disconnected = true;
    },
  };
}

test("duplicate GitHub repository detection reports the duplicate-preflight stage", async () => {
  const { runTargetVerification } = await loadVerifier();
  await withTestTargetEnv(async () => {
    const prisma = createMockPrisma({ duplicateRows: [{ "?column?": 1 }] });
    let capturedError: (Error & { verificationPhase?: string; formattedMessage?: string }) | null = null;

    try {
      await runTargetVerification({ stage: "migration-before", prisma });
    } catch (error) {
      capturedError = error as Error & { verificationPhase?: string; formattedMessage?: string };
    }

    expect(capturedError).not.toBeNull();
    expect(capturedError?.message).toContain("Duplicate GitHub repository keys exist");
    expect(capturedError?.verificationPhase).toBe("GitHub repository duplicate preflight");
    expect(capturedError?.formattedMessage).toContain('during GitHub repository duplicate preflight.');
    expect(prisma.disconnected).toBe(true);
  });
});

test("existing archive tables report the archive-table safety stage and still block execution", async () => {
  const { runTargetVerification } = await loadVerifier();
  await withTestTargetEnv(async () => {
    const prisma = createMockPrisma({
      duplicateRows: [],
      archiveTables: [
        { table_name: "_RemovedModule_JobApplicationArchive" },
        { table_name: "_RemovedModule_JobOpportunityArchive" },
        { table_name: "_RemovedModule_JobRecommendationArchive" },
      ],
    });
    const phases: string[] = [];
    let capturedError: (Error & { verificationPhase?: string; formattedMessage?: string }) | null = null;

    try {
      await runTargetVerification({
        stage: "migration-before",
        prisma,
        onPhaseChange: (phase: string) => phases.push(phase),
      });
    } catch (error) {
      capturedError = error as Error & { verificationPhase?: string; formattedMessage?: string };
    }

    expect(capturedError).not.toBeNull();
    expect(capturedError?.message).toBe("Archive tables and legacy source tables do not match the verified migration history; manual review is required.");
    expect(capturedError?.verificationPhase).toBe("archive-table safety check");
    expect(capturedError?.formattedMessage).toContain("during archive-table safety check.");
    expect(capturedError?.formattedMessage).not.toContain("GitHub repository duplicate preflight");
    expect(phases).toContain("GitHub repository duplicate preflight");
    expect(phases).toContain("archive-table safety check");
    expect(phases).not.toContain("baseline student-linked row counts");
    expect(prisma.executedQueries.some((q) => q.includes("as job_opportunity_count") || q.includes("AS job_opportunity_count"))).toBe(false);
    expect(prisma.disconnected).toBe(true);
  });
});

test("migration preflight exposes only a safe migration diagnostic and suppresses error details", async () => {
  const { formatVerificationFailure } = await loadVerifier();
  const message = formatVerificationFailure("migration-before", "pre-migration ledger checksum comparison", {
    name: "Error",
    safeDiagnostic: "Migration 20261214120000_github_app_public_auth checksum does not match the reviewed allowlist.",
    message: "postgresql://private-user:private-password@private-host/neondb",
  });

  expect(message).toContain("20261214120000_github_app_public_auth");
  expect(message).toContain("checksum does not match the reviewed allowlist");
  expect(message).not.toContain("private-password");
  expect(message).not.toContain("private-host");

  const databaseCodeMessage = formatVerificationFailure("before", "isolated application-user count preflight", {
    code: "42501",
    message: "permission denied for private table data",
  });
  expect(databaseCodeMessage).toContain("code 42501");
  expect(databaseCodeMessage).not.toContain("private table data");
});

test("application-user preflight reports only a safe database error code", async () => {
  const { runTargetVerification } = await loadVerifier();
  await withTestTargetEnv(async () => {
    const prisma = createMockPrisma({
      applicationUserError: Object.assign(new Error("postgresql://private-user:private-password@private-host"), {
        code: "42501",
      }),
    });
    let formattedMessage = "";

    try {
      await runTargetVerification({ stage: "migration-before", prisma });
    } catch (error) {
      formattedMessage = (error as Error & { formattedMessage?: string }).formattedMessage ?? "";
    }

    expect(formattedMessage).toContain("database code 42501");
    expect(formattedMessage).not.toContain("private-password");
    expect(formattedMessage).not.toContain("private-host");
    expect(prisma.disconnected).toBe(true);
  });
});
