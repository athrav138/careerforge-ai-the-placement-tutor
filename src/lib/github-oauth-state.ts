import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Pure OAuth state helpers — no server-only imports so they are unit-testable.
// State = "nonce.issuedAt" signed with HMAC-SHA256 keyed by
// GITHUB_TOKEN_ENCRYPTION_KEY; the cookie carries payload + signature.

export const GITHUB_STATE_MAX_AGE_SECONDS = 600;

function stateSecret(): string {
  const key = process.env.GITHUB_TOKEN_ENCRYPTION_KEY;
  if (!key) throw new Error("GITHUB_TOKEN_ENCRYPTION_KEY is not configured.");
  return key;
}

export function createOAuthState(): { state: string; cookieValue: string } {
  const nonce = randomBytes(24).toString("hex");
  const issuedAt = Date.now().toString();
  const payload = `${nonce}.${issuedAt}`;
  const signature = createHmac("sha256", stateSecret()).update(payload).digest("hex");
  return { state: payload, cookieValue: `${payload}.${signature}` };
}

export function verifyOAuthState(state: string, cookieValue: string | undefined): boolean {
  if (!cookieValue || !state) return false;
  const parts = cookieValue.split(".");
  if (parts.length !== 3) return false;
  const [nonce, issuedAt, signature] = parts;
  if (!nonce || !issuedAt || !signature) return false;
  const expected = createHmac("sha256", stateSecret()).update(`${nonce}.${issuedAt}`).digest("hex");
  const a = Buffer.from(signature, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  const age = Date.now() - Number(issuedAt);
  return Number.isFinite(age) && age >= 0 && age <= GITHUB_STATE_MAX_AGE_SECONDS * 1000 && state === `${nonce}.${issuedAt}`;
}
