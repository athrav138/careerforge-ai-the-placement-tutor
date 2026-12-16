import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import {
  LINKEDIN_STATE_COOKIE,
  consumeLinkedInOAuthState,
  exchangeLinkedInCode,
  fetchLinkedInUserInfo,
  getLinkedInOAuthConfig,
  verifyLinkedInIdToken,
  verifyLinkedInOAuthTransaction,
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
  const cookieValue = request.cookies.get(LINKEDIN_STATE_COOKIE)?.value;

  let tx: ReturnType<typeof verifyLinkedInOAuthTransaction> = null;
  try {
    tx = state
      ? verifyLinkedInOAuthTransaction(state, cookieValue, user.studentProfileId)
      : null;
  } catch {
    return redirectWith(request, { error: "oauth_not_configured" });
  }
  if (!tx || !consumeLinkedInOAuthState(state!, tx.exp)) {
    return redirectWith(request, { error: "invalid_state" });
  }

  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    const safeDetail = /^[A-Za-z0-9_.-]{1,64}$/.test(oauthError) ? oauthError : "provider_error";
    return redirectWith(request, { error: "linkedin_denied", detail: safeDetail });
  }

  if (!code) {
    return redirectWith(request, { error: "invalid_state" });
  }

  const config = getLinkedInOAuthConfig(origin);
  if (!config) {
    return redirectWith(request, { error: "oauth_not_configured" });
  }

  let token;
  try {
    token = await exchangeLinkedInCode(config, code, tx.codeVerifier);
  } catch {
    return redirectWith(request, { error: "token_exchange_failed" });
  }

  let subjectId: string;
  let fullName: string | null = null;
  let picture: string | null = null;

  try {
    if (token.idToken) {
      const claims = await verifyLinkedInIdToken(
        token.idToken,
        tx.nonce,
        config.clientId,
      );
      subjectId = claims.sub;
      fullName =
        claims.name ||
        [claims.given_name, claims.family_name].filter(Boolean).join(" ") ||
        null;
      picture = claims.picture ?? null;
    } else {
      const userInfo = await fetchLinkedInUserInfo(token.accessToken);
      subjectId = userInfo.sub;
      fullName =
        userInfo.name ||
        [userInfo.given_name, userInfo.family_name].filter(Boolean).join(" ") ||
        null;
      picture = userInfo.picture ?? null;
    }
  } catch {
    return redirectWith(request, { error: "oidc_verification_failed" });
  }

  const subjectRef = `linkedin:sub:${subjectId}`;

  try {
    const duplicateOwner = await prisma.linkedInProfile.findFirst({
      where: {
        sourceReference: subjectRef,
        studentProfileId: { not: user.studentProfileId },
      },
      select: { id: true },
    });
    if (duplicateOwner) {
      return redirectWith(request, { error: "linkedin_already_linked" });
    }

    const now = new Date();
    const existing = await prisma.linkedInProfile.findUnique({
      where: { studentProfileId: user.studentProfileId },
      select: {
        id: true,
        name: true,
        profileImageUrl: true,
        sourceReference: true,
      },
    });

    if (existing) {
      await prisma.linkedInProfile.update({
        where: { studentProfileId: user.studentProfileId },
        data: {
          name: fullName ?? existing.name,
          profileImageUrl: picture ?? existing.profileImageUrl,
          sourceReference: existing.sourceReference ?? subjectRef,
          apiConnectionStatus: "CONNECTED",
          lastSyncedAt: now,
        },
      });
    } else {
      await prisma.linkedInProfile.create({
        data: {
          studentProfileId: user.studentProfileId,
          name: fullName,
          profileImageUrl: picture,
          importSource: "LINKEDIN_OAUTH",
          sourceReference: subjectRef,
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
