import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

test("job APIs are authenticated, ownership-scoped, and validate untrusted input", () => {
  const listRoute = read("src/app/api/jobs/route.ts");
  const detailRoute = read("src/app/api/jobs/[id]/route.ts");
  const syncRoute = read("src/app/api/jobs/sync/route.ts");
  const applicationsRoute = read("src/app/api/jobs/applications/route.ts");
  const applicationRoute = read("src/app/api/jobs/applications/[id]/route.ts");
  const jobs = read("src/lib/jobs.ts");

  for (const route of [listRoute, detailRoute, applicationsRoute, applicationRoute]) {
    expect(route).toContain("getCurrentUser()");
    expect(route).toContain("studentProfileId");
  }
  expect(syncRoute).toContain("hasValidWorkerSecret");
  expect(syncRoute).toContain("timingSafeEqual");
  expect(syncRoute).toContain("403");
  expect(listRoute).toContain("Cache-Control");
  expect(detailRoute).toContain("Cache-Control");
  expect(applicationsRoute).toContain("isJobApplicationStage");
  expect(syncRoute).toContain("jobSyncCooldownRemaining()");
  expect(syncRoute).toContain("429");

  // Ownership: every application query is scoped to the student's profile.
  expect(jobs).toContain("studentProfileId_jobListingId");
  expect(jobs).toContain("where: { id: applicationId, studentProfileId }");
  expect(jobs).toContain("isMissingSchemaError");
  expect(jobs).toContain("schemaReady");
});

test("job providers sanitize external content and validate application URLs", () => {
  const providers = read("src/lib/job-providers.ts");
  const fields = read("src/lib/job-provider-fields.ts");

  expect(providers).toContain("sanitizeJobHtml");
  expect(fields).toContain("<script");
  expect(fields).toContain("validHttpUrl");
  expect(fields).toContain('url.protocol !== "https:"');
  expect(providers).toContain("AbortSignal.timeout");
  expect(providers).toContain("remotive.com/api/remote-jobs");
  expect(providers).toContain("arbeitnow.com/api/job-board-api");
});

test("Remotive numeric job ids are accepted as external identifiers", async () => {
  const { normalizeRemotiveJob, normalizeArbeitnowJob } = await import("../../src/lib/job-provider-fields");
  const remotive = normalizeRemotiveJob({
    id: 2086540,
    url: "https://remotive.com/remote-jobs/sales/inside-sales-contractor-2086540",
    title: "Inside Sales Contractor",
    company_name: "Credit Wellness, LLC",
    tags: ["Sales", "CRM"],
    job_type: "contract",
    publication_date: "2026-12-10T00:00:00Z",
  });
  expect(remotive?.externalId).toBe("2086540");
  expect(remotive?.title).toBe("Inside Sales Contractor");
  expect(remotive?.source).toBe("REMOTIVE");
  expect(remotive?.applicationUrl).toContain("remotive.com");
  expect(remotive?.employmentType).toBe("CONTRACT");
  expect(normalizeRemotiveJob({ id: "x" })).toBeNull();
  expect(normalizeArbeitnowJob({ slug: "s", title: "t", company_name: "c", url: "https://a.b/j" })?.externalId).toBe("s");
});

test("job sync dedupes listings and expires stale provider records", () => {
  const sync = read("src/lib/job-sync.ts");

  expect(sync).toContain("source_externalId");
  expect(sync).toContain("dedupeKey");
  expect(sync).toContain('status: "EXPIRED"');
  expect(sync).toContain("lastVerifiedAt");
});

test("job matching pages render descriptions as text and link to real modules", () => {
  const listPage = read("src/app/dashboard/jobs/page.tsx");
  const detailPage = read("src/app/dashboard/jobs/[id]/page.tsx");
  const sidebar = read("src/components/dashboard/sidebar.tsx");

  expect(listPage).not.toContain("dangerouslySetInnerHTML");
  expect(detailPage).not.toContain("dangerouslySetInnerHTML");
  expect(detailPage).toContain("whitespace-pre-wrap");
  expect(detailPage).toContain("/dashboard/skills");
  expect(detailPage).toContain("/dashboard/roadmap");
  expect(detailPage).toContain("/dashboard/resume");
  expect(detailPage).toContain("rel=\"noopener noreferrer\"");
  expect(sidebar).toContain("/dashboard/jobs");
});

test("job matching migration is additive and models match the schema", () => {
  const migration = read("prisma/migrations/20261212120000_job_matching_core/migration.sql");
  const schema = read("prisma/schema.prisma");

  expect(migration).toContain('CREATE TABLE "JobListing"');
  expect(migration).toContain('CREATE TABLE "OpportunityApplication"');
  expect(migration).toContain('"JobListing_source_externalId_key"');
  expect(migration).toContain('"OpportunityApplication_studentProfileId_jobListingId_key"');
  expect(migration).not.toMatch(/^\s*(DROP|UPDATE|DELETE|INSERT)\b/im);
  expect(schema).toContain("model JobListing {");
  expect(schema).toContain("model OpportunityApplication {");
  expect(schema).toContain("opportunityApplications OpportunityApplication[]");
});

test("career action center surfaces job follow-ups without a second tracker", () => {
  const actionCenter = read("src/lib/action-center.ts");

  expect(actionCenter).toContain('"JOB"');
  expect(actionCenter).toContain("prisma.opportunityApplication.findMany");
  expect(actionCenter).toContain("JOB:${application.id}");
  expect(actionCenter).toContain("/dashboard/jobs");
  // JOB actions must remain visible; only the legacy APPLICATION category stays hidden.
  expect(actionCenter).toContain('notIn: ["APPLICATION"]');
  expect(actionCenter).not.toContain('notIn: ["JOB", "APPLICATION"]');
});

test("personal data export includes portfolio projects and job applications", () => {
  const dataExport = read("src/lib/data-export.ts");
  const pdfReport = read("src/lib/pdf-report.ts");

  expect(dataExport).toContain("portfolioProjects: ExportSection<unknown[]>");
  expect(dataExport).toContain("opportunityApplications: ExportSection<unknown[]>");
  expect(dataExport).toContain("prisma.portfolioProject.findMany");
  expect(dataExport).toContain("prisma.opportunityApplication.findMany");
  expect(pdfReport).toContain("Portfolio projects and job applications");
  expect(pdfReport).toContain("data.opportunityApplications");
});
