import crypto from "crypto";
import { test, expect } from "@playwright/test";
import {
  LINKEDIN_OIDC_ISSUER,
  buildLinkedInAuthorizeUrl,
  createLinkedInOAuthTransaction,
  exchangeLinkedInCode,
  fetchLinkedInUserInfo,
  verifyLinkedInIdToken,
  verifyLinkedInOAuthTransaction,
} from "../../src/lib/linkedin-oauth";

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function signMockJwt(
  claims: Record<string, unknown>,
  privateKey: crypto.KeyObject,
  kid = "test-kid-1",
): string {
  const header = toBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT", kid }));
  const payload = toBase64Url(JSON.stringify(claims));
  const signature = crypto.sign("RSA-SHA256", Buffer.from(`${header}.${payload}`), privateKey);
  return `${header}.${payload}.${toBase64Url(signature)}`;
}

test.describe("LinkedIn OAuth & OIDC security", () => {
  test("creates and verifies state, nonce, PKCE, and student binding", () => {
    const prevSecret = process.env.LINKEDIN_CLIENT_SECRET;
    process.env.LINKEDIN_CLIENT_SECRET = "test-linkedin-client-secret-for-unit-test";
    try {
      const { transaction, codeChallenge, cookieValue } =
        createLinkedInOAuthTransaction("student-123");

      expect(codeChallenge.length).toBeGreaterThan(20);
      const verified = verifyLinkedInOAuthTransaction(
        transaction.state,
        cookieValue,
        "student-123",
      );
      expect(verified).not.toBeNull();
      expect(verified?.nonce).toBe(transaction.nonce);

      // Wrong state
      expect(
        verifyLinkedInOAuthTransaction("wrong-state", cookieValue, "student-123"),
      ).toBeNull();

      // Wrong student (cross-student linking attempt)
      expect(
        verifyLinkedInOAuthTransaction(transaction.state, cookieValue, "student-999"),
      ).toBeNull();

      // Tampered cookie
      expect(
        verifyLinkedInOAuthTransaction(transaction.state, `${cookieValue}tamper`, "student-123"),
      ).toBeNull();
    } finally {
      if (prevSecret === undefined) delete process.env.LINKEDIN_CLIENT_SECRET;
      else process.env.LINKEDIN_CLIENT_SECRET = prevSecret;
    }
  });

  test("builds official LinkedIn OIDC authorize URL with PKCE and nonce", () => {
    const url = new URL(
      buildLinkedInAuthorizeUrl(
        {
          clientId: "cid-1",
          clientSecret: "csec-1",
          redirectUri: "https://example.com/api/linkedin/callback",
          scope: "openid profile email",
        },
        "state-abc",
        "nonce-xyz",
        "challenge-123",
      ),
    );

    expect(url.origin + url.pathname).toBe(
      "https://www.linkedin.com/oauth/v2/authorization",
    );
    expect(url.searchParams.get("scope")).toBe("openid profile email");
    expect(url.searchParams.get("state")).toBe("state-abc");
    expect(url.searchParams.get("nonce")).toBe("nonce-xyz");
    expect(url.searchParams.get("code_challenge")).toBe("challenge-123");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
  });

  test("verifies valid RS256 id_token and rejects invalid issuer, audience, nonce, and expiry", async () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
      modulusLength: 2048,
    });
    const jwk = publicKey.export({ format: "jwk" }) as crypto.JsonWebKey;
    const mockFetch = (async () =>
      new Response(JSON.stringify({ keys: [{ ...jwk, kid: "test-kid-1" }] }), {
        status: 200,
      })) as unknown as typeof fetch;

    const now = Math.floor(Date.now() / 1000);
    const validToken = signMockJwt(
      {
        iss: LINKEDIN_OIDC_ISSUER,
        aud: "client-abc",
        exp: now + 300,
        nonce: "nonce-123",
        sub: "linkedin-sub-1",
        name: "Test Student",
      },
      privateKey,
    );

    const claims = await verifyLinkedInIdToken(
      validToken,
      "nonce-123",
      "client-abc",
      mockFetch,
    );
    expect(claims.sub).toBe("linkedin-sub-1");
    expect(claims.name).toBe("Test Student");

    // Invalid nonce
    await expect(
      verifyLinkedInIdToken(validToken, "wrong-nonce", "client-abc", mockFetch),
    ).rejects.toThrow("Invalid id_token nonce");

    // Invalid audience
    await expect(
      verifyLinkedInIdToken(validToken, "nonce-123", "wrong-client", mockFetch),
    ).rejects.toThrow("Invalid id_token audience");

    // Expired token
    const expiredToken = signMockJwt(
      {
        iss: LINKEDIN_OIDC_ISSUER,
        aud: "client-abc",
        exp: now - 10,
        nonce: "nonce-123",
        sub: "linkedin-sub-1",
      },
      privateKey,
    );
    await expect(
      verifyLinkedInIdToken(expiredToken, "nonce-123", "client-abc", mockFetch),
    ).rejects.toThrow("Expired id_token");

    // Invalid issuer
    const badIssuerToken = signMockJwt(
      {
        iss: "https://evil.example.com",
        aud: "client-abc",
        exp: now + 300,
        nonce: "nonce-123",
        sub: "linkedin-sub-1",
      },
      privateKey,
    );
    await expect(
      verifyLinkedInIdToken(badIssuerToken, "nonce-123", "client-abc", mockFetch),
    ).rejects.toThrow("Invalid id_token issuer");
  });

  test("handles token exchange and userinfo errors safely", async () => {
    const failFetch = (async () =>
      new Response("bad", { status: 400 })) as unknown as typeof fetch;

    await expect(
      exchangeLinkedInCode(
        {
          clientId: "c",
          clientSecret: "s",
          redirectUri: "https://example.com/cb",
          scope: "openid profile email",
        },
        "bad-code",
        "verifier",
        failFetch,
      ),
    ).rejects.toThrow("LinkedIn token exchange failed");

    await expect(fetchLinkedInUserInfo("bad-token", failFetch)).rejects.toThrow(
      "LinkedIn userinfo failed",
    );
  });
});
