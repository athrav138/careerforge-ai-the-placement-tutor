import { expect, test } from "@playwright/test";
import { analyzeProfileQuality, type ProfileQualityInput } from "@/lib/profile-quality-analysis";

function baseInput(overrides: Partial<ProfileQualityInput> = {}): ProfileQualityInput {
  return {
    targetRole: "Software Engineer",
    targetCareerId: "role-1",
    profile: {
      headline: "Final-year student building full-stack projects",
      summary: "Computer engineering student focused on React, Node.js, and practical software projects.",
      careerGoal: "Software Engineer",
      degree: "B.Tech",
      branch: "Computer Engineering",
      graduationYear: 2026,
      preferredDomain: "Software",
      preferredJobType: "Full-time",
      programmingLanguages: "TypeScript, Python",
      frameworks: "React, Node.js",
      databases: "PostgreSQL",
      tools: "Git, Docker",
      certifications: null,
      projectsText: null,
      experienceText: null,
    },
    declaredSkills: [
      { id: "python", name: "Python", category: "Programming", declaredLevel: null, assessed: true, measuredScore: 82 },
      { id: "sql", name: "SQL", category: "Data", declaredLevel: null, assessed: false, measuredScore: null },
    ],
    roleSkills: [
      { skillId: "python", name: "Python", declared: true, assessed: true, measuredScore: 82, required: true, importance: "ESSENTIAL", mandatory: true, severity: "NONE", priority: "LOW" },
      { skillId: "kubernetes", name: "Kubernetes", declared: false, assessed: false, measuredScore: null, required: true, importance: "IMPORTANT", mandatory: false, severity: "UNVERIFIED", priority: "ASSESSMENT_NEEDED" },
    ],
    skillCoverage: { requiredSkillCount: 2, assessedRequiredSkillCount: 1, coveragePercentage: 50, highPriorityCount: 0 },
    evidenceSkills: { resume: [], linkedin: [], github: [], projects: [], assessed: ["Python"] },
    resume: null,
    linkedin: null,
    github: null,
    portfolio: null,
    portfolioCapabilities: { fields: false, projects: false, skills: false },
    completedProjects: [],
    careerAnalysis: null,
    ...overrides,
  };
}

test("profile quality separates assessed, declared, and missing role evidence", () => {
  const report = analyzeProfileQuality(baseInput());
  const skills = Object.fromEntries(report.skills.map((skill) => [skill.name, skill]));

  expect(report.categories.map((category) => category.key)).toEqual([
    "completeness",
    "presentation",
    "skills",
    "projects",
    "careerAlignment",
    "resumeConsistency",
    "linkedinConsistency",
  ]);
  expect(skills.Python?.evidenceState).toBe("ASSESSED");
  expect(skills.SQL?.evidenceState).toBe("UNVERIFIED");
  expect(skills.Kubernetes?.evidenceState).toBe("MISSING");
  expect(report.missingEvidence.join(" ")).toContain("Kubernetes");
  expect(report.categories.find((category) => category.key === "careerAlignment")?.issues.some((item) => item.detail.includes("does not prove"))).toBe(true);
});

test("missing resume and LinkedIn data are information gaps rather than weaknesses", () => {
  const report = analyzeProfileQuality(baseInput());
  const resume = report.categories.find((category) => category.key === "resumeConsistency");
  const linkedin = report.categories.find((category) => category.key === "linkedinConsistency");

  expect(resume?.status).toBe("MISSING_DATA");
  expect(linkedin?.status).toBe("MISSING_DATA");
  expect(resume?.issues[0]?.detail).toContain("evidence source");
  expect(report.recommendations.some((item) => item.id === "resume-missing")).toBe(true);
});

test("portfolio projects contribute editable evidence and project-quality scoring", () => {
  const report = analyzeProfileQuality(baseInput({
    portfolio: {
      available: true,
      headline: "Software engineering student",
      summary: "Builds practical web applications with TypeScript and React.",
      showcasedSkillIds: ["python"],
      projects: [{
        id: "project-1",
        title: "Placement tracker",
        description: "A full-stack application for tracking company-wise placement preparation tasks.",
        problemStatement: "Students needed one place to track applications and preparation tasks.",
        proposedSolution: "Built a dashboard with role filters, deadlines, and skill-based task views.",
        technologies: ["Next.js", "PostgreSQL"],
        skillsDemonstrated: ["TypeScript", "PostgreSQL"],
        outcomes: [],
        learningOutcomes: ["Improved schema design for application workflows."],
        contribution: "Designed the data model and implemented the dashboard.",
        status: "COMPLETED",
        featured: true,
        isPublic: true,
        repositoryUrl: null,
        demoUrl: null,
        completedAt: "2026-01-01T00:00:00.000Z",
      }],
    },
    portfolioCapabilities: { fields: true, projects: true, skills: true },
  }));

  expect(report.schema).toMatchObject({ portfolioAvailable: true, portfolioFieldsAvailable: true, portfolioProjectsAvailable: true });
  expect(report.editable.projects[0]?.id).toBe("project-1");
  expect(report.categories.find((category) => category.key === "projects")?.score).toBeGreaterThan(0);
});
