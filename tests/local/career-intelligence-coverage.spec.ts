import { expect, test } from "@playwright/test";
import { canonicalizeSkillKey, extractSkillsFromText } from "@/lib/skill-normalization";
import { normalizeRemotiveJob, normalizeArbeitnowJob } from "@/lib/job-provider-fields";
import { computeJobMatch } from "@/lib/job-matching";

test.describe("Skill alias normalization and extraction", () => {
  test("canonicalizeSkillKey resolves common technical aliases and synonyms", () => {
    expect(canonicalizeSkillKey("JS")).toBe("javascript");
    expect(canonicalizeSkillKey("ts")).toBe("typescript");
    expect(canonicalizeSkillKey("py")).toBe("python");
    expect(canonicalizeSkillKey("Postgres")).toBe("postgresql");
    expect(canonicalizeSkillKey("DSA")).toBe("data structures");
    expect(canonicalizeSkillKey("Data Structures and Algorithms")).toBe("data structures");
    expect(canonicalizeSkillKey("k8s")).toBe("kubernetes");
    expect(canonicalizeSkillKey("ReactJS")).toBe("react");
  });

  test("extractSkillsFromText extracts Python, SQL, and Data Structures from job descriptions without inventing absent skills", () => {
    const extracted = extractSkillsFromText(
      "Backend Intern: Strong foundation in Python, SQL, PostgreSQL, and Data Structures. Docker is a plus.",
    );
    expect(extracted).toEqual(["Python", "SQL", "PostgreSQL", "Data Structures", "Docker"]);
    expect(extractSkillsFromText("Customer support representative for retail operations.")).toEqual([]);
  });
});

test.describe("Job provider normalization and alias-aware matching", () => {
  test("normalizeRemotiveJob keeps inferred description skills in preferredSkills when tags are empty", () => {
    const job = normalizeRemotiveJob({
      id: 101,
      title: "Junior Python & SQL Developer",
      company_name: "Acme",
      url: "https://example.com/jobs/101",
      tags: [],
      description: "<p>Looking for Python, SQL, and Data Structures experience.</p>",
    });
    expect(job?.requiredSkills).toEqual([]);
    expect(job?.preferredSkills).toEqual(["Python", "SQL", "Data Structures"]);
  });

  test("normalizeArbeitnowJob puts additional description skills into preferredSkills without duplicating tags", () => {
    const job = normalizeArbeitnowJob({
      slug: "backend-eng-1",
      title: "Backend Engineer",
      company_name: "BetaCorp",
      url: "https://example.com/jobs/backend-eng-1",
      tags: ["Python", "SQL"],
      description: "<p>Work with Python, SQL, PostgreSQL, and Docker.</p>",
    });
    expect(job?.requiredSkills).toEqual(["Python", "SQL"]);
    expect(job?.preferredSkills).toEqual(["PostgreSQL", "Docker"]);
  });

  test("computeJobMatch matches student assessed/portfolio/resume skills across aliases", () => {
    const result = computeJobMatch(
      { requiredSkills: ["Python", "SQL", "DSA"], preferredSkills: ["Postgres", "JS"] },
      {
        declaredSkills: [{ name: "Python", assessed: true, measuredScore: 85 }],
        resumeSkills: ["SQL", "PostgreSQL"],
        portfolioSkills: ["Data Structures", "JavaScript"],
        targetRole: "Backend Developer",
      },
    );
    // All five skills match, but resume mentions (SQL, Postgres) are unverified:
    // evidence share = 3/5 assessed-or-project-backed -> 0.6*100 + 0.15*100 + 0.25*60 = 90.
    expect(result.matchPercentage).toBe(90);
    expect(result.missingRequired).toEqual([]);
    expect(result.missingPreferred).toEqual([]);
    expect(result.evidenceBacked).toEqual(["Python", "DSA", "JS"]);
    expect(result.declaredUnverified).toEqual(["SQL", "Postgres"]);
  });

  test("extractSkillsFromText avoids false positives for prose words like digital, next, and javascript-vs-java", () => {
    expect(extractSkillsFromText("Digital marketing and next-generation JavaScript workflows.")).toEqual(["JavaScript"]);
  });

  test("computeJobMatch returns null matchPercentage when listing has no skills", () => {
    const result = computeJobMatch(
      { requiredSkills: [], preferredSkills: [] },
      {
        declaredSkills: [{ name: "Python", assessed: true, measuredScore: 90 }],
        resumeSkills: [],
        portfolioSkills: [],
        targetRole: null,
      },
    );
    expect(result.matchPercentage).toBeNull();
  });

  test("computeJobMatch deduplicates alias-equivalent required skills so scores are not inflated", () => {
    const result = computeJobMatch(
      { requiredSkills: ["JS", "JavaScript", "Python"], preferredSkills: [] },
      {
        declaredSkills: [{ name: "JavaScript", assessed: true, measuredScore: 80 }],
        resumeSkills: [],
        portfolioSkills: [],
        targetRole: null,
      },
    );
    expect(result.matchedRequired).toEqual(["JS"]);
    expect(result.missingRequired).toEqual(["Python"]);
  });
});
