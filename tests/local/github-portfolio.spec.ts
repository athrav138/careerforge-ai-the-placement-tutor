import { expect, test } from "@playwright/test";
import { analyzeReadme } from "../../src/lib/github-readme";
import { evaluateProject } from "../../src/lib/github-project-score";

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
    expect(result.score).toBeGreaterThanOrEqual(75);
    expect(result.grade).toBe("STRONG");
    expect(result.isFork).toBe(false);
    expect(result.reasons.length).toBeGreaterThan(0);
  });

  test("penalizes forks and labels them", () => {
    const forked = evaluateProject({ ...base, isFork: true, stars: 0, forks: 0 });
    const original = evaluateProject({ ...base, stars: 0, forks: 0 });
    expect(forked.score).toBeLessThan(original.score);
    expect(forked.isFork).toBe(true);
    expect(forked.reasons.some((r) => r.includes("Fork"))).toBe(true);
    expect(forked.improvements.some((i) => i.includes("contributions"))).toBe(true);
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

  test("does not reward stars alone without substance", () => {
    const hyped = evaluateProject({
      ...base, hasReadme: false, readmeLength: null, hasLicense: false,
      description: null, topics: [], pushedAt: null, homepageUrl: null,
      stars: 500, forks: 200, isFork: true,
    });
    const solid = evaluateProject(base);
    expect(solid.score).toBeGreaterThan(hyped.score);
  });
});
