import { test, expect } from "@playwright/test";
import { buildSkillImprovementHistory } from "@/lib/skill-improvement-history";

test.describe("buildSkillImprovementHistory", () => {
  test("returns unavailable when there are no historical records", () => {
    const res = buildSkillImprovementHistory([]);
    expect(res.skillImprovementHistoryAvailable).toBe(false);
    expect(res.skillImprovementTrends).toEqual([]);
  });

  test("returns unavailable when there is only one historical measurement", () => {
    const res = buildSkillImprovementHistory([
      {
        id: "a1",
        createdAt: "2026-10-01T10:00:00Z",
        missingSkills: ["TypeScript"],
        evidenceSnapshot: { demonstratedSkills: ["React"] },
      },
    ]);
    expect(res.skillImprovementHistoryAvailable).toBe(false);
    expect(res.skillImprovementTrends).toEqual([]);
  });

  test("detects improving, declining, and stable skill evidence across two snapshots", () => {
    const res = buildSkillImprovementHistory([
      {
        id: "a1",
        createdAt: "2026-10-01T10:00:00Z",
        missingSkills: ["TypeScript"],
        evidenceSnapshot: { assessedSkills: ["SQL"], demonstratedSkills: ["React"] },
      },
      {
        id: "a2",
        createdAt: "2026-10-15T10:00:00Z",
        missingSkills: ["SQL"],
        evidenceSnapshot: { demonstratedSkills: ["TypeScript", "React"] },
      },
    ]);

    expect(res.skillImprovementHistoryAvailable).toBe(true);
    const bySkill = new Map(res.skillImprovementTrends.map((t) => [t.skillName, t]));

    expect(bySkill.get("TypeScript")?.direction).toBe("IMPROVING");
    expect(bySkill.get("TypeScript")?.previousState).toBe("MISSING");
    expect(bySkill.get("TypeScript")?.currentState).toBe("DEMONSTRATED");
    expect(bySkill.get("TypeScript")?.delta).toBe(3);

    expect(bySkill.get("SQL")?.direction).toBe("DECLINING");
    expect(bySkill.get("SQL")?.previousState).toBe("ASSESSED");
    expect(bySkill.get("SQL")?.currentState).toBe("MISSING");
    expect(bySkill.get("SQL")?.delta).toBe(-2);

    expect(bySkill.get("React")?.direction).toBe("STABLE");
    expect(bySkill.get("React")?.delta).toBe(0);
  });

  test("deduplicates duplicate analysisId records and ignores invalid timestamps", () => {
    const res = buildSkillImprovementHistory([
      {
        id: "a1",
        createdAt: "2026-10-01T10:00:00Z",
        missingSkills: ["Docker"],
        evidenceSnapshot: {},
      },
      {
        id: "a1",
        createdAt: "2026-10-01T10:00:00Z",
        missingSkills: [],
        evidenceSnapshot: { demonstratedSkills: ["Docker"] },
      },
      {
        id: "invalid-date",
        createdAt: "not-a-date",
        missingSkills: [],
        evidenceSnapshot: { demonstratedSkills: ["Docker"] },
      },
    ]);

    expect(res.skillImprovementHistoryAvailable).toBe(false);
    expect(res.skillImprovementTrends).toEqual([]);
  });

  test("tracks multiple historical periods chronologically even when input is unsorted", () => {
    const res = buildSkillImprovementHistory([
      {
        id: "a3",
        createdAt: "2026-11-01T10:00:00Z",
        missingSkills: [],
        evidenceSnapshot: { assessedSkills: ["Node.js"], demonstratedSkills: ["Node.js"] },
      },
      {
        id: "a1",
        createdAt: "2026-09-01T10:00:00Z",
        missingSkills: ["Node.js"],
        evidenceSnapshot: {},
      },
      {
        id: "a2",
        createdAt: "2026-10-01T10:00:00Z",
        missingSkills: [],
        evidenceSnapshot: { assessedSkills: ["Node.js"] },
      },
    ]);

    expect(res.skillImprovementHistoryAvailable).toBe(true);
    expect(res.skillImprovementTrends).toHaveLength(1);
    const nodeTrend = res.skillImprovementTrends[0];
    expect(nodeTrend.measurementCount).toBe(3);
    expect(nodeTrend.previousState).toBe("MISSING");
    expect(nodeTrend.currentState).toBe("ASSESSED_AND_DEMONSTRATED");
    expect(nodeTrend.delta).toBe(4);
    expect(nodeTrend.direction).toBe("IMPROVING");
    expect(nodeTrend.history.map((h) => h.analysisId)).toEqual(["a1", "a2", "a3"]);
  });
});
