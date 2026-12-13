import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import {
  LINKEDIN_STATE_COOKIE,
  LINKEDIN_STATE_MAX_AGE_SECONDS,
  buildLinkedInAuthorizeUrl,
  createLinkedInOAuthState,
  getLinkedInOAuthConfig,
} from "@/lib/linkedin-oauth";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user?.studentProfileId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const origin = new URL(request.url).origin;
  const config = getLinkedInOAuthConfig(origin);
  if (!config) {
    return NextResponse.json(
      {
        error: "LinkedIn OAuth is not configured on this deployment.",
        code: "OAUTH_NOT_CONFIGURED",
      },
      { status: 503 },
    );
  }

  const { state, cookieValue } = createLinkedInOAuthState();
  const response = NextResponse.redirect(buildLinkedInAuthorizeUrl(config, state), {
    status: 302,
  });
  response.cookies.set(LINKEDIN_STATE_COOKIE, cookieValue, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: LINKEDIN_STATE_MAX_AGE_SECONDS,
    path: "/api/linkedin",
  });
  return response;
}
