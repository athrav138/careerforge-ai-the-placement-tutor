import "server-only";

// Public job-board providers. Both expose free, keyless JSON feeds:
//   - Remotive:  https://remotive.com/api/remote-jobs
//   - Arbeitnow: https://www.arbeitnow.com/api/job-board-api
// We store the provider's original application URL, attribute the source,
// and treat all listing content as untrusted input (sanitized, never rendered as HTML).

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

export type ProviderResult = {
  source: string;
  fetched: number;
  listings: NormalizedJobListing[];
  error: string | null;
};

const FETCH_TIMEOUT_MS = 15_000;
const MAX_DESCRIPTION_LENGTH = 12_000;
const MAX_SKILLS = 15;

function cleanText(value: unknown, max = 500): string | null {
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

function validHttpUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

function normalizeSkills(tags: unknown): string[] {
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

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { Accept: "application/json", "User-Agent": "CareerForgeAI/1.0 (+job-matching)" },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Provider responded ${response.status}`);
  return response.json();
}

async function fetchRemotive(): Promise<ProviderResult> {
  const source = "REMOTIVE";
  try {
    const data = (await fetchJson("https://remotive.com/api/remote-jobs?limit=200")) as {
      jobs?: unknown[];
    };
    const jobs = Array.isArray(data.jobs) ? data.jobs : [];
    const listings: NormalizedJobListing[] = [];
    for (const job of jobs) {
      if (!job || typeof job !== "object") continue;
      const record = job as Record<string, unknown>;
      const externalId = cleanText(record.id, 60);
      const title = cleanText(record.title, 200);
      const company = cleanText(record.company_name, 200);
      const applicationUrl = validHttpUrl(record.url);
      if (!externalId || !title || !company || !applicationUrl) continue;
      listings.push({
        source,
        externalId,
        title,
        company,
        location: cleanText(record.candidate_required_location, 200),
        workMode: "REMOTE",
        employmentType: mapEmploymentType(record.job_type),
        experienceLevel: null,
        description: sanitizeJobHtml(record.description),
        requiredSkills: normalizeSkills(record.tags),
        preferredSkills: [],
        educationLevel: null,
        salaryText: cleanText(record.salary, 200),
        applicationUrl,
        publishedAt: (() => {
          const raw = cleanText(record.publication_date, 60);
          if (!raw) return null;
          const parsed = new Date(raw);
          return Number.isNaN(parsed.getTime()) ? null : parsed;
        })(),
      });
    }
    return { source, fetched: jobs.length, listings, error: null };
  } catch (error) {
    return {
      source,
      fetched: 0,
      listings: [],
      error: error instanceof Error ? error.message : "Fetch failed",
    };
  }
}

async function fetchArbeitnow(): Promise<ProviderResult> {
  const source = "ARBEITNOW";
  try {
    const data = (await fetchJson("https://www.arbeitnow.com/api/job-board-api")) as {
      data?: unknown[];
    };
    const jobs = Array.isArray(data.data) ? data.data : [];
    const listings: NormalizedJobListing[] = [];
    for (const job of jobs) {
      if (!job || typeof job !== "object") continue;
      const record = job as Record<string, unknown>;
      const externalId = cleanText(record.slug, 120);
      const title = cleanText(record.title, 200);
      const company = cleanText(record.company_name, 200);
      const applicationUrl = validHttpUrl(record.url);
      if (!externalId || !title || !company || !applicationUrl) continue;
      const jobTypes = Array.isArray(record.job_types) ? record.job_types : [];
      const location = cleanText(record.location, 200);
      listings.push({
        source,
        externalId,
        title,
        company,
        location,
        workMode: mapWorkMode(record.remote, location),
        employmentType: mapEmploymentType(jobTypes[0]),
        experienceLevel: null,
        description: sanitizeJobHtml(record.description),
        requiredSkills: normalizeSkills(record.tags),
        preferredSkills: [],
        educationLevel: null,
        salaryText: null,
        applicationUrl,
        publishedAt: (() => {
          const raw = record.created_at;
          const parsed = typeof raw === "number" ? new Date(raw * 1000) : null;
          return parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
        })(),
      });
    }
    return { source, fetched: jobs.length, listings, error: null };
  } catch (error) {
    return {
      source,
      fetched: 0,
      listings: [],
      error: error instanceof Error ? error.message : "Fetch failed",
    };
  }
}

export async function fetchAllProviders(): Promise<ProviderResult[]> {
  return Promise.all([fetchRemotive(), fetchArbeitnow()]);
}
