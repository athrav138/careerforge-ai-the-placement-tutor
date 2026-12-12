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

test("inferred evidence is provenance-only and never scored or counted as coverage", () => {
  const [recommendation] = rankCareerRoles([
    { id: "role", title: "Role", requiredSkills: ["Python", "Go"] },
  ], {
    declaredSkills: [], assessedSkills: [], portfolioSkills: [], resumeSkills: [],
    evidence: [
      { name: "Python", source: "INFERRED", score: 25 },
      { name: "Go", source: "ASSESSMENT", score: 90 },
    ],
  });

  expect(recommendation.inferredSkills).toEqual(["Python"]);
  expect(recommendation.unknownSkills).toEqual(["Python"]);
  expect(recommendation.supportedSkills).toEqual(["Go"]);
  expect(recommendation.evidenceMatchScore).toBe(90);
  expect(recommendation.evidenceCoverage).toBe(50);
  expect(recommendation.substantiatedCoverage).toBe(50);
  // The inferred signal remains visible in provenance.
  expect(recommendation.evidenceSources).toEqual(
    expect.arrayContaining([expect.objectContaining({ skill: "Python", source: "INFERRED" })]),
  );
});

test("coverage metrics distinguish declared, assessed, demonstrated, and substantiated evidence", () => {
  const [recommendation] = rankCareerRoles([
    { id: "role", title: "Role", requiredSkills: ["Python", "Go", "Rust", "Java"] },
  ], {
    declaredSkills: ["Python"], assessedSkills: [{ name: "Go", score: 80 }],
    portfolioSkills: ["Rust"], resumeSkills: ["Java"],
  });

  expect(recommendation.evidenceCoverage).toBe(100);
  expect(recommendation.substantiatedCoverage).toBe(50); // Go assessed + Rust project
  expect(recommendation.assessedCoverage).toBe(25);
  expect(recommendation.demonstratedCoverage).toBe(25);
  expect(recommendation.declaredCoverage).toBe(50); // Python declared + Java resume
});

test("rankBy coverage and substantiated reorder recommendations without changing scores", () => {
  const roles = [
    { id: "narrow", title: "Narrow Role", requiredSkills: ["Python", "Go", "Rust", "Java"] },
    { id: "broad", title: "Broad Role", requiredSkills: ["Python"] },
  ];
  const evidence = {
    declaredSkills: ["Python"], assessedSkills: [{ name: "Go", score: 95 }],
    portfolioSkills: [], resumeSkills: [],
  };
  // Narrow: Python declared (30) + Go assessed (95) -> score 63, coverage 50%.
  // Broad: Python declared only -> score 30, coverage 100%.
  const byMatch = rankCareerRoles(roles, evidence, { rankBy: "match" });
  const byCoverage = rankCareerRoles(roles, evidence, { rankBy: "coverage" });
  expect(byMatch[0].roleId).toBe("narrow");
  expect(byCoverage[0].roleId).toBe("broad");
  expect(byMatch[0].evidenceMatchScore).toBe(byCoverage.find((r) => r.roleId === "narrow")!.evidenceMatchScore);
});

test("stale flags mark aged evidence without removing it from scores", () => {
  const now = new Date("2026-12-12T00:00:00Z");
  const [recommendation] = rankCareerRoles([
    { id: "role", title: "Role", requiredSkills: ["Python"] },
  ], {
    declaredSkills: [], assessedSkills: [], portfolioSkills: [], resumeSkills: [],
    evidence: [{ name: "Python", source: "ASSESSMENT", score: 88, observedAt: "2024-01-01T00:00:00Z" }],
  }, { now });

  expect(recommendation.evidenceMatchScore).toBe(88);
  expect(recommendation.evidenceSources[0].stale).toBe(true);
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
