import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const routePath = join(
  process.cwd(),
  "src",
  "app",
  "api",
  "github",
  "skills",
  "route.ts",
);

const routeSource = readFileSync(routePath, "utf8");

test.describe("GitHub skills API ownership and provenance contract", () => {
  test("requires an authenticated student profile and scopes evidence through its connection", () => {
    expect(routeSource).toContain("getCurrentUser()");
    expect(routeSource).toContain("!user || !user.studentProfileId");
    expect(routeSource).toContain("where: { studentProfileId: user.studentProfileId }");
    expect(routeSource).toContain("skillEvidence:");
    expect(routeSource).not.toContain("request.nextUrl.searchParams");
  });

  test("returns provenance fields only when the schema supports them and reports that capability", () => {
    expect(routeSource).toContain("...(caps.skillProvenance ? {");
    expect(routeSource).toContain("evidenceTypes: true");
    expect(routeSource).toContain("evidenceDetails: true");
    expect(routeSource).toContain("verificationStatus: true");
    expect(routeSource).toContain("evidenceProvenanceSupported: caps.skillProvenance");
  });

  test("labels GitHub evidence with its stored verification status rather than asserting independent verification", () => {
    expect(routeSource).toContain("verificationStatus: evidence.verificationStatus");
    expect(routeSource).not.toContain("verificationStatus: \"VERIFIED\"");
    expect(routeSource).not.toContain("verified: true");
  });
});
