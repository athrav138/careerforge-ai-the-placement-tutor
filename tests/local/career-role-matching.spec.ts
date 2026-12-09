import { expect, test } from "@playwright/test";
import { rankCareerRoles } from "@/lib/career-role-matching";

test("ranks roles by declared skill coverage and gives a readable explanation", () => {
  const recommendations = rankCareerRoles([
    { id: "frontend", title: "Frontend Developer", requiredSkills: ["TypeScript", "React", "CSS"] },
    { id: "data", title: "Data Analyst", requiredSkills: ["SQL", "Python", "Power BI", "Statistics"] },
    { id: "backend", title: "Backend Developer", requiredSkills: ["Node.js", "TypeScript"] },
  ], [" react ", "TYPESCRIPT", "node.js"]);

  expect(recommendations).toEqual([
    { roleId: "backend", role: "Backend Developer", matchScore: 100, explanation: "Matches 2 of 2 listed role skills." },
    { roleId: "frontend", role: "Frontend Developer", matchScore: 67, explanation: "Matches 2 of 3 listed role skills." },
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
