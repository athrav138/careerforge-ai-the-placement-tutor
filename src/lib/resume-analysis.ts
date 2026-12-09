import { assessExtractionQuality, type ExtractionQualityReport } from "@/lib/resume-extraction";

export type ResumeAnalysisResult = {
  atsScore: number;
  matchedSkills: string[];
  missingSkills: string[];
  detectedSkills: string[];
  keywords: string[];
  recommendations: string[];
  sectionScore: number;
};

export type ResumeAnalysisMode = "GENERAL" | "TARGET_ROLE";

export type CanonicalSkillInput = {
  id?: string | null;
  name: string;
  category?: string | null;
  aliases?: string[];
};

export type ResumeTargetRoleInput = {
  id: string;
  title: string;
  domain?: string | null;
  requiredSkills: string[];
};

export type StudentResumeContext = {
  declaredSkills?: string[];
  assessedSkills?: Array<{ name: string; accuracy: number; classification: string }>;
};

export type PersistedResumeAnalysisInput = {
  atsScore: number;
  sectionScore: number | null;
  matchedSkills: string[];
  missingSkills: string[];
  detectedSkills: string[];
  keywords: string[];
  recommendations: string[];
  educationSummary?: string | null;
  experienceSummary?: string | null;
  projectSummary?: string | null;
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
};

export type DimensionKey =
  | "contentQuality"
  | "keywordRelevance"
  | "skillsRelevance"
  | "readability"
  | "structureFormatting"
  | "sectionCompleteness";

export type ResumeScoreDimension = {
  key: DimensionKey;
  label: string;
  score: number | null;
  maxScore: number;
  available: boolean;
  explanation: string;
  evidence: string[];
  suggestions: string[];
};

export type ResumeContactInfo = {
  fullName: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  portfolioUrl: string | null;
  detectedCount: number;
  missingFields: string[];
  warnings: string[];
};

export type ResumeSectionKey =
  | "summary"
  | "objective"
  | "education"
  | "skills"
  | "projects"
  | "experience"
  | "internships"
  | "certifications"
  | "achievements"
  | "leadership"
  | "publications";

export type ResumeSectionEvaluation = {
  key: ResumeSectionKey;
  name: string;
  present: boolean;
  headingMatched: string | null;
  quality: "STRONG" | "NEEDS_DETAIL" | "MISSING";
  evidence: string | null;
  suggestions: string[];
};

export type DetectedResumeSkill = {
  skillId: string | null;
  name: string;
  category: string | null;
  matchType: "EXACT" | "ALIAS" | "UNCERTAIN";
  evidenceType: "RESUME_MENTION";
  declaredInProfile: boolean;
  assessedInCareerForge: boolean;
  assessmentClassification: string | null;
  excerpt: string | null;
};

export type RecommendationPriority = "CRITICAL" | "HIGH" | "MEDIUM" | "OPTIONAL";

export type DetailedResumeRecommendation = {
  id: string;
  priority: RecommendationPriority;
  issue: string;
  whyItMatters: string;
  section: string;
  existingEvidence: string;
  recommendedCorrection: string;
  exampleImprovement: string;
  expectedBenefit: string;
};

export type DetailedResumeAnalysis = {
  mode: ResumeAnalysisMode;
  overallAtsScore: number | null;
  analyzedAt: string | null;
  scoreInterpretation: {
    label: string;
    summary: string;
    methodologyNote: string;
    limitations: string[];
  };
  roleMatch: {
    targetRoleId: string;
    targetRoleTitle: string;
    domain: string | null;
    roleMatchPercentage: number;
    matchedSkills: string[];
    missingSkills: string[];
    note: string;
  } | null;
  dimensions: ResumeScoreDimension[];
  contactInfo: ResumeContactInfo | null;
  sections: ResumeSectionEvaluation[];
  skillsAnalysis: {
    detectedSkills: DetectedResumeSkill[];
    matchedRoleSkills: string[];
    missingRoleSkills: string[];
    uncertainMatches: string[];
    evidenceNotice: string;
  };
  keywordAnalysis: {
    detectedKeywords: Array<{ keyword: string; count: number; placement: string[] }>;
    missingKeywords: Array<{ keyword: string; relevance: string; suggestedPlacement: string }>;
    repeatedWarnings: Array<{ keyword: string; count: number; warning: string }>;
    coveragePercentage: number | null;
  };
  recommendations: DetailedResumeRecommendation[];
  summaries: {
    educationSummary: string | null;
    experienceSummary: string | null;
    projectSummary: string | null;
  };
  extractionQuality: ExtractionQualityReport | null;
  textAvailableForInspection: boolean;
};

export type ResumeVersionComparison = {
  previousResumeId: string;
  currentResumeId: string;
  previousFileName: string;
  currentFileName: string;
  previousAtsScore: number | null;
  currentAtsScore: number | null;
  scoreDelta: number | null;
  comparableRubric: boolean;
  comparisonNotes: string[];
  addedSkills: string[];
  removedSkills: string[];
  addedSections: string[];
  removedSections: string[];
  addedKeywords: string[];
  removedKeywords: string[];
  resolvedRecommendationIssues: string[];
  remainingRecommendationIssues: string[];
};

const CORE_SECTIONS = [
  { name: "Education", keywords: ["education", "academic", "university", "college", "school"] },
  { name: "Experience", keywords: ["experience", "employment", "work history", "jobs"] },
  { name: "Projects", keywords: ["projects", "personal projects", "academic projects"] },
  { name: "Skills", keywords: ["skills", "technologies", "core competencies", "technical skills"] },
  { name: "Summary", keywords: ["summary", "objective", "profile", "about me"] },
] as const;

type SectionSpec = {
  key: ResumeSectionKey;
  name: string;
  core: boolean;
  headings: string[];
  inlineHints: string[];
  missingSuggestion: string;
};

const DETAILED_SECTION_SPECS: readonly SectionSpec[] = [
  {
    key: "summary",
    name: "Professional summary",
    core: true,
    headings: ["professional summary", "summary", "executive summary", "profile", "about me", "career summary"],
    inlineHints: ["summary", "about me"],
    missingSuggestion: "Add a concise 2–3 line summary at the top highlighting your degree, core stack, and target placement focus.",
  },
  {
    key: "objective",
    name: "Career objective",
    core: false,
    headings: ["career objective", "objective"],
    inlineHints: ["objective"],
    missingSuggestion: "Optional if you already include a strong Professional Summary.",
  },
  {
    key: "education",
    name: "Education",
    core: true,
    headings: ["education", "academic background", "academics", "qualifications", "academic qualifications"],
    inlineHints: ["b.tech", "b.e.", "bachelor", "master", "university", "college", "cgpa", "gpa"],
    missingSuggestion: "Include your degree, institution, graduation year, and CGPA/percentage (if strong) in an explicit Education section.",
  },
  {
    key: "skills",
    name: "Technical skills",
    core: true,
    headings: [
      "technical skills",
      "skills",
      "core competencies",
      "tech stack",
      "technologies",
      "skills & tools",
      "programming languages",
    ],
    inlineHints: ["technical skills", "core competencies", "tech stack"],
    missingSuggestion: "Group your languages, frameworks, databases, and developer tools under a dedicated Technical Skills heading.",
  },
  {
    key: "projects",
    name: "Projects",
    core: true,
    headings: ["projects", "personal projects", "academic projects", "key projects", "software projects", "selected projects"],
    inlineHints: ["projects", "personal projects", "academic projects"],
    missingSuggestion: "Add 2–3 technical projects with stack details, architecture scope, and measurable outcomes.",
  },
  {
    key: "experience",
    name: "Work experience",
    core: true,
    headings: ["work experience", "experience", "professional experience", "employment", "work history"],
    inlineHints: ["work experience", "employment", "work history"],
    missingSuggestion: "Include any work experience or freelance engineering roles with action-driven bullet points.",
  },
  {
    key: "internships",
    name: "Internships",
    core: false,
    headings: ["internships", "internship experience", "industrial training", "summer internship"],
    inlineHints: ["intern", "internship"],
    missingSuggestion: "If you completed internships or industrial training, list role, organization, duration, and deliverables.",
  },
  {
    key: "certifications",
    name: "Certifications",
    core: false,
    headings: ["certifications", "certificates", "licenses & certifications", "courses & certifications"],
    inlineHints: ["certified", "certification"],
    missingSuggestion: "List verified technical certifications with issuing body and year if applicable.",
  },
  {
    key: "achievements",
    name: "Achievements",
    core: false,
    headings: ["achievements", "awards", "honors", "accomplishments", "awards & achievements", "hackathons"],
    inlineHints: ["hackathon", "winner", "finalist", "rank"],
    missingSuggestion: "Add competitive programming ranks, hackathon placements, or academic honors where truthful.",
  },
  {
    key: "leadership",
    name: "Leadership and extracurricular activities",
    core: false,
    headings: [
      "leadership",
      "extracurricular",
      "extracurricular activities",
      "positions of responsibility",
      "leadership & extracurricular",
      "volunteering",
      "activities",
    ],
    inlineHints: ["president", "coordinator", "lead", "volunteer"],
    missingSuggestion: "Highlight club leadership, mentoring, or open-source coordination if space permits.",
  },
  {
    key: "publications",
    name: "Publications",
    core: false,
    headings: ["publications", "research papers", "papers", "patents", "research & publications"],
    inlineHints: ["ieee", "arxiv", "published", "journal"],
    missingSuggestion: "Include publications or patents only if you have authored or co-authored research work.",
  },
];

const BUILTIN_SKILL_ALIASES: Record<string, string[]> = {
  javascript: ["js", "ecmascript"],
  typescript: ["ts"],
  python: ["py"],
  "node.js": ["nodejs", "node js"],
  "next.js": ["nextjs", "next js"],
  react: ["reactjs", "react.js"],
  "vue.js": ["vuejs", "vue"],
  postgresql: ["postgres", "psql"],
  mongodb: ["mongo"],
  kubernetes: ["k8s"],
  "machine learning": ["ml"],
  "deep learning": ["dl"],
  "artificial intelligence": ["ai"],
  "ci/cd": ["cicd", "ci cd"],
  "c++": ["cpp"],
  "c#": ["csharp"],
  "scikit-learn": ["sklearn"],
  "tailwind css": ["tailwindcss"],
  "amazon web services": ["aws"],
  "google cloud": ["gcp"],
  "microsoft azure": ["azure"],
};

const ACTION_VERBS = [
  "built",
  "developed",
  "designed",
  "implemented",
  "architected",
  "engineered",
  "optimized",
  "reduced",
  "improved",
  "automated",
  "deployed",
  "launched",
  "led",
  "created",
  "migrated",
  "integrated",
  "tested",
  "refactored",
  "analyzed",
  "delivered",
  "scaled",
  "resolved",
];

const AMBIGUOUS_SHORT_SKILLS = new Set(["c", "r", "go"]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildTokenRegex(term: string): RegExp {
  const escaped = escapeRegex(term.trim());
  return new RegExp(`(^|[^a-z0-9+#.])${escaped}(?=$|[^a-z0-9+#.])`, "gi");
}

function countTermOccurrences(text: string, term: string): number {
  const trimmed = term.trim();
  if (!trimmed) return 0;
  const regex = buildTokenRegex(trimmed);
  let count = 0;
  while (regex.exec(text) !== null) {
    count += 1;
    if (count > 200) break;
  }
  return count;
}

function findTermExcerpt(lines: string[], term: string): string | null {
  const regex = buildTokenRegex(term);
  for (const line of lines) {
    regex.lastIndex = 0;
    if (regex.test(line)) {
      return line.trim().slice(0, 140);
    }
  }
  return null;
}

function hasTextMatch(textLower: string, skill: string): boolean {
  const normalized = skill.trim().toLowerCase();
  if (!normalized) return false;
  if (normalized.length <= 2 || AMBIGUOUS_SHORT_SKILLS.has(normalized)) {
    return countTermOccurrences(textLower, normalized) > 0;
  }
  return textLower.includes(normalized);
}

/**
 * Shared baseline ATS scorer.
 * Preserves the established 60% skill-match + 40% section-completeness rubric.
 */
export function scoreResumeText(
  extractedText: string,
  requiredSkills: string[],
  availableSkills: string[],
): ResumeAnalysisResult {
  const text = extractedText.toLowerCase();
  const detectedSkills = availableSkills.filter((skill) => hasTextMatch(text, skill));
  const detectedSkillSet = new Set(detectedSkills);
  const matchedSkills = requiredSkills.filter((skill) => detectedSkillSet.has(skill));
  const missingSkills = requiredSkills.filter((skill) => !detectedSkillSet.has(skill));
  const recommendations: string[] = [];

  let detectedSectionsCount = 0;
  for (const section of CORE_SECTIONS) {
    if (section.keywords.some((keyword) => text.includes(keyword))) {
      detectedSectionsCount += 1;
    } else {
      recommendations.push(`Consider adding an explicit "${section.name}" section to your resume.`);
    }
  }

  const sectionScore = Math.round((detectedSectionsCount / CORE_SECTIONS.length) * 100);
  if (missingSkills.length > 0) {
    recommendations.push(`Add the following critical skills if you possess them: ${missingSkills.slice(0, 3).join(", ")}.`);
  }

  const skillScore = requiredSkills.length > 0
    ? Math.round((matchedSkills.length / requiredSkills.length) * 100)
    : 100;

  return {
    atsScore: Math.round((skillScore * 0.6) + (sectionScore * 0.4)),
    matchedSkills,
    missingSkills,
    detectedSkills,
    keywords: detectedSkills,
    recommendations,
    sectionScore,
  };
}

function splitLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function normalizeHeadingCandidate(line: string): string {
  return line
    .replace(/^#{1,6}\s*/, "")
    .replace(/^\d+[.)]\s*/, "")
    .replace(/[:\-–—|]+$/, "")
    .trim()
    .toLowerCase();
}

type ParsedSectionBlock = {
  spec: SectionSpec;
  headingMatched: string | null;
  lines: string[];
  present: boolean;
};

function parseResumeSections(lines: string[], fullTextLower: string): ParsedSectionBlock[] {
  const headingMatches: Array<{ index: number; spec: SectionSpec; headingText: string }> = [];

  lines.forEach((line, index) => {
    if (line.length > 60) return;
    const normalized = normalizeHeadingCandidate(line);
    if (!normalized) return;
    for (const spec of DETAILED_SECTION_SPECS) {
      if (spec.headings.includes(normalized)) {
        headingMatches.push({ index, spec, headingText: line });
        break;
      }
    }
  });

  const blocksByKey = new Map<ResumeSectionKey, ParsedSectionBlock>();
  for (let i = 0; i < headingMatches.length; i += 1) {
    const current = headingMatches[i]!;
    const nextIndex = headingMatches[i + 1]?.index ?? lines.length;
    const bodyLines = lines.slice(current.index + 1, nextIndex);
    const existing = blocksByKey.get(current.spec.key);
    if (existing) {
      existing.lines.push(...bodyLines);
    } else {
      blocksByKey.set(current.spec.key, {
        spec: current.spec,
        headingMatched: current.headingText,
        lines: bodyLines,
        present: true,
      });
    }
  }

  return DETAILED_SECTION_SPECS.map((spec) => {
    const matched = blocksByKey.get(spec.key);
    if (matched) return matched;
    const inlinePresent = spec.inlineHints.some((hint) => countTermOccurrences(fullTextLower, hint) > 0);
    return {
      spec,
      headingMatched: null,
      lines: [],
      present: inlinePresent,
    };
  });
}

function summarizeSectionText(block: ParsedSectionBlock | undefined): string | null {
  if (!block || !block.present || block.lines.length === 0) return null;
  const snippet = block.lines.slice(0, 3).join(" · ").trim();
  return snippet ? snippet.slice(0, 280) : null;
}

function extractContactInfo(extractedText: string, lines: string[]): ResumeContactInfo {
  const emailMatch = extractedText.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  const phoneMatch = extractedText.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4}\b/);
  const linkedinMatch = extractedText.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[A-Za-z0-9_-]+(?:\/)?/i);
  const githubMatch = extractedText.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[A-Za-z0-9_-]+(?:\/)?/i);

  const urlMatches: string[] = extractedText.match(/https?:\/\/[^\s)>,]+/gi) ?? [];
  const portfolioUrl = urlMatches.find((url) => {
    const lower = url.toLowerCase();
    return !lower.includes("linkedin.com") && !lower.includes("github.com");
  }) ?? null;

  let location: string | null = null;
  const topLines = lines.slice(0, 8);
  for (const line of topLines) {
    const labeled = line.match(/(?:location|address|city)\s*[:\-]\s*(.+)$/i);
    if (labeled?.[1]) {
      location = labeled[1].trim().slice(0, 80);
      break;
    }
    const cityCountry = line.match(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?,\s*(?:[A-Z]{2}|India|USA|UK|Canada|Germany|Singapore))\b/);
    if (cityCountry?.[1]) {
      location = cityCountry[1];
      break;
    }
  }

  let fullName: string | null = null;
  for (const line of lines.slice(0, 4)) {
    if (/@|http|linkedin|github|\d{4,}/i.test(line)) continue;
    const words = line.split(/\s+/).filter(Boolean);
    if (words.length >= 2 && words.length <= 4 && words.every((word) => /^[A-Za-z.'-]+$/.test(word))) {
      const normalized = line.toLowerCase();
      if (!["resume", "curriculum vitae", "professional summary", "career objective"].includes(normalized)) {
        fullName = line;
        break;
      }
    }
  }

  const fields = {
    fullName,
    email: emailMatch?.[0] ?? null,
    phone: phoneMatch?.[0]?.trim() ?? null,
    location,
    linkedinUrl: linkedinMatch?.[0] ?? null,
    githubUrl: githubMatch?.[0] ?? null,
    portfolioUrl,
  };

  const missingFields: string[] = [];
  if (!fields.fullName) missingFields.push("Full name");
  if (!fields.email) missingFields.push("Email");
  if (!fields.phone) missingFields.push("Phone number");
  if (!fields.linkedinUrl) missingFields.push("LinkedIn URL");
  if (!fields.githubUrl) missingFields.push("GitHub URL");

  const warnings: string[] = [];
  if (!fields.email || !fields.phone) {
    warnings.push("Missing primary contact details (email or phone) can block recruiter outreach.");
  }
  if (!fields.githubUrl && !fields.portfolioUrl) {
    warnings.push("No GitHub or portfolio URL detected; technical recruiters rely on verifiable project links.");
  }

  const detectedCount = Object.values(fields).filter(Boolean).length;

  return {
    ...fields,
    detectedCount,
    missingFields,
    warnings,
  };
}

function detectCanonicalSkills(
  extractedText: string,
  lines: string[],
  canonicalSkills: CanonicalSkillInput[],
  skillsSectionLines: string[],
  studentContext?: StudentResumeContext,
): DetectedResumeSkill[] {
  const lower = extractedText.toLowerCase();
  const skillsSectionText = skillsSectionLines.join(" ").toLowerCase();
  const declaredSet = new Set((studentContext?.declaredSkills ?? []).map((skill) => skill.toLowerCase()));
  const assessedMap = new Map(
    (studentContext?.assessedSkills ?? []).map((item) => [item.name.toLowerCase(), item]),
  );

  const detected: DetectedResumeSkill[] = [];
  const seenCanonical = new Set<string>();

  for (const skill of canonicalSkills) {
    const canonicalName = skill.name.trim();
    const canonicalLower = canonicalName.toLowerCase();
    if (!canonicalLower || seenCanonical.has(canonicalLower)) continue;

    const exactCount = countTermOccurrences(lower, canonicalLower);
    const aliases = [...new Set([...(skill.aliases ?? []), ...(BUILTIN_SKILL_ALIASES[canonicalLower] ?? [])])];
    const matchedAlias = aliases.find((alias) => countTermOccurrences(lower, alias.toLowerCase()) > 0);

    if (exactCount === 0 && !matchedAlias) continue;

    let matchType: DetectedResumeSkill["matchType"] = exactCount > 0 ? "EXACT" : "ALIAS";
    if (AMBIGUOUS_SHORT_SKILLS.has(canonicalLower)) {
      const exactCaseCount = countTermOccurrences(extractedText, canonicalName.toUpperCase());
      const inSkillsSection = countTermOccurrences(skillsSectionText, canonicalLower) > 0;
      const explicitContext = new RegExp(`\\b(${escapeRegex(canonicalName)}\\s*(?:language|programming|lang)|golang|c\\/c\\+\\+|r\\s*studio)\\b`, "i").test(extractedText);
      if (exactCaseCount === 0 && !inSkillsSection && !explicitContext) {
        matchType = "UNCERTAIN";
      }
    }

    const assessed = assessedMap.get(canonicalLower);
    seenCanonical.add(canonicalLower);
    detected.push({
      skillId: skill.id ?? null,
      name: canonicalName,
      category: skill.category ?? null,
      matchType,
      evidenceType: "RESUME_MENTION",
      declaredInProfile: declaredSet.has(canonicalLower),
      assessedInCareerForge: Boolean(assessed),
      assessmentClassification: assessed?.classification ?? null,
      excerpt: findTermExcerpt(lines, exactCount > 0 ? canonicalName : matchedAlias ?? canonicalName),
    });
  }

  return detected;
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function interpretAtsScore(score: number, mode: ResumeAnalysisMode): { label: string; summary: string } {
  const context = mode === "TARGET_ROLE" ? "target-role ATS alignment" : "general ATS readiness";
  if (score >= 80) {
    return {
      label: "Strong",
      summary: `Strong ${context}: core resume sections and technical evidence are well represented.`,
    };
  }
  if (score >= 60) {
    return {
      label: "Competitive",
      summary: `Solid foundation for ${context}, with targeted skill or project-evidence gaps to tighten.`,
    };
  }
  if (score >= 40) {
    return {
      label: "Needs work",
      summary: `Moderate ${context}: missing key sections or expected technical skills reduce ATS visibility.`,
    };
  }
  return {
    label: "Early draft",
    summary: `Low ${context}: significant section or skill coverage gaps were detected.`,
  };
}

/**
 * Compute persisted ResumeAnalysis payloads consistently for both the background
 * Neon Function processor and the interactive /api/resume/[id]/analyze route.
 */
export function buildPersistedResumeAnalysis(
  extractedText: string,
  requiredSkills: string[],
  availableSkills: string[],
  mode: ResumeAnalysisMode,
): ResumeAnalysisResult & {
  educationSummary: string | null;
  experienceSummary: string | null;
  projectSummary: string | null;
} {
  const lines = splitLines(extractedText);
  const blocks = parseResumeSections(lines, extractedText.toLowerCase());
  const blockByKey = new Map(blocks.map((block) => [block.spec.key, block]));

  const base = scoreResumeText(extractedText, requiredSkills, availableSkills);
  const educationSummary = summarizeSectionText(blockByKey.get("education"));
  const experienceSummary = summarizeSectionText(blockByKey.get("experience"))
    ?? summarizeSectionText(blockByKey.get("internships"));
  const projectSummary = summarizeSectionText(blockByKey.get("projects"));

  if (mode === "GENERAL" || requiredSkills.length === 0) {
    const detailed = analyzeResumeDetailed({
      extractedText,
      targetRole: null,
      canonicalSkills: availableSkills.map((name) => ({ name })),
      mode: "GENERAL",
    });
    const generalScore = detailed.overallAtsScore ?? base.sectionScore;
    const generalRecommendations = detailed.recommendations
      .slice(0, 6)
      .map((rec) => `${rec.issue}: ${rec.recommendedCorrection}`);

    return {
      atsScore: generalScore,
      matchedSkills: [],
      missingSkills: [],
      detectedSkills: base.detectedSkills,
      keywords: base.keywords,
      recommendations: generalRecommendations.length ? generalRecommendations : base.recommendations,
      sectionScore: base.sectionScore,
      educationSummary,
      experienceSummary,
      projectSummary,
    };
  }

  return {
    ...base,
    educationSummary,
    experienceSummary,
    projectSummary,
  };
}

/**
 * Produce full evidence-backed ATS diagnostics, contact validation, section reviews,
 * canonical skill resolution, keyword insights, and placeholder-based improvement plans.
 */
export function analyzeResumeDetailed(input: {
  extractedText: string | null;
  persistedAnalysis?: PersistedResumeAnalysisInput | null;
  targetRole?: ResumeTargetRoleInput | null;
  canonicalSkills: CanonicalSkillInput[];
  studentContext?: StudentResumeContext;
  mode?: ResumeAnalysisMode;
}): DetailedResumeAnalysis {
  const targetRole = input.targetRole ?? null;
  const mode: ResumeAnalysisMode = input.mode ?? (targetRole ? "TARGET_ROLE" : "GENERAL");
  const text = input.extractedText?.trim() ? input.extractedText : null;
  const persisted = input.persistedAnalysis ?? null;

  if (!text) {
    const persistedDetected = (persisted?.detectedSkills ?? []).map((name) => ({
      skillId: null,
      name,
      category: null,
      matchType: "EXACT" as const,
      evidenceType: "RESUME_MENTION" as const,
      declaredInProfile: false,
      assessedInCareerForge: false,
      assessmentClassification: null,
      excerpt: null,
    }));

    const score = persisted ? persisted.atsScore : null;
    const interpretation = score !== null
      ? interpretAtsScore(score, mode)
      : { label: "Pending", summary: "Analysis has not been completed yet." };

    return {
      mode,
      overallAtsScore: score,
      analyzedAt: persisted?.updatedAt
        ? new Date(persisted.updatedAt).toISOString()
        : persisted?.createdAt
          ? new Date(persisted.createdAt).toISOString()
          : null,
      scoreInterpretation: {
        ...interpretation,
        methodologyNote: "Persisted score only; raw extracted text is unavailable for detailed dimension breakdown.",
        limitations: [
          "Detailed section, contact, readability, and content-quality diagnostics require saved resume text.",
          "Re-upload this resume to generate full text-backed diagnostics.",
        ],
      },
      roleMatch: targetRole && persisted
        ? {
            targetRoleId: targetRole.id,
            targetRoleTitle: targetRole.title,
            domain: targetRole.domain ?? null,
            roleMatchPercentage: targetRole.requiredSkills.length
              ? Math.round((persisted.matchedSkills.length / targetRole.requiredSkills.length) * 100)
              : 0,
            matchedSkills: persisted.matchedSkills,
            missingSkills: persisted.missingSkills,
            note: "Measures skills detected on this resume against target-role requirements (distinct from profile CareerFit).",
          }
        : null,
      dimensions: [
        {
          key: "sectionCompleteness",
          label: "Section completeness",
          score: persisted?.sectionScore ?? null,
          maxScore: 100,
          available: typeof persisted?.sectionScore === "number",
          explanation: typeof persisted?.sectionScore === "number"
            ? "Measured from the 5 core ATS resume sections."
            : "Section completeness was not scored in this legacy record.",
          evidence: [],
          suggestions: [],
        },
        ...(
          [
            ["contentQuality", "Content quality"],
            ["keywordRelevance", "Keyword relevance"],
            ["skillsRelevance", "Skills relevance"],
            ["readability", "Readability"],
            ["structureFormatting", "Structure and formatting"],
          ] as const
        ).map(([key, label]) => ({
          key,
          label,
          score: null,
          maxScore: 100,
          available: false,
          explanation: "Unavailable without extracted resume text.",
          evidence: [],
          suggestions: ["Re-upload the resume so CareerForge can extract text for full diagnostic scoring."],
        })),
      ],
      contactInfo: null,
      sections: [],
      skillsAnalysis: {
        detectedSkills: persistedDetected,
        matchedRoleSkills: persisted?.matchedSkills ?? [],
        missingRoleSkills: persisted?.missingSkills ?? [],
        uncertainMatches: [],
        evidenceNotice: "Resume skills reflect self-reported resume mentions, not assessment-verified proficiency.",
      },
      keywordAnalysis: {
        detectedKeywords: (persisted?.keywords ?? []).map((keyword) => ({ keyword, count: 1, placement: [] })),
        missingKeywords: (persisted?.missingSkills ?? []).map((skill) => ({
          keyword: skill,
          relevance: `Required for ${targetRole?.title ?? "target role"}`,
          suggestedPlacement: "Technical Skills and relevant Project bullets",
        })),
        repeatedWarnings: [],
        coveragePercentage: null,
      },
      recommendations: (persisted?.recommendations ?? []).map((textItem, index) => ({
        id: `persisted-${index}`,
        priority: "MEDIUM",
        issue: textItem,
        whyItMatters: "Identified during saved ATS analysis.",
        section: "General",
        existingEvidence: "Derived from saved analysis summary.",
        recommendedCorrection: textItem,
        exampleImprovement: "Update your source resume locally and upload the revised PDF or DOCX.",
        expectedBenefit: "Improves ATS clarity and role alignment.",
      })),
      summaries: {
        educationSummary: persisted?.educationSummary ?? null,
        experienceSummary: persisted?.experienceSummary ?? null,
        projectSummary: persisted?.projectSummary ?? null,
      },
      extractionQuality: null,
      textAvailableForInspection: false,
    };
  }

  const lines = splitLines(text);
  const fullTextLower = text.toLowerCase();
  const quality = assessExtractionQuality(text);
  const sectionBlocks = parseResumeSections(lines, fullTextLower);
  const blockByKey = new Map(sectionBlocks.map((block) => [block.spec.key, block]));

  const contactInfo = extractContactInfo(text, lines);
  const skillsLines = blockByKey.get("skills")?.lines ?? [];
  const detectedSkillRecords = detectCanonicalSkills(
    text,
    lines,
    input.canonicalSkills,
    skillsLines,
    input.studentContext,
  );

  const detectedCanonicalNames = new Set(detectedSkillRecords.map((item) => item.name.toLowerCase()));
  const requiredSkills = targetRole?.requiredSkills ?? [];
  const matchedRoleSkills = requiredSkills.filter((skill) =>
    detectedCanonicalNames.has(skill.toLowerCase()) || hasTextMatch(fullTextLower, skill),
  );
  const missingRoleSkills = requiredSkills.filter(
    (skill) => !matchedRoleSkills.some((matched) => matched.toLowerCase() === skill.toLowerCase()),
  );

  const corePresentCount = CORE_SECTIONS.filter((core) =>
    core.keywords.some((keyword) => fullTextLower.includes(keyword)),
  ).length;
  const sectionCompletenessScore = Math.round((corePresentCount / CORE_SECTIONS.length) * 100);

  const bulletLines = lines.filter((line) => /^([•\-*▪◦]|\d+[.)])\s+/.test(line));
  const actionVerbCount = ACTION_VERBS.filter((verb) => countTermOccurrences(fullTextLower, verb) > 0).length;
  const metricMatches = text.match(/\b\d+(?:\.\d+)?\s*(?:%|ms|s|x|k|m|users|requests|rows|hrs|hours)\b/gi) ?? [];
  const projectLines = blockByKey.get("projects")?.lines ?? [];
  const experienceLines = [
    ...(blockByKey.get("experience")?.lines ?? []),
    ...(blockByKey.get("internships")?.lines ?? []),
  ];

  // 1. Content quality
  const contentSignals = [
    actionVerbCount >= 5 ? 30 : Math.round((actionVerbCount / 5) * 30),
    metricMatches.length >= 3 ? 30 : Math.round((metricMatches.length / 3) * 30),
    projectLines.length >= 4 ? 20 : Math.round((projectLines.length / 4) * 20),
    experienceLines.length >= 2 || blockByKey.get("summary")?.present ? 20 : 8,
  ];
  const contentQualityScore = clampScore(contentSignals.reduce((sum, item) => sum + item, 0));

  // 2. Skills relevance
  const skillsRelevanceScore = mode === "TARGET_ROLE" && requiredSkills.length > 0
    ? clampScore((matchedRoleSkills.length / requiredSkills.length) * 100)
    : clampScore(Math.min(100, detectedSkillRecords.length * 10));

  // 3. Keyword relevance & repeated warnings
  const placementForTerm = (term: string) =>
    sectionBlocks
      .filter((block) => block.present && block.lines.some((line) => countTermOccurrences(line.toLowerCase(), term.toLowerCase()) > 0))
      .map((block) => block.spec.name);

  const detectedKeywords = detectedSkillRecords.map((skill) => ({
    keyword: skill.name,
    count: Math.max(1, countTermOccurrences(fullTextLower, skill.name.toLowerCase())),
    placement: placementForTerm(skill.name),
  }));
  const repeatedWarnings = detectedKeywords
    .filter((entry) => entry.count >= 6)
    .map((entry) => ({
      keyword: entry.keyword,
      count: entry.count,
      warning: `"${entry.keyword}" appears ${entry.count} times. Prefer natural contextual usage in project/experience bullets over repetition.`,
    }));

  const keywordCoverage = requiredSkills.length > 0
    ? clampScore((matchedRoleSkills.length / requiredSkills.length) * 100)
    : clampScore(Math.min(100, detectedKeywords.length * 10));
  const keywordRelevanceScore = clampScore(keywordCoverage - repeatedWarnings.length * 8);

  // 4. Readability
  const avgLineLength = lines.length
    ? lines.reduce((sum, line) => sum + line.length, 0) / lines.length
    : 0;
  const wordLengthScore = quality.wordCount >= 220 && quality.wordCount <= 950
    ? 40
    : quality.wordCount >= 120 && quality.wordCount <= 1300
      ? 25
      : 10;
  const bulletScore = bulletLines.length >= 6 ? 30 : Math.round((bulletLines.length / 6) * 30);
  const lineBalanceScore = avgLineLength > 0 && avgLineLength <= 115 ? 30 : 15;
  const readabilityScore = clampScore(
    wordLengthScore + bulletScore + lineBalanceScore - (quality.hasHighRepetition ? 20 : 0) - (quality.hasUnreadableStructure ? 30 : 0),
  );

  // 5. Structure & formatting
  const explicitHeadingsCount = sectionBlocks.filter((block) => block.headingMatched !== null).length;
  const contactScorePortion = Math.round((Math.min(5, contactInfo.detectedCount) / 5) * 40);
  const headingScorePortion = Math.round((Math.min(5, explicitHeadingsCount) / 5) * 40);
  const bulletStructurePortion = bulletLines.length >= 4 ? 20 : Math.round((bulletLines.length / 4) * 20);
  const structureFormattingScore = clampScore(contactScorePortion + headingScorePortion + bulletStructurePortion);

  const computedGeneralScore = clampScore(
    sectionCompletenessScore * 0.25 +
      skillsRelevanceScore * 0.2 +
      keywordRelevanceScore * 0.15 +
      contentQualityScore * 0.2 +
      readabilityScore * 0.1 +
      structureFormattingScore * 0.1,
  );

  const computedTargetRoleScore = Math.round(
    (skillsRelevanceScore * 0.6) + (sectionCompletenessScore * 0.4),
  );

  const overallAtsScore = persisted?.atsScore ?? (
    mode === "TARGET_ROLE" && requiredSkills.length > 0 ? computedTargetRoleScore : computedGeneralScore
  );

  const dimensions: ResumeScoreDimension[] = [
    {
      key: "sectionCompleteness",
      label: "Section completeness",
      score: persisted?.sectionScore ?? sectionCompletenessScore,
      maxScore: 100,
      available: true,
      explanation: `${corePresentCount} of ${CORE_SECTIONS.length} core ATS sections (Summary/Objective, Education, Technical Skills, Projects, Experience) were detected.`,
      evidence: sectionBlocks.filter((block) => block.present).map((block) => block.spec.name),
      suggestions: sectionBlocks
        .filter((block) => block.spec.core && !block.present)
        .map((block) => block.spec.missingSuggestion),
    },
    {
      key: "skillsRelevance",
      label: "Skills relevance",
      score: skillsRelevanceScore,
      maxScore: 100,
      available: true,
      explanation: mode === "TARGET_ROLE" && targetRole
        ? `${matchedRoleSkills.length} of ${requiredSkills.length} required skills for ${targetRole.title} were detected in your resume.`
        : `${detectedSkillRecords.length} canonical technical skills from the CareerForge catalog were detected.`,
      evidence: detectedSkillRecords.slice(0, 8).map((skill) => skill.name),
      suggestions: missingRoleSkills.length > 0
        ? [`Add truthful project or skills-section evidence for: ${missingRoleSkills.slice(0, 4).join(", ")}.`]
        : [],
    },
    {
      key: "keywordRelevance",
      label: "Keyword relevance",
      score: keywordRelevanceScore,
      maxScore: 100,
      available: true,
      explanation: repeatedWarnings.length > 0
        ? `${detectedKeywords.length} relevant keywords detected, with ${repeatedWarnings.length} repetition warning(s).`
        : `${detectedKeywords.length} relevant technical keywords detected without excessive repetition.`,
      evidence: detectedKeywords.slice(0, 8).map((item) => `${item.keyword} (${item.count}x)`),
      suggestions: [
        ...(missingRoleSkills.length > 0
          ? [`Incorporate missing role keywords naturally inside Project/Experience bullets: ${missingRoleSkills.slice(0, 3).join(", ")}.`]
          : []),
        ...repeatedWarnings.map((warning) => warning.warning),
      ],
    },
    {
      key: "contentQuality",
      label: "Content quality",
      score: contentQualityScore,
      maxScore: 100,
      available: true,
      explanation: `Detected ${actionVerbCount} strong engineering action verbs and ${metricMatches.length} quantified outcome indicator(s).`,
      evidence: [
        `${actionVerbCount} action verb matches`,
        `${metricMatches.length} numeric outcome indicator(s)`,
      ],
      suggestions: metricMatches.length < 2
        ? ["Quantify project and internship outcomes (latency, accuracy, users, or time saved) where accurate."]
        : [],
    },
    {
      key: "readability",
      label: "Readability",
      score: readabilityScore,
      maxScore: 100,
      available: true,
      explanation: `${quality.wordCount} words across ${quality.lineCount} lines (${bulletLines.length} bulleted lines).`,
      evidence: [`${quality.wordCount} words`, `${bulletLines.length} bullet points`],
      suggestions: [
        ...(bulletLines.length < 4 ? ["Use concise bullet points instead of dense paragraphs so ATS and recruiters scan faster."] : []),
        ...quality.warnings,
      ],
    },
    {
      key: "structureFormatting",
      label: "Structure and formatting",
      score: structureFormattingScore,
      maxScore: 100,
      available: true,
      explanation: `Detected ${explicitHeadingsCount} explicit section heading(s) and ${contactInfo.detectedCount} contact/profile header field(s).`,
      evidence: sectionBlocks
        .filter((block) => block.headingMatched)
        .map((block) => block.headingMatched as string)
        .slice(0, 6),
      suggestions: [
        ...(explicitHeadingsCount < 4 ? ["Use standard top-level headings (Education, Technical Skills, Projects, Experience)."] : []),
        ...contactInfo.warnings,
      ],
    },
  ];

  const sections: ResumeSectionEvaluation[] = sectionBlocks.map((block) => {
    const hasDetails = block.lines.length >= 2;
    const qualityStatus: ResumeSectionEvaluation["quality"] = !block.present
      ? "MISSING"
      : hasDetails
        ? "STRONG"
        : "NEEDS_DETAIL";
    const evidence = block.lines.length > 0
      ? block.lines.slice(0, 2).join(" | ").slice(0, 160)
      : block.headingMatched;
    const suggestions: string[] = [];
    if (!block.present) {
      suggestions.push(block.spec.missingSuggestion);
    } else if (!hasDetails) {
      suggestions.push(`Expand the ${block.spec.name} section with specific bullets, tools used, and concrete deliverables.`);
    }
    return {
      key: block.spec.key,
      name: block.spec.name,
      present: block.present,
      headingMatched: block.headingMatched,
      quality: qualityStatus,
      evidence,
      suggestions,
    };
  });

  const recommendations: DetailedResumeRecommendation[] = [];

  if (quality.isExtremelyShort || quality.hasUnreadableStructure) {
    recommendations.push({
      id: "extraction-quality",
      priority: "CRITICAL",
      issue: "Resume text extraction is incomplete or very short",
      whyItMatters: "ATS parsers cannot score content hidden inside images, complex multi-column tables, or vector graphics.",
      section: "Formatting",
      existingEvidence: `Extracted ${quality.wordCount} words across ${quality.lineCount} lines.`,
      recommendedCorrection: "Export your resume from Word or Google Docs as a single-column, text-selectable PDF or standard DOCX.",
      exampleImprovement: "Use standard text headings and bullet lists instead of text boxes or screenshots.",
      expectedBenefit: "Ensures every skill, project, and experience bullet is accurately indexed by ATS software.",
    });
  }

  if (!contactInfo.email || !contactInfo.phone) {
    recommendations.push({
      id: "contact-basics",
      priority: "CRITICAL",
      issue: "Missing core contact information",
      whyItMatters: "Recruiters and placement cells need clear email and phone details to schedule interviews.",
      section: "Contact information",
      existingEvidence: contactInfo.missingFields.length
        ? `Missing: ${contactInfo.missingFields.join(", ")}`
        : "Contact header incomplete",
      recommendedCorrection: "Place your full name, professional email, phone number, and city/state on the top header lines.",
      exampleImprovement: "[Full Name] | [email@domain.com] | [+XX XXXXX XXXXX] | [City, Country]",
      expectedBenefit: "Prevents missed interview invitations and improves parser header detection.",
    });
  }

  if (!blockByKey.get("projects")?.present) {
    recommendations.push({
      id: "missing-projects",
      priority: "CRITICAL",
      issue: "Missing Projects section",
      whyItMatters: "For internship and entry-level IT placements, projects are primary proof of hands-on engineering.",
      section: "Projects",
      existingEvidence: "No Projects heading or section block detected.",
      recommendedCorrection: "Add 2–3 software or data projects with role, tech stack, and measurable impact.",
      exampleImprovement: "[Project Title] — Built a [project type] using [technologies] that [specific capability and measurable outcome].",
      expectedBenefit: "Demonstrates practical skill application beyond coursework.",
    });
  } else if (projectLines.length < 3 || metricMatches.length === 0) {
    recommendations.push({
      id: "project-outcomes",
      priority: "HIGH",
      issue: "Projects lack measurable outcomes or implementation depth",
      whyItMatters: "Recruiters look for concrete engineering scope, architecture choices, and verifiable results.",
      section: "Projects",
      existingEvidence: projectLines[0] ?? "Projects section has brief text without quantified metrics.",
      recommendedCorrection: "Rewrite each project bullet using Action Verb + Technical Stack + Measurable Result.",
      exampleImprovement: "Developed a [domain] web application with [framework] and [database], reducing [bottleneck] by [X%] across [N] test scenarios.",
      expectedBenefit: "Elevates technical credibility during both ATS screening and technical interviews.",
    });
  }

  if (mode === "TARGET_ROLE" && targetRole && missingRoleSkills.length > 0) {
    recommendations.push({
      id: "missing-role-skills",
      priority: "HIGH",
      issue: `Missing key skills expected for ${targetRole.title}`,
      whyItMatters: `ATS filters screen resumes against canonical role requirements (${missingRoleSkills.slice(0, 4).join(", ")}).`,
      section: "Technical skills",
      existingEvidence: matchedRoleSkills.length
        ? `Matched ${matchedRoleSkills.length} of ${requiredSkills.length}: ${matchedRoleSkills.slice(0, 4).join(", ")}.`
        : `None of the ${requiredSkills.length} listed skills for ${targetRole.title} were detected.`,
      recommendedCorrection: `Only add skills you genuinely know (${missingRoleSkills.slice(0, 5).join(", ")}), and back them up in project bullets. Use Skill Gap & Roadmap to build any genuine gaps.`,
      exampleImprovement: "Technical Skills: [Existing Skills], [Truthfully Learned Role Skill] (supported in [Project Name] bullet).",
      expectedBenefit: "Directly increases target-role ATS relevance without misrepresenting experience.",
    });
  }

  if (!blockByKey.get("skills")?.present) {
    recommendations.push({
      id: "missing-skills-section",
      priority: "HIGH",
      issue: "Missing dedicated Technical Skills section",
      whyItMatters: "ATS engines scan a categorized Skills section first before parsing narrative bullets.",
      section: "Technical skills",
      existingEvidence: "No explicit Technical Skills heading detected.",
      recommendedCorrection: "Create a grouped Technical Skills block (Languages, Frameworks, Databases, Tools).",
      exampleImprovement: "Languages: [Language 1, Language 2] | Frameworks: [Framework 1] | Databases: [DB] | Tools: [Git, Docker]",
      expectedBenefit: "Improves automated skill extraction accuracy and quick recruiter scanning.",
    });
  }

  if (!blockByKey.get("education")?.present) {
    recommendations.push({
      id: "missing-education",
      priority: "HIGH",
      issue: "Education details not clearly structured",
      whyItMatters: "Campus placement teams filter candidates by degree, branch, graduation year, and CGPA.",
      section: "Education",
      existingEvidence: "No Education heading detected.",
      recommendedCorrection: "Add an Education section with your degree, major, college, graduation year, and CGPA/percentage.",
      exampleImprovement: "[Degree] in [Branch], [University/College] ([Start Year]–[Graduation Year]) | CGPA: [X.XX/10]",
      expectedBenefit: "Satisfies placement eligibility screening checks cleanly.",
    });
  }

  if (!blockByKey.get("summary")?.present && !blockByKey.get("objective")?.present) {
    recommendations.push({
      id: "weak-summary",
      priority: "MEDIUM",
      issue: "Missing Professional Summary or Career Objective",
      whyItMatters: "A concise header summary immediately aligns your background with the role you are applying for.",
      section: "Professional summary",
      existingEvidence: "Neither Summary nor Objective heading was found.",
      recommendedCorrection: "Add a 2–3 sentence summary naming your target role, core technologies, and strongest project focus.",
      exampleImprovement: "[Year/Degree] Computer Science student targeting [Target Role] internships, experienced in [2-3 core skills] through [project/internship focus].",
      expectedBenefit: "Improves first-impression clarity in the top third of the page.",
    });
  }

  if (!contactInfo.githubUrl || !contactInfo.linkedinUrl) {
    recommendations.push({
      id: "missing-links",
      priority: "MEDIUM",
      issue: "Missing GitHub or LinkedIn profile link",
      whyItMatters: "Hiring managers verify code quality on GitHub and career history on LinkedIn.",
      section: "Contact information",
      existingEvidence: [
        contactInfo.githubUrl ? "GitHub detected" : "GitHub URL missing",
        contactInfo.linkedinUrl ? "LinkedIn detected" : "LinkedIn URL missing",
      ].join(" · "),
      recommendedCorrection: "Add clickable, clean GitHub and LinkedIn URLs in your resume header.",
      exampleImprovement: "GitHub: https://github.com/[username] | LinkedIn: https://linkedin.com/in/[handle]",
      expectedBenefit: "Connects resume claims directly to verifiable repositories and profile evidence.",
    });
  }

  if (bulletLines.length < 4 || actionVerbCount < 3) {
    recommendations.push({
      id: "bullet-structure",
      priority: "MEDIUM",
      issue: "Weak bullet-point structure or low action-verb density",
      whyItMatters: "Paragraph-heavy resumes are harder for ATS and busy engineers to skim in 10 seconds.",
      section: "Projects / Experience",
      existingEvidence: `Detected ${bulletLines.length} bullet lines and ${actionVerbCount} strong action verbs.`,
      recommendedCorrection: "Convert narrative paragraphs into concise 1–2 line bullets starting with strong engineering verbs.",
      exampleImprovement: "Implemented [feature] using [technology], improving [metric or workflow] for [target users].",
      expectedBenefit: "Increases readability and highlights ownership clearly.",
    });
  }

  if (repeatedWarnings.length > 0) {
    recommendations.push({
      id: "repeated-keywords",
      priority: "MEDIUM",
      issue: "Repeated keyword density warning",
      whyItMatters: "Over-repeating a single keyword can look like keyword stuffing to technical reviewers.",
      section: "Keyword balance",
      existingEvidence: repeatedWarnings.map((item) => `${item.keyword} (${item.count}x)`).join(", "),
      recommendedCorrection: "Keep repeated skills concise in the Skills list and mention them naturally where they describe real work.",
      exampleImprovement: "Replace repetitive mentions with specific implementation details (e.g., schema design, API auth, testing).",
      expectedBenefit: "Keeps the resume natural and recruiter-friendly.",
    });
  }

  if (!blockByKey.get("certifications")?.present && !blockByKey.get("achievements")?.present) {
    recommendations.push({
      id: "optional-proof",
      priority: "OPTIONAL",
      issue: "Add verified certifications or technical achievements if applicable",
      whyItMatters: "Hackathons, coding contest ranks, or recognized certifications differentiate entry-level applicants.",
      section: "Certifications / Achievements",
      existingEvidence: "No Certifications or Achievements section detected.",
      recommendedCorrection: "Include only real, verifiable certifications or competition results.",
      exampleImprovement: "[Certification Name] — [Issuer] ([Year]) | [Hackathon/Contest Achievement]",
      expectedBenefit: "Adds extra signal alongside projects and coursework.",
    });
  }

  const interpretation = interpretAtsScore(overallAtsScore, mode);
  const methodologyNote = mode === "TARGET_ROLE" && targetRole
    ? "Target-role ATS score combines required skill overlap (60%) and core section completeness (40%). Diagnostic dimension bars below evaluate content, readability, structure, and keyword depth."
    : "General ATS score evaluates section completeness, canonical skill breadth, keyword balance, content quality, readability, and formatting without assuming a single role.";

  return {
    mode,
    overallAtsScore,
    analyzedAt: persisted?.updatedAt
      ? new Date(persisted.updatedAt).toISOString()
      : persisted?.createdAt
        ? new Date(persisted.createdAt).toISOString()
        : null,
    scoreInterpretation: {
      ...interpretation,
      methodologyNote,
      limitations: [
        "ATS analysis evaluates extracted text only; visual layout, fonts, and embedded images are not rendered.",
        "Detected skills are self-reported resume mentions and do not replace verified CareerForge assessments.",
        "Fill in all [placeholder] details truthfully before editing your local PDF or DOCX.",
      ],
    },
    roleMatch: targetRole
      ? {
          targetRoleId: targetRole.id,
          targetRoleTitle: targetRole.title,
          domain: targetRole.domain ?? null,
          roleMatchPercentage: requiredSkills.length
            ? Math.round((matchedRoleSkills.length / requiredSkills.length) * 100)
            : 0,
          matchedSkills: matchedRoleSkills,
          missingSkills: missingRoleSkills,
          note: "Resume role match reflects skills detected in this document vs role requirements; CareerFit evaluates your full CareerForge profile.",
        }
      : null,
    dimensions,
    contactInfo,
    sections,
    skillsAnalysis: {
      detectedSkills: detectedSkillRecords,
      matchedRoleSkills,
      missingRoleSkills,
      uncertainMatches: detectedSkillRecords
        .filter((skill) => skill.matchType === "UNCERTAIN")
        .map((skill) => skill.name),
      evidenceNotice: "Resume mentions contribute self-reported evidence only and never alter declared or assessed skill levels.",
    },
    keywordAnalysis: {
      detectedKeywords,
      missingKeywords: missingRoleSkills.map((skill) => ({
        keyword: skill,
        relevance: targetRole ? `Listed requirement for ${targetRole.title}` : "Relevant technical keyword",
        suggestedPlacement: "Technical Skills list and 1–2 concrete Project or Experience bullets",
      })),
      repeatedWarnings,
      coveragePercentage: requiredSkills.length > 0
        ? Math.round((matchedRoleSkills.length / requiredSkills.length) * 100)
        : null,
    },
    recommendations,
    summaries: {
      educationSummary: persisted?.educationSummary ?? summarizeSectionText(blockByKey.get("education")),
      experienceSummary: persisted?.experienceSummary ?? (
        summarizeSectionText(blockByKey.get("experience")) ?? summarizeSectionText(blockByKey.get("internships"))
      ),
      projectSummary: persisted?.projectSummary ?? summarizeSectionText(blockByKey.get("projects")),
    },
    extractionQuality: quality,
    textAvailableForInspection: true,
  };
}

export function compareResumeVersions(input: {
  previous: {
    id: string;
    fileName: string;
    targetCareerTitle: string | null;
    analysis: DetailedResumeAnalysis;
  };
  current: {
    id: string;
    fileName: string;
    targetCareerTitle: string | null;
    analysis: DetailedResumeAnalysis;
  };
}): ResumeVersionComparison {
  const { previous, current } = input;
  const prevScore = previous.analysis.overallAtsScore;
  const currScore = current.analysis.overallAtsScore;
  const comparableRubric = previous.analysis.mode === current.analysis.mode &&
    previous.targetCareerTitle === current.targetCareerTitle;

  const comparisonNotes: string[] = [];
  if (previous.analysis.mode !== current.analysis.mode) {
    comparisonNotes.push(
      `Analysis mode changed (${previous.analysis.mode} -> ${current.analysis.mode}); raw ATS scores are not directly equivalent.`,
    );
  }
  if (previous.targetCareerTitle !== current.targetCareerTitle) {
    comparisonNotes.push(
      `Target career changed (${previous.targetCareerTitle ?? "General"} -> ${current.targetCareerTitle ?? "General"}). Compare skill deltas in context.`,
    );
  }

  const prevSkills = new Set(previous.analysis.skillsAnalysis.detectedSkills.map((s) => s.name));
  const currSkills = new Set(current.analysis.skillsAnalysis.detectedSkills.map((s) => s.name));
  const addedSkills = [...currSkills].filter((skill) => !prevSkills.has(skill));
  const removedSkills = [...prevSkills].filter((skill) => !currSkills.has(skill));

  const prevSections = new Set(previous.analysis.sections.filter((s) => s.present).map((s) => s.name));
  const currSections = new Set(current.analysis.sections.filter((s) => s.present).map((s) => s.name));
  const addedSections = [...currSections].filter((section) => !prevSections.has(section));
  const removedSections = [...prevSections].filter((section) => !currSections.has(section));

  const prevKeywords = new Set(previous.analysis.keywordAnalysis.detectedKeywords.map((k) => k.keyword));
  const currKeywords = new Set(current.analysis.keywordAnalysis.detectedKeywords.map((k) => k.keyword));
  const addedKeywords = [...currKeywords].filter((kw) => !prevKeywords.has(kw));
  const removedKeywords = [...prevKeywords].filter((kw) => !currKeywords.has(kw));

  const currIssues = new Set(current.analysis.recommendations.map((rec) => rec.issue));
  const resolvedRecommendationIssues = previous.analysis.recommendations
    .map((rec) => rec.issue)
    .filter((issue) => !currIssues.has(issue));
  const remainingRecommendationIssues = current.analysis.recommendations.map((rec) => rec.issue);

  return {
    previousResumeId: previous.id,
    currentResumeId: current.id,
    previousFileName: previous.fileName,
    currentFileName: current.fileName,
    previousAtsScore: prevScore,
    currentAtsScore: currScore,
    scoreDelta: prevScore !== null && currScore !== null ? currScore - prevScore : null,
    comparableRubric,
    comparisonNotes,
    addedSkills,
    removedSkills,
    addedSections,
    removedSections,
    addedKeywords,
    removedKeywords,
    resolvedRecommendationIssues,
    remainingRecommendationIssues,
  };
}
