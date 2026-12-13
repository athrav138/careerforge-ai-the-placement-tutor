import { expect, test } from "@playwright/test";
import {
  normalizeDuplicateNames,
  normalizeLinkedInProfileUrl,
  resolveLinkedInCanonicalSkill,
  validateLinkedInImportPayload,
} from "../../src/lib/linkedin-import-contract";

test.describe("LinkedIn manual import contract", () => {
  test("normalizes supported personal profile URLs", () => {
    expect(normalizeLinkedInProfileUrl("https://www.linkedin.com/in/student-name/"))
      .toBe("https://www.linkedin.com/in/student-name");
    expect(normalizeLinkedInProfileUrl("https://linkedin.com/in/student_name"))
      .toBe("https://www.linkedin.com/in/student_name");
  });

  test("rejects non-profile, unsafe, and malformed URLs", () => {
    for (const value of [
      "https://linkedin.com/company/example",
      "https://linkedin.com/feed/",
      "https://linkedin.com.evil.test/in/student",
      "https://evil.test/in/student",
      "https://www.linkedin.com/in/student?redirect=https://evil.test",
      "https://www.linkedin.com/in/student#fragment",
      "http://www.linkedin.com/in/student",
      "not a url",
    ]) expect(normalizeLinkedInProfileUrl(value)).toBeNull();
  });

  test("requires a personal profile URL and validates nested records and date order", () => {
    const missingUrl = validateLinkedInImportPayload({ headline: "Student" });
    expect(missingUrl.ok).toBe(false);
    if (!missingUrl.ok) expect(missingUrl.issues.some((issue) => issue.field === "profileUrl")).toBe(true);

    const invalid = validateLinkedInImportPayload({
      profileUrl: "https://linkedin.com/in/student",
      skills: [{ name: "TypeScript", proficiency: "MASTER" }],
      experience: [{ company: "Example", title: "Intern", startDate: "2025-10-01", endDate: "2025-01-01" }],
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.issues.some((issue) => issue.field.endsWith("proficiency"))).toBe(true);
      expect(invalid.issues.some((issue) => issue.message.includes("on or after"))).toBe(true);
    }
  });

  test("preserves supported experience details and allows current roles without an end date", () => {
    const result = validateLinkedInImportPayload({
      profileUrl: "https://linkedin.com/in/student",
      experience: [{ company: "Example", title: "Intern", employmentType: "INTERNSHIP", isCurrent: true, skillsUsed: ["TypeScript"] }],
      education: [{ institution: "College", degree: "BSc", field: "Computer Science", grade: "8.5", activities: "Coding club" }],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.experience?.[0]).toMatchObject({ company: "Example", isCurrent: true, employmentType: "INTERNSHIP", skillsUsed: ["TypeScript"] });
      expect(result.data.education?.[0]).toMatchObject({ institution: "College", grade: "8.5", activities: "Coding club" });
    }
  });

  test("identifies duplicate skills without inventing proficiency or endorsements", () => {
    const result = validateLinkedInImportPayload({
      profileUrl: "https://linkedin.com/in/student",
      skills: [{ name: "TypeScript" }, { name: " typescript " }],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      const deduplicated = normalizeDuplicateNames(result.data.skills ?? []);
      expect(deduplicated.items).toHaveLength(1);
      expect(deduplicated.skipped).toBe(1);
      expect(deduplicated.items[0]).toEqual({ name: "TypeScript" });
    }
  });

  test("prefers one normalized canonical name over an alias match", () => {
    const result = resolveLinkedInCanonicalSkill("  TYPESCRIPT ", [
      { id: "canonical", name: "TypeScript", aliases: [] },
      { id: "other", name: "Typed JS", aliases: ["typescript"] },
    ]);
    expect(result).toEqual({
      status: "MATCHED",
      match: "CANONICAL",
      skill: { id: "canonical", name: "TypeScript" },
    });
  });

  test("matches one alias after case and whitespace normalization", () => {
    expect(resolveLinkedInCanonicalSkill("  ts  ", [
      { id: "typescript", name: "TypeScript", aliases: [" TS "] },
    ])).toEqual({
      status: "MATCHED",
      match: "ALIAS",
      skill: { id: "typescript", name: "TypeScript" },
    });
    const normalizedNameResult = resolveLinkedInCanonicalSkill("Type  Script", [
      { id: "type-script", name: " Type Script ", aliases: [] },
    ]);
    expect(normalizedNameResult).toMatchObject({
      status: "MATCHED",
      match: "CANONICAL",
      skill: { id: "type-script" },
    });
  });

  test("marks duplicate canonical names and ambiguous aliases for review independent of result order", () => {
    const skills = [
      { id: "b", name: "JavaScript", aliases: ["JS"] },
      { id: "a", name: " javascript ", aliases: ["js"] },
    ];
    const nameResult = resolveLinkedInCanonicalSkill("JAVASCRIPT", skills);
    const aliasResult = resolveLinkedInCanonicalSkill(" Js ", skills);
    expect(nameResult.status).toBe("AMBIGUOUS");
    expect(aliasResult).toMatchObject({
      status: "AMBIGUOUS",
      candidates: [{ id: "a" }, { id: "b" }],
    });
    expect(resolveLinkedInCanonicalSkill(" Js ", [...skills].reverse())).toEqual(aliasResult);
  });

  test("leaves unknown skill names unmatched and repeated submissions are deduplicated", () => {
    expect(resolveLinkedInCanonicalSkill("Rust", [])).toEqual({ status: "UNMATCHED", candidates: [] });
    expect(normalizeDuplicateNames([{ name: "Rust" }, { name: " rust " }])).toEqual({
      items: [{ name: "Rust" }],
      skipped: 1,
    });
  });
});
