import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import {
  GITHUB_STATE_COOKIE,
  exchangeAuthorizationCode,
  consumeGitHubOAuthAttempt,
  getGitHubOAuthConfig,
  verifyOAuthStateAndExtractPkce,
} from "@/lib/github-oauth";
import { storeGitHubToken } from "@/lib/github-sync";
import { GitHubClient } from "@/lib/github-client";

function clearStateCookie(response: NextResponse) {
  response.cookies.set(GITHUB_STATE_COOKIE, "", { path: "/api/github", maxAge: 0 });
  return response;
}

function redirectWith(request: NextRequest, params: Record<string, string>) {
  const url = new URL("/dashboard/github", request.url);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return clearStateCookie(NextResponse.redirect(url));
}

// Completes the GitHub OAuth flow: validates state, exchanges the code
// server-side, stores the encrypted token, then hands off to sync.
// The state cookie is cleared on EVERY exit so it cannot be replayed.
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const origin = url.origin;

  let user: Awaited<ReturnType<typeof getCurrentUser>>;
  try {
    user = await getCurrentUser();
  } catch {
    return clearStateCookie(NextResponse.redirect(new URL("/login", origin)));
  }
  if (!user?.studentProfileId) {
    return clearStateCookie(NextResponse.redirect(new URL("/login", origin)));
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieValue = request.cookies.get(GITHUB_STATE_COOKIE)?.value;

  const verifiedState = state
    ? verifyOAuthStateAndExtractPkce(state, cookieValue, user.studentProfileId)
    : { valid: false as const };
  if (!state || !verifiedState.valid) {
    return redirectWith(request, { error: "invalid_state" });
  }

  try {
    if (!(await consumeGitHubOAuthAttempt(state, user.studentProfileId))) {
      return redirectWith(request, { error: "invalid_state" });
    }
  } catch {
    return redirectWith(request, { error: "authorization_unavailable" });
  }

  if (url.searchParams.has("error")) {
    return redirectWith(request, { error: "github_denied" });
  }
  if (!code) return redirectWith(request, { error: "token_exchange_failed" });

  const config = getGitHubOAuthConfig(origin);
  if (!config) {
    return redirectWith(request, { error: "oauth_not_configured" });
  }

  let token;
  try {
    token = await exchangeAuthorizationCode(config, code, verifiedState.codeVerifier);
  } catch {
    return redirectWith(request, { error: "token_exchange_failed" });
  }

  // GitHub App authorizations must return expiring user access and refresh
  // tokens. Fail closed if the App is configured for legacy non-expiring
  // credentials so the deployed connection can be refreshed safely.
  if (!token.refreshToken || !token.expiresAt || !token.refreshTokenExpiresAt) {
    return redirectWith(request, { error: "github_app_expiring_tokens_required" });
  }

  try {
    const profile = await new GitHubClient(token.accessToken).getProfile();
    await storeGitHubToken(user.studentProfileId, token, String(profile.id), profile.login);
  } catch {
    return redirectWith(request, { error: "store_failed" });
  }

  return redirectWith(request, { connected: "1" });
}
