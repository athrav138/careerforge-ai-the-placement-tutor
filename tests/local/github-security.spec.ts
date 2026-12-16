import { expect, test } from "@playwright/test";
import {
  createOAuthState,
  verifyOAuthState,
  verifyOAuthStateAndExtractPkce,
  deriveCodeChallenge,
  GITHUB_STATE_MAX_AGE_SECONDS,
} from "../../src/lib/github-oauth-state";
import { paginateGitHub, GitHubApiError, GitHubRateLimitError, githubRequest } from "../../src/lib/github-api";
import { GitHubClient } from "../../src/lib/github-client";
import { buildAuthorizeUrl, exchangeAuthorizationCode, refreshGitHubAppToken, type GitHubOAuthConfig } from "../../src/lib/github-oauth";

// Deterministic 32-byte base64 key for state signing tests.
process.env.GITHUB_TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

test.describe("OAuth state verification", () => {
  const profileId = "profile-1";
  test("accepts a freshly issued state + cookie pair", () => {
    const { state, cookieValue } = createOAuthState(profileId);
    expect(verifyOAuthState(state, cookieValue, profileId)).toBe(true);
  });

  test("rejects missing cookie, missing state, and malformed values", () => {
    const { state, cookieValue } = createOAuthState(profileId);
    expect(verifyOAuthState(state, undefined, profileId)).toBe(false);
    expect(verifyOAuthState("", cookieValue, profileId)).toBe(false);
    expect(verifyOAuthState(state, "", profileId)).toBe(false);
    expect(verifyOAuthState(state, "garbage", profileId)).toBe(false);
    expect(verifyOAuthState(state, "a.b.c.d.e", profileId)).toBe(false);
    expect(verifyOAuthState(state, "..", profileId)).toBe(false);
  });

  test("rejects a mismatched state parameter", () => {
    const { cookieValue } = createOAuthState(profileId);
    const other = createOAuthState(profileId);
    expect(verifyOAuthState(other.state, cookieValue, profileId)).toBe(false);
  });

  test("binds state to the authenticated CareerForge profile", () => {
    const { state, cookieValue } = createOAuthState(profileId);
    expect(verifyOAuthState(state, cookieValue, "another-profile")).toBe(false);
  });

  test("rejects tampered signatures and payloads", () => {
    const { state, cookieValue } = createOAuthState(profileId);
    const [nonce, issuedAt, boundProfile, challenge, encVerifier, sig] = cookieValue.split(".");
    expect(verifyOAuthState(state, `${nonce}.${issuedAt}.${boundProfile}.${challenge}.${encVerifier}.${"0".repeat(64)}`, profileId)).toBe(false);
    expect(verifyOAuthState(state, `${nonce}x.${issuedAt}.${boundProfile}.${challenge}.${encVerifier}.${sig}`, profileId)).toBe(false);
    expect(verifyOAuthState(`${nonce}x`, cookieValue, profileId)).toBe(false);
  });

  test("rejects expired state", () => {
    const { state, cookieValue } = createOAuthState(profileId);
    const [nonce, , boundProfile, challenge, encVerifier, sig] = cookieValue.split(".");
    const staleIssuedAt = (Date.now() - (GITHUB_STATE_MAX_AGE_SECONDS + 5) * 1000).toString();
    // Recompute a valid signature for the stale timestamp using the same key.
    const { createHmac } = require("node:crypto") as typeof import("node:crypto");
    const key = process.env.GITHUB_TOKEN_ENCRYPTION_KEY!;
    const staleSig = createHmac("sha256", key)
      .update(`${nonce}.${staleIssuedAt}.${boundProfile}.${challenge}.${encVerifier}`)
      .digest("hex");
    const staleCookie = `${nonce}.${staleIssuedAt}.${boundProfile}.${challenge}.${encVerifier}.${staleSig}`;
    expect(verifyOAuthState(state, staleCookie, profileId)).toBe(false);
    expect(verifyOAuthStateAndExtractPkce(state, staleCookie, profileId)).toEqual({ valid: false });
    // And the fresh pair still works.
    expect(verifyOAuthState(state, cookieValue, profileId)).toBe(true);
    void sig;
  });

  test("PKCE binds S256 challenge and encrypted verifier to the profile and rejects tampering", () => {
    const { state, codeChallenge, cookieValue } = createOAuthState(profileId);
    expect(codeChallenge).toMatch(/^[A-Za-z0-9\-_]{43}$/);
    const verified = verifyOAuthStateAndExtractPkce(state, cookieValue, profileId);
    expect(verified.valid).toBe(true);
    if (!verified.valid) return;
    expect(verified.codeChallenge).toBe(codeChallenge);
    expect(deriveCodeChallenge(verified.codeVerifier)).toBe(codeChallenge);
    // Plaintext verifier is never exposed in the cookie or state
    expect(cookieValue).not.toContain(verified.codeVerifier);
    expect(state).not.toContain(verified.codeVerifier);

    // Cross-profile use is rejected
    expect(verifyOAuthStateAndExtractPkce(state, cookieValue, "other-profile")).toEqual({ valid: false });

    // Mismatched challenge vs verifier (even if re-signed) is rejected
    const [nonce, issuedAt, boundProfile, , encVerifier] = cookieValue.split(".");
    const { createHmac } = require("node:crypto") as typeof import("node:crypto");
    const wrongChallenge = "A".repeat(43);
    const reSigned = createHmac("sha256", process.env.GITHUB_TOKEN_ENCRYPTION_KEY!)
      .update(`${nonce}.${issuedAt}.${boundProfile}.${wrongChallenge}.${encVerifier}`)
      .digest("hex");
    expect(
      verifyOAuthStateAndExtractPkce(state, `${nonce}.${issuedAt}.${boundProfile}.${wrongChallenge}.${encVerifier}.${reSigned}`, profileId),
    ).toEqual({ valid: false });

    // Tampered encrypted verifier (even if re-signed) is rejected
    const tamperedEnc = `${encVerifier.slice(0, -2)}AA`;
    const reSignedTampered = createHmac("sha256", process.env.GITHUB_TOKEN_ENCRYPTION_KEY!)
      .update(`${nonce}.${issuedAt}.${boundProfile}.${codeChallenge}.${tamperedEnc}`)
      .digest("hex");
    expect(
      verifyOAuthStateAndExtractPkce(state, `${nonce}.${issuedAt}.${boundProfile}.${codeChallenge}.${tamperedEnc}.${reSignedTampered}`, profileId),
    ).toEqual({ valid: false });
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
    await expect(paginateGitHub("token", "/user/repos", fetchImpl)).rejects.toThrow();
    expect(calls).toBeGreaterThan(1);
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

  test("does not leak provider response bodies in API errors", async () => {
    const fetchImpl = async () => jsonResponse({ message: "sensitive provider details" }, 422);
    await expect(githubRequest("token", "/user", fetchImpl)).rejects.toThrow("GitHub API error: 422.");
    await expect(githubRequest("token", "/user", fetchImpl)).rejects.not.toThrow("sensitive provider details");
  });

  test("lists owned public repositories only and rejects private or ambiguous payloads", async () => {
    const seen: string[] = [];
    const fetchImpl = async (url: string) => {
      seen.push(url);
      return jsonResponse([
        { id: 1, visibility: "public", private: false },
        { id: 2, visibility: "private", private: true },
        { id: 3, private: false },
      ]);
    };
    const client = new GitHubClient("token", fetchImpl);
    const repositories = await client.getPublicOwnedRepositories("octocat");
    expect(repositories.map((repo) => repo.id)).toEqual([1]);
    expect(seen[0]).toContain("/users/octocat/repos?type=owner&sort=updated");
    await expect(client.getPublicOwnedRepositories("octocat/other")).rejects.toThrow("Invalid GitHub username");
  });

  test("uses only GitHub App offline authorization without repository scopes and includes S256 PKCE", () => {
    const config: GitHubOAuthConfig = { clientId: "app-id", clientSecret: "app-secret", redirectUri: "https://careerforge.test/api/github/callback" };
    const { state, codeChallenge } = createOAuthState("profile-1");
    const url = new URL(buildAuthorizeUrl(config, state, codeChallenge));
    expect(url.searchParams.get("scope")).toBe("offline_access");
    expect(url.searchParams.get("scope")).not.toMatch(/repo|read:user/);
    expect(url.searchParams.get("state")).toBe(state);
    expect(url.searchParams.get("code_challenge")).toBe(codeChallenge);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
  });

  test("exchanges and rotates expiring GitHub App user tokens with PKCE code_verifier", async () => {
    const config: GitHubOAuthConfig = { clientId: "app-id", clientSecret: "app-secret", redirectUri: "https://careerforge.test/api/github/callback" };
    const payloads: Record<string, unknown>[] = [];
    const fetchImpl = async (_url: string, init?: RequestInit) => {
      payloads.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return jsonResponse({ access_token: "ghu_access", expires_in: 28800, refresh_token: "ghr_refresh", refresh_token_expires_in: 15897600, scope: "", token_type: "bearer" });
    };
    const verifier = "a".repeat(43);
    await expect(exchangeAuthorizationCode(config, "code", "", fetchImpl)).rejects.toThrow("Missing or invalid PKCE code verifier");
    await expect(exchangeAuthorizationCode(config, "code", "short", fetchImpl)).rejects.toThrow("Missing or invalid PKCE code verifier");
    const exchanged = await exchangeAuthorizationCode(config, "code", verifier, fetchImpl);
    expect(exchanged.accessToken).toBe("ghu_access");
    expect(exchanged.refreshToken).toBe("ghr_refresh");
    expect(exchanged.expiresAt!.getTime()).toBeGreaterThan(Date.now());
    expect(payloads[0]).toMatchObject({ code: "code", code_verifier: verifier });
    const refreshed = await refreshGitHubAppToken(config, "ghr_old", fetchImpl);
    expect(refreshed.refreshToken).toBe("ghr_refresh");
    expect(payloads[1]).toMatchObject({ grant_type: "refresh_token", refresh_token: "ghr_old" });
  });
});
