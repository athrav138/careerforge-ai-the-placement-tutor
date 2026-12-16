// Pure GitHub HTTP core — no server-only imports so pagination and rate-limit
// behavior are unit-testable with a mocked fetch. The access token is only
// ever placed in the Authorization header; it is never logged or returned.

export class GitHubApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "GitHubApiError";
  }
}

export class GitHubRateLimitError extends GitHubApiError {
  resetAt?: Date;
  constructor(retryAfterSeconds: number, resetAt?: Date) {
    super(`GitHub API rate limit exceeded. Retry after ${retryAfterSeconds}s.`, 429, retryAfterSeconds);
    this.name = "GitHubRateLimitError";
    this.resetAt = resetAt;
  }
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

const API_BASE = "https://api.github.com";
const MAX_RETRIES = 3;
const MAX_WAIT_MS = 30_000;
export const MAX_COLLECTION_PAGES = 50;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function jitter(ms: number): number {
  return ms + Math.floor(Math.random() * Math.min(ms, 500));
}

function isRateLimited(response: Response): boolean {
  if (response.status === 429) return true;
  if (response.status === 403) {
    const remaining = response.headers.get("x-ratelimit-remaining");
    return remaining === "0" || response.headers.get("retry-after") != null;
  }
  return false;
}

function retryAfterSeconds(response: Response): number {
  const retryAfter = response.headers.get("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
  }
  const reset = response.headers.get("x-ratelimit-reset");
  if (reset) {
    const resetMs = Number(reset) * 1000 - Date.now();
    if (Number.isFinite(resetMs) && resetMs > 0) return Math.ceil(resetMs / 1000);
  }
  return 60;
}

/** Single GitHub API request with rate-limit retry and transient backoff. */
export async function githubRequest<T>(
  accessToken: string,
  endpoint: string,
  fetchImpl: FetchLike = fetch,
): Promise<T> {
  let attempt = 0;
  for (;;) {
    let response: Response;
    try {
      response = await fetchImpl(`${API_BASE}${endpoint}`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "CareerForge-AI",
        },
      });
    } catch {
      if (attempt >= MAX_RETRIES) throw new GitHubApiError("GitHub API network request failed after retries.", 0);
      await sleep(jitter(500 * 2 ** attempt));
      attempt += 1;
      continue;
    }

    if (isRateLimited(response)) {
      const wait = retryAfterSeconds(response);
      if (attempt >= MAX_RETRIES || wait * 1000 > MAX_WAIT_MS) {
        const resetHeader = response.headers.get("x-ratelimit-reset");
        const resetAt = resetHeader ? new Date(Number(resetHeader) * 1000) : undefined;
        throw new GitHubRateLimitError(wait, resetAt);
      }
      await sleep(jitter(Math.min(wait, MAX_WAIT_MS / (MAX_RETRIES + 1))));
      attempt += 1;
      continue;
    }

    if (response.status >= 500 && attempt < MAX_RETRIES) {
      await sleep(jitter(500 * 2 ** attempt));
      attempt += 1;
      continue;
    }

    if (!response.ok) {
      throw new GitHubApiError(`GitHub API error: ${response.status}.`, response.status);
    }

    return response.json();
  }
}

/**
 * Paginate a GitHub collection endpoint (per_page=100) until a short or empty
 * page. Throws on any failed page — callers must treat a throw as "listing
 * incomplete" and must not interpret it as an empty result.
 */
export async function paginateGitHub<T>(
  accessToken: string,
  endpoint: string,
  fetchImpl: FetchLike = fetch,
): Promise<T[]> {
  const items: T[] = [];
  const separator = endpoint.includes("?") ? "&" : "?";
  for (let page = 1; page <= MAX_COLLECTION_PAGES; page += 1) {
    const batch = await githubRequest<T[]>(accessToken, `${endpoint}${separator}per_page=100&page=${page}`, fetchImpl);
    if (!Array.isArray(batch) || batch.length === 0) break;
    items.push(...batch);
    if (batch.length < 100) break;
    if (page === MAX_COLLECTION_PAGES) {
      throw new GitHubApiError(`GitHub collection exceeded the ${MAX_COLLECTION_PAGES}-page safety limit.`, 502);
    }
  }
  return items;
}
