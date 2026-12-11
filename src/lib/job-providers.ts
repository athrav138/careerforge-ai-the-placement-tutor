import "server-only";

import {
  normalizeArbeitnowJob,
  normalizeRemotiveJob,
  type NormalizedJobListing,
} from "@/lib/job-provider-fields";

// Public job-board providers. Both expose free, keyless JSON feeds:
//   - Remotive:  https://remotive.com/api/remote-jobs
//   - Arbeitnow: https://www.arbeitnow.com/api/job-board-api
// We store the provider's original application URL, attribute the source,
// and treat all listing content as untrusted input (sanitized, never rendered as HTML).
// Field-level normalization lives in job-provider-fields.ts (pure, testable).

export type { NormalizedJobListing } from "@/lib/job-provider-fields";
export { sanitizeJobHtml } from "@/lib/job-provider-fields";

export type ProviderResult = {
  source: string;
  fetched: number;
  listings: NormalizedJobListing[];
  error: string | null;
};

const FETCH_TIMEOUT_MS = 15_000;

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
    const listings = jobs
      .map(normalizeRemotiveJob)
      .filter((listing): listing is NormalizedJobListing => listing !== null);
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
    const listings = jobs
      .map(normalizeArbeitnowJob)
      .filter((listing): listing is NormalizedJobListing => listing !== null);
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
