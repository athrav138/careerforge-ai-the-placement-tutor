// Pure normalization helpers for job provider payloads. Kept free of
// server-only/network imports so both the sync pipeline and local tests can
// exercise the exact production mapping.

import { canonicalizeSkillKey, extractSkillsFromText } from "./skill-normalization";

export type NormalizedJobListing = {
  source: string;
  externalId: string;
  title: string;
  company: string;
  location: string | null;
  workMode: string | null;
  employmentType: string | null;
  experienceLevel: string | null;
  description: string | null;
  requiredSkills: string[];
  preferredSkills: string[];
  educationLevel: string | null;
  salaryText: string | null;
  applicationUrl: string;
  publishedAt: Date | null;
};

const MAX_DESCRIPTION_LENGTH = 12_000;
const MAX_SKILLS = 15;

export function cleanText(value: unknown, max = 500): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (!cleaned) return null;
  return cleaned.slice(0, max);
}

export function sanitizeJobHtml(html: unknown): string | null {
  if (typeof html !== "string" || !html.trim()) return null;
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => {
      const parsed = Number.parseInt(code, 10);
      return Number.isFinite(parsed) && parsed > 0 && parsed < 0x110000
        ? String.fromCodePoint(parsed)
        : " ";
    })
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return null;
  return text.slice(0, MAX_DESCRIPTION_LENGTH);
}

export function validHttpUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function normalizeSkills(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const skills: string[] = [];
  for (const tag of tags) {
    const name = cleanText(tag, 80);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    skills.push(name);
    if (skills.length >= MAX_SKILLS) break;
  }
  return skills;
}

function mapEmploymentType(value: unknown): string | null {
  const raw = cleanText(value, 60)?.toUpperCase().replace(/[\s-]+/g, "_");
  if (!raw) return null;
  if (raw.includes("INTERNSHIP") || raw.includes("INTERN")) return "INTERNSHIP";
  if (raw.includes("PART")) return "PART_TIME";
  if (raw.includes("CONTRACT") || raw.includes("FREELANCE") || raw.includes("TEMP")) return "CONTRACT";
  if (raw.includes("FULL")) return "FULL_TIME";
  return "OTHER";
}

function mapWorkMode(remote: unknown, location?: string | null): string | null {
  if (remote === true || remote === "true") return "REMOTE";
  const loc = (location ?? "").toLowerCase();
  if (loc.includes("remote")) return "REMOTE";
  if (loc.includes("hybrid")) return "HYBRID";
  return null;
}

function parsePublishedAt(value: unknown): Date | null {
  if (typeof value === "number") {
    const parsed = new Date(value * 1000);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const raw = cleanText(value, 60);
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function mergeExtractedJobSkills(
  tagSkills: string[],
  title: string,
  description: string | null,
): { requiredSkills: string[]; preferredSkills: string[] } {
  const extracted = extractSkillsFromText(`${title} ${description ?? ""}`, MAX_SKILLS);
  if (tagSkills.length === 0) {
    return { requiredSkills: extracted, preferredSkills: [] };
  }
  const requiredKeys = new Set(tagSkills.map(canonicalizeSkillKey).filter(Boolean));
  const preferredSkills = extracted
    .filter((skill) => !requiredKeys.has(canonicalizeSkillKey(skill)))
    .slice(0, MAX_SKILLS);
  return { requiredSkills: tagSkills, preferredSkills };
}

export function normalizeRemotiveJob(job: unknown): NormalizedJobListing | null {
  if (!job || typeof job !== "object") return null;
  const record = job as Record<string, unknown>;
  // Remotive emits numeric ids; externalId must be a string.
  const externalId = cleanText(
    typeof record.id === "number" ? String(record.id) : record.id,
    60,
  );
  const title = cleanText(record.title, 200);
  const company = cleanText(record.company_name, 200);
  const applicationUrl = validHttpUrl(record.url);
  if (!externalId || !title || !company || !applicationUrl) return null;
  const description = sanitizeJobHtml(record.description);
  const { requiredSkills, preferredSkills } = mergeExtractedJobSkills(
    normalizeSkills(record.tags),
    title,
    description,
  );
  return {
    source: "REMOTIVE",
    externalId,
    title,
    company,
    location: cleanText(record.candidate_required_location, 200),
    workMode: "REMOTE",
    employmentType: mapEmploymentType(record.job_type),
    experienceLevel: null,
    description,
    requiredSkills,
    preferredSkills,
    educationLevel: null,
    salaryText: cleanText(record.salary, 200),
    applicationUrl,
    publishedAt: parsePublishedAt(record.publication_date),
  };
}

export function normalizeArbeitnowJob(job: unknown): NormalizedJobListing | null {
  if (!job || typeof job !== "object") return null;
  const record = job as Record<string, unknown>;
  const externalId = cleanText(record.slug, 120);
  const title = cleanText(record.title, 200);
  const company = cleanText(record.company_name, 200);
  const applicationUrl = validHttpUrl(record.url);
  if (!externalId || !title || !company || !applicationUrl) return null;
  const jobTypes = Array.isArray(record.job_types) ? record.job_types : [];
  const location = cleanText(record.location, 200);
  const description = sanitizeJobHtml(record.description);
  const { requiredSkills, preferredSkills } = mergeExtractedJobSkills(
    normalizeSkills(record.tags),
    title,
    description,
  );
  return {
    source: "ARBEITNOW",
    externalId,
    title,
    company,
    location,
    workMode: mapWorkMode(record.remote, location),
    employmentType: mapEmploymentType(jobTypes[0]),
    experienceLevel: null,
    description,
    requiredSkills,
    preferredSkills,
    educationLevel: null,
    salaryText: null,
    applicationUrl,
    publishedAt: parsePublishedAt(record.created_at),
  };
}
