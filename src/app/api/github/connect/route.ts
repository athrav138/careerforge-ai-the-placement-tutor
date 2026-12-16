import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { getGitHubSchemaCapabilities } from "@/lib/github-schema";
import {
  GITHUB_STATE_COOKIE,
  GITHUB_STATE_MAX_AGE_SECONDS,
  buildAuthorizeUrl,
  createOAuthState,
  createGitHubOAuthAttempt,
  getGitHubOAuthConfig,
} from "@/lib/github-oauth";

// Starts the GitHub OAuth authorization-code flow. Sets a signed, httpOnly
// state cookie and redirects the browser to GitHub.
export async function GET(request: Request) {
  let user: Awaited<ReturnType<typeof getCurrentUser>>;
  try {
    user = await getCurrentUser();
  } catch {
    return NextResponse.json({ error: "Authentication service unavailable." }, { status: 503 });
  }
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

  let capabilities;
  try {
    capabilities = await getGitHubSchemaCapabilities();
  } catch {
    return NextResponse.json({ error: "GitHub authorization could not be started." }, { status: 503 });
  }
  if (!capabilities.githubAppAuth || !capabilities.oauthAttempts) {
    return NextResponse.json(
      { error: "GitHub App authorization storage is not available until the GitHub integration migration is applied.", code: "GITHUB_APP_MIGRATION_REQUIRED" },
      { status: 503 },
    );
  }

  const { state, codeChallenge, cookieValue } = createOAuthState(user.studentProfileId);
  try {
    await createGitHubOAuthAttempt(
      state,
      user.studentProfileId,
      new Date(Date.now() + GITHUB_STATE_MAX_AGE_SECONDS * 1000),
    );
  } catch {
    return NextResponse.json({ error: "GitHub authorization could not be started." }, { status: 503 });
  }
  const response = NextResponse.redirect(buildAuthorizeUrl(config, state, codeChallenge), { status: 302 });
  response.cookies.set(GITHUB_STATE_COOKIE, cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: GITHUB_STATE_MAX_AGE_SECONDS,
    path: "/api/github",
  });
  return response;
}
