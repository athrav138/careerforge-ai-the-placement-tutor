export const LINKEDIN_IMPORT_LIMITS = {
  profileText: 5000,
  name: 160,
  headline: 220,
  location: 160,
  skillName: 100,
  skills: 100,
  experience: 50,
  education: 30,
  itemText: 4000,
} as const;

export type LinkedInImportSource =
  | "LINKEDIN_API"
  | "USER_SUBMITTED"
  | "USER_DOCUMENT_IMPORT"
  | "AI_INFERRED"
  | "OTHER_SUPPORTED_SOURCE";

export type LinkedInImportSkill = {
  name: string;
  proficiency?: string;
  endorsements?: number;
};

export type LinkedInImportExperience = {
  company: string;
  title: string;
  employmentType?: string;
  description?: string;
  responsibilities?: string;
  skillsUsed?: string[];
  location?: string;
  startDate?: string;
  endDate?: string;
  isCurrent?: boolean;
};

export type LinkedInImportEducation = {
  institution: string;
  degree?: string;
  field?: string;
  grade?: string;
  activities?: string;
  description?: string;
  startDate?: string;
  endDate?: string;
};

export type LinkedInImportPayload = {
  profileUrl: string;
  name?: string;
  headline?: string;
  about?: string;
  currentDesignation?: string;
  location?: string;
  industry?: string;
  skills?: LinkedInImportSkill[];
  experience?: LinkedInImportExperience[];
  education?: LinkedInImportEducation[];
  /** Reserved for later phases; this phase does not persist these categories. */
  projects?: unknown[];
  certifications?: unknown[];
  achievements?: unknown[];
  publications?: unknown[];
  posts?: unknown[];
};

export type ImportValidationIssue = { field: string; message: string };
export type ImportValidationResult =
  | { ok: true; data: LinkedInImportPayload; issues: ImportValidationIssue[] }
  | { ok: false; issues: ImportValidationIssue[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function cleanText(
  value: unknown,
  field: string,
  maxLength: number,
  issues: ImportValidationIssue[],
): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") {
    issues.push({ field, message: "Must be text." });
    return undefined;
  }
  const text = value.trim();
  if (text.length > maxLength) {
    issues.push({ field, message: `Must be ${maxLength} characters or fewer.` });
    return undefined;
  }
  return text || undefined;
}

export function normalizeLinkedInProfileUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 300) return null;
  const raw = value.trim();
  if (!raw || /[\u0000-\u0020\\]/.test(raw)) return null;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) return null;
  if (parsed.hostname.toLowerCase() !== "linkedin.com" && parsed.hostname.toLowerCase() !== "www.linkedin.com") return null;
  if (parsed.search || parsed.hash) return null;
  const match = parsed.pathname.match(/^\/in\/([A-Za-z0-9][A-Za-z0-9_-]{1,99})\/?$/);
  if (!match) return null;
  return `https://www.linkedin.com/in/${match[1]}`;
}

function parseDate(
  value: unknown,
  field: string,
  issues: ImportValidationIssue[],
): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    issues.push({ field, message: "Use a valid date in YYYY-MM-DD format." });
    return undefined;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    issues.push({ field, message: "Use a valid calendar date." });
    return undefined;
  }
  return value;
}

function validateList<T>(
  value: unknown,
  field: string,
  limit: number,
  issues: ImportValidationIssue[],
  parse: (item: unknown, itemField: string) => T | undefined,
): T[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) {
    issues.push({ field, message: "Must be a list." });
    return undefined;
  }
  if (value.length > limit) issues.push({ field, message: `Must contain ${limit} items or fewer.` });
  const parsed: T[] = [];
  value.slice(0, limit).forEach((item, index) => {
    const result = parse(item, `${field}.${index}`);
    if (result !== undefined) parsed.push(result);
  });
  return parsed;
}

export function validateLinkedInImportPayload(input: unknown): ImportValidationResult {
  if (!isRecord(input)) return { ok: false, issues: [{ field: "body", message: "Expected an import object." }] };
  const issues: ImportValidationIssue[] = [];
  const profileUrl = normalizeLinkedInProfileUrl(input.profileUrl);
  if (!profileUrl) issues.push({ field: "profileUrl", message: "Enter a valid personal LinkedIn profile URL, such as https://www.linkedin.com/in/username/." });

  const name = cleanText(input.name, "name", LINKEDIN_IMPORT_LIMITS.name, issues);
  const headline = cleanText(input.headline, "headline", LINKEDIN_IMPORT_LIMITS.headline, issues);
  const about = cleanText(input.about, "about", LINKEDIN_IMPORT_LIMITS.profileText, issues);
  const currentDesignation = cleanText(input.currentDesignation, "currentDesignation", LINKEDIN_IMPORT_LIMITS.headline, issues);
  const location = cleanText(input.location, "location", LINKEDIN_IMPORT_LIMITS.location, issues);
  const industry = cleanText(input.industry, "industry", LINKEDIN_IMPORT_LIMITS.location, issues);

  const skills = validateList(input.skills, "skills", LINKEDIN_IMPORT_LIMITS.skills, issues, (item, field) => {
    if (!isRecord(item)) {
      issues.push({ field, message: "Skill must be an object." });
      return undefined;
    }
    const skillName = cleanText(item.name, `${field}.name`, LINKEDIN_IMPORT_LIMITS.skillName, issues);
    if (!skillName) {
      issues.push({ field: `${field}.name`, message: "Skill name is required." });
      return undefined;
    }
    let proficiency: string | undefined;
    if (item.proficiency !== undefined && item.proficiency !== "") {
      if (typeof item.proficiency !== "string" || !["BEGINNER", "INTERMEDIATE", "ADVANCED", "EXPERT"].includes(item.proficiency)) {
        issues.push({ field: `${field}.proficiency`, message: "Choose Beginner, Intermediate, Advanced, or Expert." });
      } else proficiency = item.proficiency;
    }
    let endorsements: number | undefined;
    if (item.endorsements !== undefined && item.endorsements !== "") {
      if (!Number.isInteger(item.endorsements) || (item.endorsements as number) < 0 || (item.endorsements as number) > 1000000) {
        issues.push({ field: `${field}.endorsements`, message: "Endorsements must be a whole number from 0 to 1,000,000." });
      } else endorsements = item.endorsements as number;
    }
    return { name: skillName, ...(proficiency ? { proficiency } : {}), ...(endorsements !== undefined ? { endorsements } : {}) };
  });

  const experience = validateList(input.experience, "experience", LINKEDIN_IMPORT_LIMITS.experience, issues, (item, field) => {
    if (!isRecord(item)) {
      issues.push({ field, message: "Experience must be an object." });
      return undefined;
    }
    const company = cleanText(item.company, `${field}.company`, 200, issues);
    const title = cleanText(item.title, `${field}.title`, 200, issues);
    if (!company && !title && Object.values(item).every((v) => v === "" || v === undefined || v === false || v === null)) return undefined;
    if (!company || !title) {
      issues.push({ field, message: "Organization and job title are required." });
      return undefined;
    }
    const startDate = parseDate(item.startDate, `${field}.startDate`, issues);
    const isCurrent = item.isCurrent === true;
    const endDate = isCurrent ? undefined : parseDate(item.endDate, `${field}.endDate`, issues);
    if (startDate && endDate && endDate < startDate) issues.push({ field, message: "End date must be on or after the start date." });
    if (item.isCurrent !== undefined && typeof item.isCurrent !== "boolean") issues.push({ field: `${field}.isCurrent`, message: "Must be true or false." });
    const employmentTypeInput = cleanText(item.employmentType, `${field}.employmentType`, 80, issues);
    const employmentType = employmentTypeInput?.toUpperCase().replace(/[\s-]+/g, "_");
    if (employmentType && !["FULL_TIME", "PART_TIME", "SELF_EMPLOYED", "FREELANCE", "CONTRACT", "INTERNSHIP", "APPRENTICESHIP", "SEASONAL", "OTHER"].includes(employmentType)) {
      issues.push({ field: `${field}.employmentType`, message: "Choose Full-time, Part-time, Self-employed, Freelance, Contract, Internship, Apprenticeship, Seasonal, or Other." });
    }
    const description = cleanText(item.description, `${field}.description`, LINKEDIN_IMPORT_LIMITS.itemText, issues);
    const responsibilities = cleanText(item.responsibilities, `${field}.responsibilities`, LINKEDIN_IMPORT_LIMITS.itemText, issues);
    const itemLocation = cleanText(item.location, `${field}.location`, LINKEDIN_IMPORT_LIMITS.location, issues);
    const skillsUsed = validateList(item.skillsUsed, `${field}.skillsUsed`, LINKEDIN_IMPORT_LIMITS.skills, issues, (skill, skillField) => {
      const text = cleanText(skill, skillField, LINKEDIN_IMPORT_LIMITS.skillName, issues);
      if (!text) issues.push({ field: skillField, message: "Skill name is required." });
      return text;
    });
    return { company, title, ...(employmentType ? { employmentType } : {}), ...(description ? { description } : {}), ...(responsibilities ? { responsibilities } : {}), ...(skillsUsed ? { skillsUsed } : {}), ...(itemLocation ? { location: itemLocation } : {}), ...(startDate ? { startDate } : {}), ...(endDate ? { endDate } : {}), ...(item.isCurrent !== undefined ? { isCurrent } : {}) };
  });

  const education = validateList(input.education, "education", LINKEDIN_IMPORT_LIMITS.education, issues, (item, field) => {
    if (!isRecord(item)) {
      issues.push({ field, message: "Education must be an object." });
      return undefined;
    }
    const institution = cleanText(item.institution, `${field}.institution`, 240, issues);
    if (!institution && Object.values(item).every((v) => v === "" || v === undefined || v === null)) return undefined;
    if (!institution) {
      issues.push({ field: `${field}.institution`, message: "Institution is required." });
      return undefined;
    }
    const startDate = parseDate(item.startDate, `${field}.startDate`, issues);
    const endDate = parseDate(item.endDate, `${field}.endDate`, issues);
    if (startDate && endDate && endDate < startDate) issues.push({ field, message: "End date must be on or after the start date." });
    const degree = cleanText(item.degree, `${field}.degree`, 160, issues);
    const fieldOfStudy = cleanText(item.field, `${field}.field`, 160, issues);
    const grade = cleanText(item.grade, `${field}.grade`, 100, issues);
    const activities = cleanText(item.activities, `${field}.activities`, LINKEDIN_IMPORT_LIMITS.itemText, issues);
    const description = cleanText(item.description, `${field}.description`, LINKEDIN_IMPORT_LIMITS.itemText, issues);
    return { institution, ...(degree ? { degree } : {}), ...(fieldOfStudy ? { field: fieldOfStudy } : {}), ...(grade ? { grade } : {}), ...(activities ? { activities } : {}), ...(description ? { description } : {}), ...(startDate ? { startDate } : {}), ...(endDate ? { endDate } : {}) };
  });

  for (const futureField of ["projects", "certifications", "achievements", "publications", "posts"] as const) {
    if (input[futureField] !== undefined && !Array.isArray(input[futureField])) issues.push({ field: futureField, message: "Must be a list." });
  }

  if (issues.length || !profileUrl) return { ok: false, issues };
  const data: LinkedInImportPayload = {
    profileUrl,
    ...(name ? { name } : {}),
    ...(headline ? { headline } : {}),
    ...(about ? { about } : {}),
    ...(currentDesignation ? { currentDesignation } : {}),
    ...(location ? { location } : {}),
    ...(industry ? { industry } : {}),
    ...(skills ? { skills } : {}),
    ...(experience ? { experience } : {}),
    ...(education ? { education } : {}),
  };
  return { ok: true, data, issues: [] };
}

export function normalizeDuplicateNames<T extends { name: string }>(items: T[]): { items: T[]; skipped: number } {
  const seen = new Set<string>();
  const unique = items.filter((item) => {
    const key = item.name.normalize("NFKC").trim().toLocaleLowerCase("en");
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { items: unique, skipped: items.length - unique.length };
}

export type CanonicalSkillCandidate = {
  id: string;
  name: string;
  aliases: string[];
};

export type LinkedInCanonicalSkillResolution =
  | { status: "MATCHED"; match: "CANONICAL" | "ALIAS"; skill: Pick<CanonicalSkillCandidate, "id" | "name"> }
  | { status: "UNMATCHED"; candidates: [] }
  | { status: "AMBIGUOUS"; candidates: Array<Pick<CanonicalSkillCandidate, "id" | "name">> };

const normalizeSkillName = (value: string) => value.normalize("NFKC").trim().replace(/\s+/gu, " ").toLocaleLowerCase("en");

/** Resolve a submitted LinkedIn name only when its canonical identity is unique. */
export function resolveLinkedInCanonicalSkill(
  submittedName: string,
  skills: CanonicalSkillCandidate[],
): LinkedInCanonicalSkillResolution {
  const normalizedName = normalizeSkillName(submittedName);
  const exactMatches = skills.filter((skill) => normalizeSkillName(skill.name) === normalizedName);
  if (exactMatches.length === 1) {
    return { status: "MATCHED", match: "CANONICAL", skill: { id: exactMatches[0].id, name: exactMatches[0].name } };
  }
  if (exactMatches.length > 1) {
    return {
      status: "AMBIGUOUS",
      candidates: exactMatches.map(({ id, name }) => ({ id, name })).sort((left, right) => left.id.localeCompare(right.id)),
    };
  }

  const aliasMatches = skills.filter((skill) =>
    skill.aliases.some((alias) => normalizeSkillName(alias) === normalizedName),
  );
  if (aliasMatches.length === 1) {
    return { status: "MATCHED", match: "ALIAS", skill: { id: aliasMatches[0].id, name: aliasMatches[0].name } };
  }
  if (aliasMatches.length > 1) {
    return {
      status: "AMBIGUOUS",
      candidates: aliasMatches.map(({ id, name }) => ({ id, name })).sort((left, right) => left.id.localeCompare(right.id)),
    };
  }
  return { status: "UNMATCHED", candidates: [] };
}
