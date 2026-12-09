import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { deflateRawSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import {
  analyzeResumeDetailed,
  buildPersistedResumeAnalysis,
  compareResumeVersions,
} from "@/lib/resume-analysis";
import { extractSafeDocxText } from "@/lib/safe-docx";

function readSource(relativePath: string): string {
  return readFileSync(path.resolve(process.cwd(), relativePath), "utf8");
}

function makeSimpleDocx(text: string): Buffer {
  const xml = `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`;
  const content = Buffer.from(xml, "utf8");
  const name = Buffer.from("word/document.xml", "utf8");
  const compressed = deflateRawSync(content);
  let crc = 0xffffffff;
  for (const byte of content) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
  }
  crc = (crc ^ 0xffffffff) >>> 0;
  const local = Buffer.alloc(30 + name.length);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(compressed.length, 18);
  local.writeUInt32LE(content.length, 22);
  local.writeUInt16LE(name.length, 26);
  name.copy(local, 30);
  const central = Buffer.alloc(46 + name.length);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0x0800, 8);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(compressed.length, 20);
  central.writeUInt32LE(content.length, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt32LE(0, 42);
  name.copy(central, 46);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(local.length + compressed.length, 16);
  return Buffer.concat([local, compressed, central, end]);
}

const SAMPLE_RESUME_TEXT = `
Atharva Demo
atharva.demo@example.com | +91 9876543210 | Pune, India
https://github.com/atharva-demo | https://linkedin.com/in/atharva-demo

PROFESSIONAL SUMMARY
Final-year Computer Science student focused on backend engineering with TypeScript, PostgreSQL, and Node.js.

EDUCATION
B.Tech in Computer Science, Demo Institute of Technology (2022-2026), CGPA: 8.7

TECHNICAL SKILLS
TypeScript, JavaScript, Node.js, PostgreSQL, Docker, Git, Python

PROJECTS
- CareerForge API: Built a REST API with TypeScript and PostgreSQL, reducing latency by 35% across 12 endpoints.
- StudySync: Designed and deployed a study scheduler using React and Node.js for 120 users.

INTERNSHIPS
- Software Engineering Intern: Implemented automated test suites and CI pipelines, improving reliability by 20%.
`;

const CANONICAL_SKILLS = [
  { id: "sk_ts", name: "TypeScript", category: "Language" },
  { id: "sk_js", name: "JavaScript", category: "Language" },
  { id: "sk_java", name: "Java", category: "Language" },
  { id: "sk_c", name: "C", category: "Language" },
  { id: "sk_node", name: "Node.js", category: "Runtime" },
  { id: "sk_pg", name: "PostgreSQL", category: "Database" },
  { id: "sk_react", name: "React", category: "Framework" },
  { id: "sk_docker", name: "Docker", category: "DevOps" },
  { id: "sk_k8s", name: "Kubernetes", category: "DevOps" },
];

test("detailed ATS engine extracts contact info, sections, canonical skills, and 6 diagnostic dimensions without false positives", () => {
  const analysis = analyzeResumeDetailed({
    extractedText: SAMPLE_RESUME_TEXT,
    targetRole: {
      id: "role_be",
      title: "Backend Engineer",
      domain: "Software Engineering",
      requiredSkills: ["TypeScript", "Node.js", "PostgreSQL", "Kubernetes"],
    },
    canonicalSkills: CANONICAL_SKILLS,
    studentContext: {
      declaredSkills: ["TypeScript", "Python"],
      assessedSkills: [{ name: "TypeScript", accuracy: 86, classification: "STRONG" }],
    },
    mode: "TARGET_ROLE",
  });

  expect(analysis.mode).toBe("TARGET_ROLE");
  expect(analysis.overallAtsScore).toBeGreaterThanOrEqual(75);
  expect(analysis.dimensions).toHaveLength(6);
  expect(analysis.dimensions.every((d) => d.available && typeof d.score === "number")).toBe(true);

  expect(analysis.contactInfo?.email).toBe("atharva.demo@example.com");
  expect(analysis.contactInfo?.githubUrl).toContain("github.com/atharva-demo");
  expect(analysis.contactInfo?.linkedinUrl).toContain("linkedin.com/in/atharva-demo");

  const detectedNames = analysis.skillsAnalysis.detectedSkills.map((s) => s.name);
  expect(detectedNames).toContain("TypeScript");
  expect(detectedNames).toContain("PostgreSQL");
  // Must NOT false-positive "C" inside "Computer Science" or "Java" inside "JavaScript"
  expect(detectedNames).not.toContain("C");
  expect(detectedNames).not.toContain("Java");

  const tsRecord = analysis.skillsAnalysis.detectedSkills.find((s) => s.name === "TypeScript");
  expect(tsRecord?.skillId).toBe("sk_ts");
  expect(tsRecord?.evidenceType).toBe("RESUME_MENTION");
  expect(tsRecord?.assessedInCareerForge).toBe(true);

  expect(analysis.roleMatch?.missingSkills).toEqual(["Kubernetes"]);
  expect(analysis.recommendations.some((rec) => rec.exampleImprovement.includes("["))).toBe(true);
});

test("general ATS mode evaluates resumes without a target role and without inventing role match percentages", () => {
  const persisted = buildPersistedResumeAnalysis(
    SAMPLE_RESUME_TEXT,
    [],
    CANONICAL_SKILLS.map((s) => s.name),
    "GENERAL",
  );
  expect(persisted.sectionScore).toBeGreaterThan(0);
  expect(persisted.atsScore).toBeGreaterThan(0);
  expect(persisted.matchedSkills).toEqual([]);
  expect(persisted.missingSkills).toEqual([]);
  expect(persisted.educationSummary).toContain("B.Tech");
  expect(persisted.projectSummary).toContain("CareerForge");

  const detailed = analyzeResumeDetailed({
    extractedText: SAMPLE_RESUME_TEXT,
    persistedAnalysis: persisted,
    targetRole: null,
    canonicalSkills: CANONICAL_SKILLS,
    mode: "GENERAL",
  });
  expect(detailed.mode).toBe("GENERAL");
  expect(detailed.roleMatch).toBeNull();
});

test("legacy textless ResumeAnalysis rows degrade honestly without fabricating text-derived dimension scores", () => {
  const detailed = analyzeResumeDetailed({
    extractedText: null,
    persistedAnalysis: {
      atsScore: 72,
      sectionScore: null,
      matchedSkills: ["TypeScript"],
      missingSkills: ["Docker"],
      detectedSkills: ["TypeScript"],
      keywords: ["TypeScript"],
      recommendations: ["Add Docker experience"],
    },
    targetRole: {
      id: "role_1",
      title: "Backend Engineer",
      requiredSkills: ["TypeScript", "Docker"],
    },
    canonicalSkills: CANONICAL_SKILLS,
  });

  expect(detailed.overallAtsScore).toBe(72);
  expect(detailed.textAvailableForInspection).toBe(false);
  expect(detailed.contactInfo).toBeNull();
  expect(detailed.dimensions.find((d) => d.key === "contentQuality")?.available).toBe(false);
  expect(detailed.dimensions.find((d) => d.key === "contentQuality")?.score).toBeNull();
});

test("compareResumeVersions computes score delta, added skills, and warns on role/mode changes", () => {
  const prev = analyzeResumeDetailed({
    extractedText: "EDUCATION\nB.Tech\nSKILLS\nTypeScript",
    canonicalSkills: CANONICAL_SKILLS,
    mode: "GENERAL",
  });
  const curr = analyzeResumeDetailed({
    extractedText: SAMPLE_RESUME_TEXT,
    targetRole: {
      id: "role_be",
      title: "Backend Engineer",
      requiredSkills: ["TypeScript", "Node.js", "PostgreSQL"],
    },
    canonicalSkills: CANONICAL_SKILLS,
    mode: "TARGET_ROLE",
  });

  const diff = compareResumeVersions({
    previous: { id: "r1", fileName: "v1.pdf", targetCareerTitle: null, analysis: prev },
    current: { id: "r2", fileName: "v2.pdf", targetCareerTitle: "Backend Engineer", analysis: curr },
  });

  expect(diff.comparableRubric).toBe(false);
  expect(diff.comparisonNotes.length).toBeGreaterThan(0);
  expect(diff.addedSkills).toContain("PostgreSQL");
  expect(diff.addedSections).toContain("Projects");
});

test("DOCX worker resolves mammoth reliably even when process.cwd() differs from the app root", async () => {
  const originalCwd = process.cwd();
  try {
    process.chdir(os.tmpdir());
    const text = await extractSafeDocxText(makeSimpleDocx("CWD independent DOCX worker test"));
    expect(text).toContain("CWD independent DOCX worker test");
  } finally {
    process.chdir(originalCwd);
  }
});

test("Resume API routes enforce authentication, ownership scoping, private headers, and legacy schema compatibility", () => {
  const resumeRoutes = [
    "src/app/api/resume/route.ts",
    "src/app/api/resume/upload/route.ts",
    "src/app/api/resume/[id]/route.ts",
    "src/app/api/resume/[id]/analysis/route.ts",
    "src/app/api/resume/[id]/analyze/route.ts",
    "src/app/api/resume/[id]/download/route.ts",
  ];

  for (const routePath of resumeRoutes) {
    const content = readSource(routePath);
    expect(content, `${routePath} must authenticate via getCurrentUser`).toContain("getCurrentUser()");
    expect(content, `${routePath} must scope by user.studentProfileId`).toContain("user.studentProfileId");
    expect(content, `${routePath} must set private no-store cache header`).toContain("private, no-store");
    expect(content, `${routePath} must not use implicit targetCareer: true`).not.toContain("targetCareer: true");
    expect(content, `${routePath} must not use implicit analysis: true`).not.toContain("analysis: true");
    expect(content, `${routePath} must not mutate StudentSkill`).not.toContain("studentSkill.update");
    expect(content, `${routePath} must not mutate StudentSkill`).not.toContain("studentSkill.upsert");
  }

  const analyzeRoute = readSource("src/app/api/resume/[id]/analyze/route.ts");
  expect(analyzeRoute).toContain("select: RESUME_ANALYSIS_SELECT");

  const detailRoute = readSource("src/app/api/resume/[id]/route.ts");
  expect(detailRoute).toContain("extractedText: _extractedText");
  expect(detailRoute).toContain("fileUrl: _fileUrl");

  const downloadRoute = readSource("src/app/api/resume/[id]/download/route.ts");
  expect(downloadRoute).toContain("parseResumeObjectKey");
  expect(downloadRoute).toContain("nosniff");
  expect(downloadRoute).toContain("attachment;");

  const processor = readSource("src/functions/resume-processor.ts");
  expect(processor).toContain("STALE_PROCESSING_TIMEOUT_MINUTES");
  expect(processor).toContain("releaseResumeToPending");
  expect(processor).not.toContain("studentSkill");

  const analysisLib = readSource("src/lib/resume-analysis.ts");
  expect(analysisLib).not.toContain("READINESS_WEIGHTS");
});
