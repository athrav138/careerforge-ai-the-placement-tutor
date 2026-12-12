import { expect, test } from "@playwright/test";
import { rankCareerRoles } from "@/lib/career-role-matching";

test("ranks roles by evidence match score and coverage with per-source provenance", () => {
  const recommendations = rankCareerRoles([
    { id: "frontend", title: "Frontend Developer", requiredSkills: ["TypeScript", "React", "CSS"] },
    { id: "data", title: "Data Analyst", requiredSkills: ["SQL", "Python", "Power BI", "Statistics"] },
    { id: "backend", title: "Backend Developer", requiredSkills: ["Node.js", "TypeScript"] },
  ], { declaredSkills: [" react ", "TYPESCRIPT", "node.js"], assessedSkills: [{ name: "TypeScript", score: 82 }], portfolioSkills: ["ReactJS"], resumeSkills: [] });

  // Frontend: TypeScript assessed 82 + React demonstrated via portfolio (ReactJS
  // canonicalizes to react) -> observed 2/3 skills, score (82+80)/2 = 81.
  // Backend: TypeScript assessed 82 + Node.js declared-only (30) -> score 56,
  // full coverage. Frontend ranks first on match score.
  expect(recommendations).toEqual([
    expect.objectContaining({
      roleId: "frontend",
      role: "Frontend Developer",
      matchScore: 81,
      evidenceMatchScore: 81,
      evidenceCoverage: 67,
      supportedSkills: ["TypeScript", "React"],
      missingSkills: ["CSS"],
      declaredUnverifiedSkills: [],
      assessmentEvidence: [{ skill: "TypeScript", score: 82 }],
      portfolioEvidence: ["React"],
    }),
    expect.objectContaining({
      roleId: "backend",
      role: "Backend Developer",
      matchScore: 56,
      evidenceMatchScore: 56,
      evidenceCoverage: 100,
      supportedSkills: ["Node.js", "TypeScript"],
      missingSkills: [],
      declaredUnverifiedSkills: ["Node.js"],
      assessmentEvidence: [{ skill: "TypeScript", score: 82 }],
    }),
  ]);
});

test("excludes the current target and does not invent a recommendation without skill overlap", () => {
  const roles = [
    { id: "target", title: "Current Role", requiredSkills: ["Python"] },
    { id: "other", title: "Other Role", requiredSkills: ["Rust"] },
  ];

  expect(rankCareerRoles(roles, ["Python"], { excludeRoleId: "target" })).toEqual([]);
  expect(rankCareerRoles(roles, [])).toEqual([]);
});

test("includes evidence-only role alignment and recommends work for skills with no evidence", () => {
  const [recommendation] = rankCareerRoles([
    { id: "data", title: "Data Analyst", requiredSkills: ["SQL", "Python", "Python3"] },
  ], { declaredSkills: [], assessedSkills: [], portfolioSkills: ["SQL"], resumeSkills: [] });

  // Python3 canonicalizes to python, so the role has two unique requirements;
  // only SQL has project evidence (credit 80, coverage 1/2).
  expect(recommendation).toMatchObject({
    matchScore: 80,
    evidenceMatchScore: 80,
    evidenceCoverage: 50,
    portfolioEvidence: ["SQL"],
    missingSkills: ["Python"],
    unknownSkills: ["Python"],
    nextActions: [{ skill: "Python", action: "Build evidence for Python", href: "/dashboard/roadmap" }],
  });
});
