import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import {
  GITHUB_STATE_COOKIE,
  GITHUB_STATE_MAX_AGE_SECONDS,
  buildAuthorizeUrl,
  createOAuthState,
  getGitHubOAuthConfig,
} from "@/lib/github-oauth";

// Starts the GitHub OAuth authorization-code flow. Sets a signed, httpOnly
// state cookie and redirects the browser to GitHub.
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user?.studentProfileId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const origin = new URL(request.url).origin;
  const config = getGitHubOAuthConfig(origin);
  if (!config) {
    return NextResponse.json(
      { error: "GitHub OAuth is not configured on this deployment.", code: "OAUTH_NOT_CONFIGURED" },
      { status: 503 },
    );
  }

  const { state, cookieValue } = createOAuthState();
  const response = NextResponse.redirect(buildAuthorizeUrl(config, state), { status: 302 });
  response.cookies.set(GITHUB_STATE_COOKIE, cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: GITHUB_STATE_MAX_AGE_SECONDS,
    path: "/api/github",
  });
  return response;
}
