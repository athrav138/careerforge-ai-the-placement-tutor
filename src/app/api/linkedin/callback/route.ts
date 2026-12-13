import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import {
  LINKEDIN_STATE_COOKIE,
  exchangeLinkedInCode,
  fetchLinkedInUserInfo,
  getLinkedInOAuthConfig,
  verifyLinkedInOAuthState,
} from "@/lib/linkedin-oauth";
import { prisma } from "@/lib/prisma";

function clearStateCookie(response: NextResponse) {
  response.cookies.set(LINKEDIN_STATE_COOKIE, "", {
    path: "/api/linkedin",
    maxAge: 0,
  });
  return response;
}

function redirectWith(request: NextRequest, params: Record<string, string>) {
  const url = new URL("/dashboard/linkedin", request.url);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return clearStateCookie(NextResponse.redirect(url));
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const origin = url.origin;

  const user = await getCurrentUser();
  if (!user?.studentProfileId) {
    return NextResponse.redirect(new URL("/login", origin));
  }

  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    return redirectWith(request, { error: "linkedin_denied", detail: oauthError });
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieValue = request.cookies.get(LINKEDIN_STATE_COOKIE)?.value;

  if (!code || !state || !verifyLinkedInOAuthState(state, cookieValue)) {
    return redirectWith(request, { error: "invalid_state" });
  }

  const config = getLinkedInOAuthConfig(origin);
  if (!config) {
    return redirectWith(request, { error: "oauth_not_configured" });
  }

  let token;
  try {
    token = await exchangeLinkedInCode(config, code);
  } catch {
    return redirectWith(request, { error: "token_exchange_failed" });
  }

  let userInfo;
  try {
    userInfo = await fetchLinkedInUserInfo(token.accessToken);
  } catch {
    return redirectWith(request, { error: "userinfo_failed" });
  }

  const fullName =
    userInfo.name ||
    [userInfo.given_name, userInfo.family_name].filter(Boolean).join(" ") ||
    null;

  try {
    const now = new Date();
    const existing = await prisma.linkedInProfile.findUnique({
      where: { studentProfileId: user.studentProfileId },
      select: { id: true, name: true, profileImageUrl: true },
    });

    if (existing) {
      await prisma.linkedInProfile.update({
        where: { studentProfileId: user.studentProfileId },
        data: {
          name: fullName ?? existing.name,
          profileImageUrl: userInfo.picture ?? existing.profileImageUrl,
          apiConnectionStatus: "CONNECTED",
          lastSyncedAt: now,
        },
      });
    } else {
      await prisma.linkedInProfile.create({
        data: {
          studentProfileId: user.studentProfileId,
          name: fullName,
          profileImageUrl: userInfo.picture ?? null,
          importSource: "LINKEDIN_OAUTH",
          importStatus: "PARTIAL",
          apiConnectionStatus: "CONNECTED",
          lastImportedAt: now,
          lastSyncedAt: now,
        },
      });
    }
  } catch {
    return redirectWith(request, { error: "store_failed" });
  }

  return redirectWith(request, { connected: "1" });
}
