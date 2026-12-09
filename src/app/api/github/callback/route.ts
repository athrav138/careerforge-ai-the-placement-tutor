import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import {
  GITHUB_STATE_COOKIE,
  exchangeAuthorizationCode,
  getGitHubOAuthConfig,
  verifyOAuthState,
} from "@/lib/github-oauth";
import { storeGitHubToken } from "@/lib/github-sync";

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

  const user = await getCurrentUser();
  if (!user?.studentProfileId) {
    return NextResponse.redirect(new URL("/login", origin));
  }

  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    return redirectWith(request, { error: "github_denied", detail: oauthError });
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieValue = request.cookies.get(GITHUB_STATE_COOKIE)?.value;

  if (!code || !state || !verifyOAuthState(state, cookieValue)) {
    return redirectWith(request, { error: "invalid_state" });
  }

  const config = getGitHubOAuthConfig(origin);
  if (!config) {
    return redirectWith(request, { error: "oauth_not_configured" });
  }

  let token;
  try {
    token = await exchangeAuthorizationCode(config, code);
  } catch {
    return redirectWith(request, { error: "token_exchange_failed" });
  }

  try {
    await storeGitHubToken(user.studentProfileId, token.accessToken, token.scope);
  } catch {
    return redirectWith(request, { error: "store_failed" });
  }

  return redirectWith(request, { connected: "1" });
}
