import { expect, test } from "@playwright/test";
import { createOAuthState, verifyOAuthState, GITHUB_STATE_MAX_AGE_SECONDS } from "../../src/lib/github-oauth-state";
import { paginateGitHub, GitHubApiError, GitHubRateLimitError, githubRequest } from "../../src/lib/github-api";

// Deterministic 32-byte base64 key for state signing tests.
process.env.GITHUB_TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

test.describe("OAuth state verification", () => {
  test("accepts a freshly issued state + cookie pair", () => {
    const { state, cookieValue } = createOAuthState();
    expect(verifyOAuthState(state, cookieValue)).toBe(true);
  });

  test("rejects missing cookie, missing state, and malformed values", () => {
    const { state, cookieValue } = createOAuthState();
    expect(verifyOAuthState(state, undefined)).toBe(false);
    expect(verifyOAuthState("", cookieValue)).toBe(false);
    expect(verifyOAuthState(state, "")).toBe(false);
    expect(verifyOAuthState(state, "garbage")).toBe(false);
    expect(verifyOAuthState(state, "a.b.c.d")).toBe(false);
    expect(verifyOAuthState(state, "..")).toBe(false);
  });

  test("rejects a mismatched state parameter", () => {
    const { cookieValue } = createOAuthState();
    const other = createOAuthState();
    expect(verifyOAuthState(other.state, cookieValue)).toBe(false);
  });

  test("rejects tampered signatures and payloads", () => {
    const { state, cookieValue } = createOAuthState();
    const [nonce, issuedAt, sig] = cookieValue.split(".");
    expect(verifyOAuthState(state, `${nonce}.${issuedAt}.${"0".repeat(64)}`)).toBe(false);
    expect(verifyOAuthState(state, `${nonce}x.${issuedAt}.${sig}`)).toBe(false);
    expect(verifyOAuthState(`${nonce}x.${issuedAt}`, cookieValue)).toBe(false);
  });

  test("rejects expired state", () => {
    const { state, cookieValue } = createOAuthState();
    const [nonce, , sig] = cookieValue.split(".");
    const staleIssuedAt = (Date.now() - (GITHUB_STATE_MAX_AGE_SECONDS + 5) * 1000).toString();
    // Recompute a valid signature for the stale timestamp using the same key.
    const { createHmac } = require("node:crypto") as typeof import("node:crypto");
    const key = process.env.GITHUB_TOKEN_ENCRYPTION_KEY!;
    const staleSig = createHmac("sha256", key).update(`${nonce}.${staleIssuedAt}`).digest("hex");
    const staleCookie = `${nonce}.${staleIssuedAt}.${staleSig}`;
    const staleState = `${nonce}.${staleIssuedAt}`;
    expect(verifyOAuthState(staleState, staleCookie)).toBe(false);
    // And the fresh pair still works.
    expect(verifyOAuthState(state, cookieValue)).toBe(true);
    void sig;
  });
});

test.describe("GitHub pagination", () => {
  const repo = (id: number) => ({ id, name: `repo-${id}`, full_name: `u/repo-${id}` });

  test("collects multiple pages until a short page", async () => {
    const pages: Record<string, unknown[]> = {
      "page=1": Array.from({ length: 100 }, (_, i) => repo(i)),
      "page=2": Array.from({ length: 37 }, (_, i) => repo(100 + i)),
    };
    const fetchImpl = async (url: string) => {
      const page = url.match(/[?&]page=(\d+)/)?.[1] ?? "1";
      return jsonResponse(pages[`page=${page}`] ?? []);
    };
    const items = await paginateGitHub("token", "/user/repos?visibility=all", fetchImpl);
    expect(items).toHaveLength(137);
  });

  test("returns empty array for a genuinely empty account", async () => {
    const fetchImpl = async () => jsonResponse([]);
    const items = await paginateGitHub("token", "/user/repos", fetchImpl);
    expect(items).toHaveLength(0);
  });

  test("a 403 on page 2 throws — never returns a partial listing", async () => {
    const fetchImpl = async (url: string) => {
      if (url.includes("page=2")) return jsonResponse({ message: "Forbidden" }, 403);
      return jsonResponse(Array.from({ length: 100 }, (_, i) => repo(i)));
    };
    await expect(paginateGitHub("token", "/user/repos", fetchImpl)).rejects.toBeInstanceOf(GitHubApiError);
  });

  test("a network failure mid-pagination throws", async () => {
    let calls = 0;
    const fetchImpl = async () => {
      calls += 1;
      if (calls === 2) throw new Error("socket hangup");
      return jsonResponse(Array.from({ length: 100 }, (_, i) => repo(i)));
    };
    await expect(paginateGitHub("token", "/user/repos", fetchImpl)).rejects.toThrow("socket hangup");
  });

  test("rate-limit with long Retry-After throws GitHubRateLimitError", async () => {
    const fetchImpl = async () =>
      jsonResponse({ message: "rate limited" }, 403, { "retry-after": "120", "x-ratelimit-remaining": "0" });
    await expect(githubRequest("token", "/user", fetchImpl)).rejects.toBeInstanceOf(GitHubRateLimitError);
  });

  test("sends the bearer token only in the Authorization header", async () => {
    let seenAuth: string | null = null;
    let seenUrl = "";
    const fetchImpl = async (url: string, init?: RequestInit) => {
      seenUrl = url;
      seenAuth = (init?.headers as Record<string, string>)?.Authorization ?? null;
      return jsonResponse({ login: "octocat" });
    };
    await githubRequest("SECRET_TOKEN", "/user", fetchImpl);
    expect(seenAuth).toBe("Bearer SECRET_TOKEN");
    expect(seenUrl).not.toContain("SECRET_TOKEN");
  });
});
