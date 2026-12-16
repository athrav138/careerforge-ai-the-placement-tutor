import crypto from "crypto";

export const LINKEDIN_STATE_COOKIE = "linkedin_oauth_state";
export const LINKEDIN_STATE_MAX_AGE_SECONDS = 600;
export const LINKEDIN_OIDC_ISSUER = "https://www.linkedin.com/oauth";
export const LINKEDIN_JWKS_URL = "https://www.linkedin.com/oauth/openid/jwks";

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
  idToken?: string;
}

export interface LinkedInUserInfo {
  sub: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  picture?: string;
  email?: string;
  email_verified?: boolean;
}

export interface LinkedInOAuthTransaction {
  state: string;
  nonce: string;
  codeVerifier: string;
  studentProfileId: string;
  exp: number;
}

export interface LinkedInIdTokenClaims {
  iss: string;
  aud: string | string[];
  exp: number;
  iat?: number;
  nonce?: string;
  sub: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  picture?: string;
  email?: string;
  email_verified?: boolean;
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
  const secret = (process.env.LINKEDIN_CLIENT_SECRET || process.env.AUTH_SECRET || "").trim();
  if (!secret) {
    throw new Error("LinkedIn OAuth state secret is not configured.");
  }
  return secret;
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, "base64");
}

export function createLinkedInOAuthTransaction(studentProfileId: string): {
  transaction: LinkedInOAuthTransaction;
  codeChallenge: string;
  cookieValue: string;
} {
  const state = crypto.randomBytes(24).toString("hex");
  const nonce = crypto.randomBytes(24).toString("hex");
  const codeVerifier = toBase64Url(crypto.randomBytes(32));
  const codeChallenge = toBase64Url(
    crypto.createHash("sha256").update(codeVerifier).digest(),
  );
  const exp = Math.floor(Date.now() / 1000) + LINKEDIN_STATE_MAX_AGE_SECONDS;

  const transaction: LinkedInOAuthTransaction = {
    state,
    nonce,
    codeVerifier,
    studentProfileId,
    exp,
  };

  const payload = toBase64Url(JSON.stringify(transaction));
  const sig = crypto
    .createHmac("sha256", getStateSecret())
    .update(payload)
    .digest("hex");

  return {
    transaction,
    codeChallenge,
    cookieValue: `${payload}.${sig}`,
  };
}

export function verifyLinkedInOAuthTransaction(
  state: string,
  cookieValue: string | undefined,
  studentProfileId: string,
): LinkedInOAuthTransaction | null {
  if (!cookieValue || !state || !studentProfileId) return null;
  const parts = cookieValue.split(".");
  if (parts.length !== 2) return null;
  const [payload, cookieSig] = parts;
  if (!payload || !cookieSig) return null;

  // Validate signature format: must be exactly 64 hex characters (SHA256)
  if (!/^[0-9a-f]{64}$/i.test(cookieSig)) return null;

  const expectedSig = crypto
    .createHmac("sha256", getStateSecret())
    .update(payload)
    .digest("hex");
  try {
    const validSig = crypto.timingSafeEqual(
      Buffer.from(cookieSig, "hex"),
      Buffer.from(expectedSig, "hex"),
    );
    if (!validSig) return null;
  } catch {
    return null;
  }

  try {
    const tx = JSON.parse(
      fromBase64Url(payload).toString("utf8"),
    ) as LinkedInOAuthTransaction;
    if (
      !tx.state ||
      !tx.nonce ||
      !tx.codeVerifier ||
      !tx.studentProfileId ||
      typeof tx.exp !== "number"
    ) {
      return null;
    }
    if (tx.state !== state) return null;
    if (tx.studentProfileId !== studentProfileId) return null;
    if (tx.exp < Math.floor(Date.now() / 1000)) return null;
    return tx;
  } catch {
    return null;
  }
}

const consumedLinkedInStates = new Map<string, number>();

/** Enforce single-use LinkedIn OAuth state within its expiry window. */
export function consumeLinkedInOAuthState(state: string, expSeconds: number): boolean {
  const nowSeconds = Math.floor(Date.now() / 1000);
  for (const [key, expiresAt] of consumedLinkedInStates.entries()) {
    if (expiresAt < nowSeconds) consumedLinkedInStates.delete(key);
  }
  const digest = crypto.createHash("sha256").update(state).digest("hex");
  if (consumedLinkedInStates.has(digest)) {
    return false;
  }
  consumedLinkedInStates.set(digest, expSeconds);
  return true;
}

export function buildLinkedInAuthorizeUrl(
  config: LinkedInOAuthConfig,
  state: string,
  nonce: string,
  codeChallenge: string,
): string {
  const url = new URL("https://www.linkedin.com/oauth/v2/authorization");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("scope", config.scope);
  url.searchParams.set("nonce", nonce);
  url.searchParams.set("code_challenge", codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

export async function exchangeLinkedInCode(
  config: LinkedInOAuthConfig,
  code: string,
  codeVerifier?: string,
  fetchImpl: typeof fetch = fetch,
): Promise<LinkedInTokenResponse> {
  const params: Record<string, string> = {
    grant_type: "authorization_code",
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri,
  };
  if (codeVerifier) {
    params.code_verifier = codeVerifier;
  }
  const body = new URLSearchParams(params);

  const res = await fetchImpl("https://www.linkedin.com/oauth/v2/accessToken", {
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
    id_token?: string;
  };
  if (!data.access_token) {
    throw new Error("LinkedIn token response missing access_token");
  }

  return {
    accessToken: data.access_token,
    expiresIn: data.expires_in ?? 0,
    scope: data.scope ?? config.scope,
    idToken: data.id_token,
  };
}

export async function verifyLinkedInIdToken(
  idToken: string,
  expectedNonce: string,
  clientId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<LinkedInIdTokenClaims> {
  const parts = idToken.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid OIDC id_token format");
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(fromBase64Url(headerB64).toString("utf8")) as {
    alg?: string;
    kid?: string;
  };
  const claims = JSON.parse(
    fromBase64Url(payloadB64).toString("utf8"),
  ) as LinkedInIdTokenClaims;

  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Unsupported id_token algorithm or missing kid");
  }
  if (claims.iss !== LINKEDIN_OIDC_ISSUER) {
    throw new Error("Invalid id_token issuer");
  }
  const audMatch = Array.isArray(claims.aud)
    ? claims.aud.includes(clientId)
    : claims.aud === clientId;
  if (!audMatch) {
    throw new Error("Invalid id_token audience");
  }
  if (typeof claims.exp !== "number" || claims.exp <= Math.floor(Date.now() / 1000)) {
    throw new Error("Expired id_token");
  }
  if (!claims.nonce || claims.nonce !== expectedNonce) {
    throw new Error("Invalid id_token nonce");
  }
  if (!claims.sub || typeof claims.sub !== "string") {
    throw new Error("Missing id_token subject");
  }

  const jwksRes = await fetchImpl(LINKEDIN_JWKS_URL);
  if (!jwksRes.ok) {
    throw new Error(`Failed to fetch LinkedIn JWKS: ${jwksRes.status}`);
  }
  const jwks = (await jwksRes.json()) as {
    keys?: Array<crypto.JsonWebKey & { kid?: string }>;
  };
  const jwk = jwks.keys?.find((k) => k.kid === header.kid);
  if (!jwk) {
    throw new Error("Matching JWKS key not found");
  }

  const publicKey = crypto.createPublicKey({ key: jwk, format: "jwk" });
  const verified = crypto.verify(
    "RSA-SHA256",
    Buffer.from(`${headerB64}.${payloadB64}`),
    publicKey,
    fromBase64Url(sigB64),
  );
  if (!verified) {
    throw new Error("Invalid id_token signature");
  }

  return claims;
}

export async function fetchLinkedInUserInfo(
  accessToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<LinkedInUserInfo> {
  const res = await fetchImpl("https://api.linkedin.com/v2/userinfo", {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    throw new Error(`LinkedIn userinfo failed with status ${res.status}`);
  }

  const info = (await res.json()) as LinkedInUserInfo;
  if (!info.sub || typeof info.sub !== "string") {
    throw new Error("LinkedIn userinfo missing subject");
  }
  return info;
}
