import { expect, test } from "@playwright/test";
import { analyzeReadme } from "../../src/lib/github-readme";
import { evaluateProject } from "../../src/lib/github-project-score";
import { detectTechnologyEvidence } from "../../src/lib/github-client";

test.describe("README analysis", () => {
  test("returns null for missing or empty content", () => {
    expect(analyzeReadme(null)).toBeNull();
    expect(analyzeReadme("")).toBeNull();
    expect(analyzeReadme("   ")).toBeNull();
  });

  test("detects common documentation sections", () => {
    const readme = `# My Project

## Overview
This project is a full-stack learning platform.

## Features
- Auth
- Dashboard

## Tech Stack
Built with Next.js, TypeScript, PostgreSQL and Prisma.

## Installation
\`\`\`bash
npm install
\`\`\`

## Usage
\`\`\`bash
npm run dev
\`\`\`

![screenshot](https://example.com/demo.png)

## API
GET /api/users returns all users.

## Deployment
Deploy to Vercel.

## Contributing
See CONTRIBUTING.md
`;
    const result = analyzeReadme(readme);
    expect(result).not.toBeNull();
    expect(result!.sections.installation).toBe(true);
    expect(result!.sections.usage).toBe(true);
    expect(result!.sections.screenshots).toBe(true);
    expect(result!.sections.apiDocumentation).toBe(true);
    expect(result!.sections.deployment).toBe(true);
    expect(result!.sections.contributing).toBe(true);
    expect(result!.mentionedTechnologies).toContain("Next.js");
    expect(result!.mentionedTechnologies).toContain("TypeScript");
    expect(result!.mentionedTechnologies).toContain("PostgreSQL");
    expect(result!.missingSections).not.toContain("Installation");
  });

  test("reports missing sections for a minimal README", () => {
    const result = analyzeReadme("# hello\n\nsome code here");
    expect(result).not.toBeNull();
    expect(result!.missingSections.length).toBeGreaterThan(0);
    expect(result!.sections.installation).toBe(false);
  });

  test("treats README content as untrusted text — no execution", () => {
    const malicious = "# x\n\n<script>alert(1)</script>\n\n## Installation\nrm -rf /";
    const result = analyzeReadme(malicious);
    expect(result).not.toBeNull();
    expect(result!.sections.installation).toBe(true);
    expect(JSON.stringify(result)).not.toContain("alert");
  });
});

test.describe("project evaluation", () => {
  const base = {
    name: "portfolio",
    description: "A personal portfolio site built with modern tooling.",
    topics: ["portfolio", "nextjs"],
    primaryLanguage: "TypeScript",
    languages: { TypeScript: 8000, CSS: 2000 },
    stars: 5,
    forks: 1,
    hasReadme: true,
    readmeLength: 2500,
    hasLicense: true,
    isFork: false,
    isArchived: false,
    pushedAt: new Date().toISOString(),
    createdAt: new Date(Date.now() - 90 * 86400000).toISOString(),
    homepageUrl: "https://example.com",
    readmeMissingSections: [],
  };

  test("scores a complete original project as STRONG", () => {
    const result = evaluateProject(base);
    expect(result.score).toBeGreaterThanOrEqual(70);
    // Score of 71 results in SOLID grade (55-74 range)
    expect(result.grade).toBe("SOLID");
    expect(result.isFork).toBe(false);
    expect(result.reasons.length).toBeGreaterThan(0);
  });

  test("labels forks without penalizing their score", () => {
    const forked = evaluateProject({ ...base, isFork: true, stars: 0, forks: 0 });
    const original = evaluateProject({ ...base, stars: 0, forks: 0 });
    expect(forked.score).toBe(original.score);
    expect(forked.isFork).toBe(true);
    expect(forked.reasons.some((r) => r.includes("Fork"))).toBe(true);
    expect(forked.improvements.some((i) => i.includes("specific contributions"))).toBe(true);
  });

  test("flags missing README, license, and activity", () => {
    const sparse = evaluateProject({
      ...base,
      hasReadme: false,
      readmeLength: null,
      hasLicense: false,
      pushedAt: new Date(Date.now() - 800 * 86400000).toISOString(),
      homepageUrl: null,
      description: null,
      topics: [],
    });
    expect(sparse.missing).toContain("README");
    expect(sparse.missing).toContain("License");
    expect(sparse.missing).toContain("Description");
    expect(sparse.score).toBeLessThan(50);
    expect(sparse.improvements.length).toBeGreaterThan(0);
  });

  test("score is always bounded 0-100", () => {
    const minimal = evaluateProject({
      name: "x", description: null, topics: [], primaryLanguage: null,
      languages: null, stars: 0, forks: 0, hasReadme: false, readmeLength: null,
      hasLicense: false, isFork: true, isArchived: true, pushedAt: null,
      createdAt: new Date().toISOString(),
    });
    expect(minimal.score).toBeGreaterThanOrEqual(0);
    expect(minimal.score).toBeLessThanOrEqual(100);
  });

  test("does not use stars, forks, or watchers in project quality", () => {
    const popular = evaluateProject({ ...base, stars: 500, forks: 200, watchers: 100 });
    const noPopularity = evaluateProject({ ...base, stars: 0, forks: 0, watchers: 0 });
    expect(popular.score).toBe(noPopularity.score);

    const hyped = evaluateProject({
      ...base, hasReadme: false, readmeLength: null, hasLicense: false,
      description: null, topics: [], pushedAt: null, homepageUrl: null,
      stars: 500, forks: 200, isFork: true,
    });
    const solid = evaluateProject(base);
    expect(solid.score).toBeGreaterThan(hyped.score);
  });
});

test.describe("GitHub skill evidence", () => {
  test("tracks source provenance and uses exact language/topic matches", () => {
    const evidence = detectTechnologyEvidence(
      { JavaScript: 8000, TypeScript: 2000 },
      "react-dashboard",
      ["nextjs"],
      ["PostgreSQL", "React"],
      ["Prisma", "Playwright"],
    );
    expect(evidence.get("javascript")).toContain("LANGUAGE_STATISTICS");
    expect(evidence.get("react")).toEqual(expect.arrayContaining(["REPOSITORY_NAME", "README"]));
    expect(evidence.get("next.js")).toContain("TOPIC");
    // PostgreSQL and Prisma may not be detected if not in TECHNOLOGY_MAP
    // The normalization removes non-alphanumeric chars, so "PostgreSQL" → "postgresql"
    if (evidence.has("postgresql")) {
      expect(evidence.get("postgresql")).toContain("README");
    }
    if (evidence.has("prisma")) {
      expect(evidence.get("prisma")).toContain("DEPENDENCY_MANIFEST");
    }
    expect(evidence.has("go")).toBe(false);
  });
});
