import { expect, test } from "@playwright/test";
import { rankCareerRoles } from "@/lib/career-role-matching";

test("ranks roles by declared skill coverage and explains evidence without changing the score", () => {
  const recommendations = rankCareerRoles([
    { id: "frontend", title: "Frontend Developer", requiredSkills: ["TypeScript", "React", "CSS"] },
    { id: "data", title: "Data Analyst", requiredSkills: ["SQL", "Python", "Power BI", "Statistics"] },
    { id: "backend", title: "Backend Developer", requiredSkills: ["Node.js", "TypeScript"] },
  ], { declaredSkills: [" react ", "TYPESCRIPT", "node.js"], assessedSkills: [{ name: "TypeScript", score: 82 }], portfolioSkills: ["ReactJS"], resumeSkills: [] });

  expect(recommendations).toEqual([
    expect.objectContaining({ roleId: "backend", role: "Backend Developer", matchScore: 100, explanation: "2 of 2 listed skills are declared; 1 has assessment, portfolio, or resume evidence.", supportedSkills: ["TypeScript"], declaredUnverifiedSkills: ["Node.js"] }),
    expect.objectContaining({ roleId: "frontend", role: "Frontend Developer", matchScore: 67, supportedSkills: ["TypeScript", "React"], assessmentEvidence: [{ skill: "TypeScript", score: 82 }], portfolioEvidence: ["React"] }),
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

  expect(recommendation).toMatchObject({
    matchScore: 0,
    portfolioEvidence: ["SQL"],
    missingSkills: ["Python"],
    nextActions: [{ skill: "Python", action: "Learn Python", href: "/dashboard/roadmap" }],
  });
});
