import crypto from "crypto";

export const LINKEDIN_STATE_COOKIE = "linkedin_oauth_state";
export const LINKEDIN_STATE_MAX_AGE_SECONDS = 600;

export interface LinkedInOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  scope: string;
}

export interface LinkedInTokenResponse {
  accessToken: string;
  expiresIn: number;
  scope: string;
}

export interface LinkedInUserInfo {
  sub: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  picture?: string;
  email?: string;
}

export function getLinkedInOAuthConfig(origin: string): LinkedInOAuthConfig | null {
  const clientId = process.env.LINKEDIN_CLIENT_ID?.trim();
  const clientSecret = process.env.LINKEDIN_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return null;
  }
  const redirectUri =
    process.env.LINKEDIN_REDIRECT_URI?.trim() || `${origin}/api/linkedin/callback`;
  return {
    clientId,
    clientSecret,
    redirectUri,
    scope: "openid profile email",
  };
}

function getStateSecret(): string {
  return (
    process.env.LINKEDIN_CLIENT_SECRET ||
    process.env.AUTH_SECRET ||
    "linkedin-oauth-fallback-secret"
  );
}

export function createLinkedInOAuthState(): { state: string; cookieValue: string } {
  const state = crypto.randomBytes(24).toString("hex");
  const sig = crypto
    .createHmac("sha256", getStateSecret())
    .update(state)
    .digest("hex");
  return { state, cookieValue: `${state}.${sig}` };
}

export function verifyLinkedInOAuthState(
  state: string,
  cookieValue: string | undefined,
): boolean {
  if (!cookieValue) return false;
  const [cookieState, cookieSig] = cookieValue.split(".");
  if (!cookieState || !cookieSig || cookieState !== state) return false;
  const expectedSig = crypto
    .createHmac("sha256", getStateSecret())
    .update(cookieState)
    .digest("hex");
  try {
    return crypto.timingSafeEqual(
      Buffer.from(cookieSig, "hex"),
      Buffer.from(expectedSig, "hex"),
    );
  } catch {
    return false;
  }
}

export function buildLinkedInAuthorizeUrl(
  config: LinkedInOAuthConfig,
  state: string,
): string {
  const url = new URL("https://www.linkedin.com/oauth/v2/authorization");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("scope", config.scope);
  return url.toString();
}

export async function exchangeLinkedInCode(
  config: LinkedInOAuthConfig,
  code: string,
): Promise<LinkedInTokenResponse> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri,
  });

  const res = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!res.ok) {
    throw new Error(`LinkedIn token exchange failed with status ${res.status}`);
  }

  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
    scope?: string;
  };
  if (!data.access_token) {
    throw new Error("LinkedIn token response missing access_token");
  }

  return {
    accessToken: data.access_token,
    expiresIn: data.expires_in ?? 0,
    scope: data.scope ?? config.scope,
  };
}

export async function fetchLinkedInUserInfo(
  accessToken: string,
): Promise<LinkedInUserInfo> {
  const res = await fetch("https://api.linkedin.com/v2/userinfo", {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    throw new Error(`LinkedIn userinfo failed with status ${res.status}`);
  }

  return (await res.json()) as LinkedInUserInfo;
}
