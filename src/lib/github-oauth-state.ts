import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { decryptGitHubToken, encryptGitHubToken } from "@/lib/github-token-crypto";

// Pure OAuth state + PKCE helpers — no server-only imports so they are
// unit-testable. State = "nonce.issuedAt.profileId.codeChallenge.encVerifier"
// signed with HMAC-SHA256 keyed by GITHUB_TOKEN_ENCRYPTION_KEY; the cookie
// carries payload + signature, and the verifier is AES-256-GCM encrypted.

export const GITHUB_STATE_MAX_AGE_SECONDS = 600;
const PKCE_VERIFIER_PATTERN = /^[A-Za-z0-9\-._~]{43,128}$/;

function stateSecret(): string {
  const key = process.env.GITHUB_TOKEN_ENCRYPTION_KEY;
  if (!key) throw new Error("GITHUB_TOKEN_ENCRYPTION_KEY is not configured.");
  return key;
}

export function deriveCodeChallenge(codeVerifier: string): string {
  if (!PKCE_VERIFIER_PATTERN.test(codeVerifier)) {
    throw new Error("Invalid PKCE code verifier.");
  }
  return createHash("sha256").update(codeVerifier).digest("base64url");
}

export function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = randomBytes(32).toString("base64url");
  return { codeVerifier, codeChallenge: deriveCodeChallenge(codeVerifier) };
}

export function createOAuthState(studentProfileId: string): {
  state: string;
  codeChallenge: string;
  cookieValue: string;
} {
  if (!studentProfileId.trim()) throw new Error("An authenticated profile is required for GitHub authorization.");
  const nonce = randomBytes(32).toString("base64url");
  const issuedAt = Date.now().toString();
  const { codeVerifier, codeChallenge } = generatePkcePair();
  const encryptedVerifier = encryptGitHubToken(codeVerifier);
  const payload = `${nonce}.${issuedAt}.${studentProfileId}.${codeChallenge}.${encryptedVerifier}`;
  const signature = createHmac("sha256", stateSecret()).update(payload).digest("hex");
  return { state: nonce, codeChallenge, cookieValue: `${payload}.${signature}` };
}

export type VerifiedOAuthState =
  | { valid: true; codeVerifier: string; codeChallenge: string }
  | { valid: false };

export function verifyOAuthStateAndExtractPkce(
  state: string,
  cookieValue: string | undefined,
  studentProfileId: string,
): VerifiedOAuthState {
  if (!cookieValue || !state) return { valid: false };
  const parts = cookieValue.split(".");
  if (parts.length !== 6) return { valid: false };
  const [nonce, issuedAt, boundProfileId, codeChallenge, encryptedVerifier, signature] = parts;
  if (!nonce || !issuedAt || !boundProfileId || !codeChallenge || !encryptedVerifier || !signature || boundProfileId !== studentProfileId) {
    return { valid: false };
  }
  const expected = createHmac("sha256", stateSecret())
    .update(`${nonce}.${issuedAt}.${boundProfileId}.${codeChallenge}.${encryptedVerifier}`)
    .digest("hex");
  const a = Buffer.from(signature, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { valid: false };
  const age = Date.now() - Number(issuedAt);
  if (!Number.isFinite(age) || age < 0 || age > GITHUB_STATE_MAX_AGE_SECONDS * 1000 || state !== nonce) {
    return { valid: false };
  }
  try {
    const codeVerifier = decryptGitHubToken(encryptedVerifier);
    const derived = deriveCodeChallenge(codeVerifier);
    const c1 = Buffer.from(derived, "utf8");
    const c2 = Buffer.from(codeChallenge, "utf8");
    if (c1.length !== c2.length || !timingSafeEqual(c1, c2)) return { valid: false };
    return { valid: true, codeVerifier, codeChallenge };
  } catch {
    return { valid: false };
  }
}

export function verifyOAuthState(
  state: string,
  cookieValue: string | undefined,
  studentProfileId: string,
): boolean {
  return verifyOAuthStateAndExtractPkce(state, cookieValue, studentProfileId).valid;
}
