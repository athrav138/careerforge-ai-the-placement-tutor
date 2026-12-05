import { expect, test } from "@playwright/test";
import {
  existingTaskKeys,
  formatResourceLine,
  rankResources,
  taskKeyFor,
  topoOrderGaps,
  type PlannedGap,
  type PrerequisiteEdge,
  type ResourceMeta,
} from "../../src/lib/roadmap-planning";

const gap = (skillName: string, skillId: string, priority: PlannedGap["priority"] = "MEDIUM"): PlannedGap => ({
  skillName,
  skillId,
  source: "CAREER_GAP",
  priority,
});

test("prerequisites are emitted before their dependents", () => {
  const gaps = [gap("react", "s-react", "HIGH"), gap("javascript", "s-js", "LOW")];
  const edges: PrerequisiteEdge[] = [{ dependentId: "s-react", prerequisiteId: "s-js" }];
  const ordered = topoOrderGaps(gaps, edges);
  expect(ordered.map((g) => g.skillId)).toEqual(["s-js", "s-react"]);
});

test("priority decides order when no prerequisite relation exists", () => {
  const gaps = [gap("css", "s-css", "LOW"), gap("sql", "s-sql", "CRITICAL")];
  const ordered = topoOrderGaps(gaps, []);
  expect(ordered.map((g) => g.skillId)).toEqual(["s-sql", "s-css"]);
});

test("cycles do not loop and still emit every gap exactly once", () => {
  const gaps = [gap("a", "s-a"), gap("b", "s-b"), gap("c", "s-c", "HIGH")];
  const edges: PrerequisiteEdge[] = [
    { dependentId: "s-a", prerequisiteId: "s-b" },
    { dependentId: "s-b", prerequisiteId: "s-a" },
  ];
  const ordered = topoOrderGaps(gaps, edges);
  expect(ordered).toHaveLength(3);
  expect(new Set(ordered.map((g) => g.skillId)).size).toBe(3);
  // acyclic skill still sorts first by priority
  expect(ordered[0].skillId).toBe("s-c");
});

test("shared prerequisites produce no duplicate tasks", () => {
  const gaps = [gap("react", "s-react"), gap("nextjs", "s-next"), gap("javascript", "s-js")];
  const edges: PrerequisiteEdge[] = [
    { dependentId: "s-react", prerequisiteId: "s-js" },
    { dependentId: "s-next", prerequisiteId: "s-js" },
  ];
  const ordered = topoOrderGaps(gaps, edges);
  expect(ordered.filter((g) => g.skillId === "s-js")).toHaveLength(1);
  expect(ordered[0].skillId).toBe("s-js");
});

test("edges outside the gap set are ignored safely", () => {
  const gaps = [gap("react", "s-react")];
  const edges: PrerequisiteEdge[] = [
    { dependentId: "s-react", prerequisiteId: "s-js" }, // prerequisite not a gap
    { dependentId: "s-unknown", prerequisiteId: "s-react" }, // dependent not a gap
  ];
  const ordered = topoOrderGaps(gaps, edges);
  expect(ordered.map((g) => g.skillId)).toEqual(["s-react"]);
});

test("gaps without skillId still emit in deterministic priority order", () => {
  const gaps: PlannedGap[] = [
    { skillName: "excel", source: "RESUME_GAP", priority: "LOW" },
    { skillName: "python", source: "CAREER_GAP", priority: "CRITICAL" },
  ];
  const ordered = topoOrderGaps(gaps, []);
  expect(ordered.map((g) => g.skillName)).toEqual(["python", "excel"]);
});

test("identical input produces identical ordering (determinism)", () => {
  const gaps = [
    gap("react", "s-react", "HIGH"),
    gap("typescript", "s-ts", "HIGH"),
    gap("javascript", "s-js", "MEDIUM"),
    gap("sql", "s-sql", "LOW"),
  ];
  const edges: PrerequisiteEdge[] = [
    { dependentId: "s-react", prerequisiteId: "s-js" },
    { dependentId: "s-ts", prerequisiteId: "s-js" },
  ];
  const a = topoOrderGaps(gaps, edges).map((g) => g.skillId);
  const b = topoOrderGaps([...gaps].reverse(), [...edges].reverse()).map((g) => g.skillId);
  expect(a).toEqual(b);
});

const resource = (overrides: Partial<ResourceMeta>): ResourceMeta => ({
  title: "Resource",
  url: "https://example.com",
  ...overrides,
});

test("verified resources rank before unverified; free is a tiebreak only", () => {
  const ranked = rankResources([
    resource({ title: "Blog post", type: "ARTICLE", isFree: true }),
    resource({ title: "Official docs", type: "DOCUMENTATION", verificationStatus: "VERIFIED_EXTERNAL" }),
    resource({ title: "Free course", type: "COURSE", isFree: true, verificationStatus: "VERIFIED" }),
  ]);
  expect(ranked[0].title).toBe("Free course");
  expect(ranked[1].title).toBe("Official docs");
  expect(ranked[2].title).toBe("Blog post");
});

test("resource line only claims free when metadata says isFree", () => {
  const paid = formatResourceLine(resource({ title: "Paid course", provider: "Udemy", type: "COURSE", isFree: false }));
  expect(paid).not.toContain("free");
  expect(paid).toContain("https://example.com");
  const free = formatResourceLine(resource({ title: "Docs", isFree: true }));
  expect(free).toContain("free");
});

test("empty resource list formats to no lines", () => {
  expect([].map(formatResourceLine)).toEqual([]);
});

test("task dedupe keys match on skillId+category and fall back to title", () => {
  const existing = existingTaskKeys([
    { title: "Learn the fundamentals: Python", category: "SKILL", skillId: "s-py" },
    { title: "Legacy task", category: "PRACTICE", skillId: null },
  ]);
  expect(taskKeyFor("s-py", "SKILL", "Different wording").some((k) => existing.has(k))).toBe(true);
  expect(taskKeyFor(undefined, "SKILL", "legacy task").some((k) => existing.has(k))).toBe(true);
  expect(taskKeyFor("s-other", "SKILL", "Brand new").some((k) => existing.has(k))).toBe(false);
});
