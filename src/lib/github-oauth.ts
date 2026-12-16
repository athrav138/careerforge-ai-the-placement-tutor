import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import type { FetchLike } from "@/lib/github-api";

import {
  createOAuthState as createState,
  verifyOAuthState as verifyState,
  verifyOAuthStateAndExtractPkce as verifyStateAndPkce,
  generatePkcePair,
  deriveCodeChallenge,
  GITHUB_STATE_MAX_AGE_SECONDS,
} from "@/lib/github-oauth-state";

export {
  GITHUB_STATE_MAX_AGE_SECONDS,
  createState as createOAuthState,
  verifyState as verifyOAuthState,
  verifyStateAndPkce as verifyOAuthStateAndExtractPkce,
  generatePkcePair,
  deriveCodeChallenge,
};

// GitHub App user-authorization helpers. The default App has no repository
// permissions; GitHub App user tokens can read public resources implicitly.
// Secrets come only from server env vars and are never logged or returned
// to the client. State is an HMAC-signed, httpOnly cookie value.

const AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const TOKEN_URL = "https://github.com/login/oauth/access_token";
const REVOKE_URL = "https://api.github.com/applications";

// GitHub App authorization uses no OAuth repository scopes. offline_access
// opts this user authorization into expiring tokens and refresh tokens.
export const GITHUB_OAUTH_SCOPE = "offline_access";

export const GITHUB_STATE_COOKIE = "cf_gh_oauth_state";

export interface GitHubOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export function getGitHubAppClientCredentials(): Pick<GitHubOAuthConfig, "clientId" | "clientSecret"> | null {
  const clientId = process.env.GITHUB_APP_CLIENT_ID;
  const clientSecret = process.env.GITHUB_APP_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function getGitHubOAuthConfig(origin: string): GitHubOAuthConfig | null {
  const credentials = getGitHubAppClientCredentials();
  if (!credentials) return null;
  const redirectUri =
    process.env.GITHUB_OAUTH_REDIRECT_URI?.trim() || `${origin}/api/github/callback`;
  return { ...credentials, redirectUri };
}

export function buildAuthorizeUrl(config: GitHubOAuthConfig, state: string, codeChallenge: string): string {
  if (!codeChallenge.trim()) {
    throw new Error("PKCE code_challenge is required.");
  }
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    scope: GITHUB_OAUTH_SCOPE,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });
  return `${AUTHORIZE_URL}?${params.toString()}`;
}

export interface TokenExchangeResult {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  refreshTokenExpiresAt: Date | null;
  scope: string | null;
  tokenType: string | null;
}

function parseTokenResponse(data: Record<string, unknown>): TokenExchangeResult {
  if (typeof data.access_token !== "string" || !data.access_token) {
    throw new Error("GitHub did not return an access token.");
  }
  const now = Date.now();
  const expiresIn = typeof data.expires_in === "number" && Number.isFinite(data.expires_in) ? data.expires_in : null;
  const refreshExpiresIn = typeof data.refresh_token_expires_in === "number" && Number.isFinite(data.refresh_token_expires_in)
    ? data.refresh_token_expires_in
    : null;
  return {
    accessToken: data.access_token,
    refreshToken: typeof data.refresh_token === "string" ? data.refresh_token : null,
    expiresAt: expiresIn === null ? null : new Date(now + expiresIn * 1000),
    refreshTokenExpiresAt: refreshExpiresIn === null ? null : new Date(now + refreshExpiresIn * 1000),
    scope: typeof data.scope === "string" ? data.scope : null,
    tokenType: typeof data.token_type === "string" ? data.token_type : null,
  };
}

export async function exchangeAuthorizationCode(
  config: GitHubOAuthConfig,
  code: string,
  codeVerifier: string,
  fetchImpl: FetchLike = fetch,
): Promise<TokenExchangeResult> {
  if (!codeVerifier || !/^[A-Za-z0-9\-._~]{43,128}$/.test(codeVerifier)) {
    throw new Error("Missing or invalid PKCE code verifier.");
  }
  const response = await fetchImpl(TOKEN_URL, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: config.redirectUri,
      code_verifier: codeVerifier,
    }),
  });
  if (!response.ok) {
    throw new Error(`GitHub token exchange failed with status ${response.status}.`);
  }
  const data = (await response.json()) as Record<string, unknown>;
  if (data.error) throw new Error("GitHub rejected the authorization code.");
  return parseTokenResponse(data);
}

export async function refreshGitHubAppToken(
  config: Pick<GitHubOAuthConfig, "clientId" | "clientSecret">,
  refreshToken: string,
  fetchImpl: FetchLike = fetch,
): Promise<TokenExchangeResult> {
  const response = await fetchImpl(TOKEN_URL, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
  });
  if (!response.ok) throw new Error(`GitHub token refresh failed with status ${response.status}.`);
  const data = (await response.json()) as Record<string, unknown>;
  if (data.error) throw new Error("GitHub rejected the refresh token.");
  return parseTokenResponse(data);
}

/** Best-effort revocation of a user access token. Never throws. */
export async function revokeAccessToken(accessToken: string): Promise<boolean> {
  const clientId = process.env.GITHUB_APP_CLIENT_ID;
  const clientSecret = process.env.GITHUB_APP_CLIENT_SECRET;
  if (!clientId || !clientSecret) return false;
  try {
    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const response = await fetch(`${REVOKE_URL}/${clientId}/grant`, {
      method: "DELETE",
      headers: {
        Accept: "application/vnd.github.v3+json",
        Authorization: `Basic ${credentials}`,
        "User-Agent": "CareerForge-AI",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ access_token: accessToken }),
    });
    return response.status === 204;
  } catch {
    return false;
  }
}

export async function createGitHubOAuthAttempt(
  state: string,
  studentProfileId: string,
  expiresAt: Date,
): Promise<void> {
  const stateHash = createHash("sha256").update(state).digest("hex");
  await prisma.gitHubOAuthAttempt.deleteMany({ where: { studentProfileId, expiresAt: { lte: new Date() } } });
  await prisma.gitHubOAuthAttempt.create({ data: { stateHash, studentProfileId, expiresAt } });
}

/** Atomically consume a state so callbacks cannot be replayed, even in parallel. */
export async function consumeGitHubOAuthAttempt(state: string, studentProfileId: string): Promise<boolean> {
  const stateHash = createHash("sha256").update(state).digest("hex");
  const consumed = await prisma.gitHubOAuthAttempt.updateMany({
    where: { stateHash, studentProfileId, consumedAt: null, expiresAt: { gt: new Date() } },
    data: { consumedAt: new Date() },
  });
  return consumed.count === 1;
}
