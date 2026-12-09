import "server-only";

import {
  createOAuthState as createState,
  verifyOAuthState as verifyState,
  GITHUB_STATE_MAX_AGE_SECONDS,
} from "@/lib/github-oauth-state";

export { GITHUB_STATE_MAX_AGE_SECONDS, createState as createOAuthState, verifyState as verifyOAuthState };

// GitHub OAuth (authorization-code flow) helpers.
// Secrets come only from server env vars and are never logged or returned
// to the client. State is an HMAC-signed, httpOnly cookie value.

const AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const TOKEN_URL = "https://github.com/login/oauth/access_token";
const REVOKE_URL = "https://api.github.com/applications";

// `repo` is required to list private/collaborator/org repositories via
// /user/repos?visibility=all; `read:user` exposes profile + private email.
export const GITHUB_OAUTH_SCOPE = "read:user repo";

export const GITHUB_STATE_COOKIE = "cf_gh_oauth_state";

export interface GitHubOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export function getGitHubOAuthConfig(origin: string): GitHubOAuthConfig | null {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  const redirectUri =
    process.env.GITHUB_OAUTH_REDIRECT_URI?.trim() || `${origin}/api/github/callback`;
  return { clientId, clientSecret, redirectUri };
}

export function buildAuthorizeUrl(config: GitHubOAuthConfig, state: string): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    scope: GITHUB_OAUTH_SCOPE,
    state,
  });
  return `${AUTHORIZE_URL}?${params.toString()}`;
}

export interface TokenExchangeResult {
  accessToken: string;
  scope: string | null;
  tokenType: string | null;
}

export async function exchangeAuthorizationCode(
  config: GitHubOAuthConfig,
  code: string,
): Promise<TokenExchangeResult> {
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: config.redirectUri,
    }),
  });
  if (!response.ok) {
    throw new Error(`GitHub token exchange failed with status ${response.status}.`);
  }
  const data = (await response.json()) as {
    access_token?: string;
    scope?: string;
    token_type?: string;
    error?: string;
    error_description?: string;
  };
  if (!data.access_token) {
    throw new Error(data.error_description || data.error || "GitHub did not return an access token.");
  }
  return {
    accessToken: data.access_token,
    scope: data.scope ?? null,
    tokenType: data.token_type ?? null,
  };
}

/** Best-effort revocation of a user access token. Never throws. */
export async function revokeAccessToken(accessToken: string): Promise<boolean> {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  if (!clientId || !clientSecret) return false;
  try {
    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const response = await fetch(`${REVOKE_URL}/${clientId}/token`, {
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
