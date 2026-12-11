import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const clientAuth = read("src/lib/auth.ts");
const serverAuth = read("src/lib/auth-server.ts");
const authHandler = read("src/app/api/auth/[...path]/route.ts");
const proxy = read("src/proxy.ts");
const loginActions = read("src/app/login/actions.ts");
const registerForm = read("src/app/register/register-form.tsx");

test("current session client preserves credentialed, uncached session checks and distinguishes 401 from outage", () => {
  expect(clientAuth).toContain('fetch("/api/auth/me"');
  expect(clientAuth).toContain('credentials: "include"');
  expect(clientAuth).toContain('cache: "no-store"');
  expect(clientAuth).toContain("if (response.status === 401) return null");
  expect(clientAuth).toContain('throw new Error("Unable to verify your session. Please try again.")');
});

test("current auth server keeps SDK session cookies, handlers, protected-route middleware, and sign-out on one implementation", () => {
  expect(serverAuth).toContain('import { createNeonAuth } from "@neon/auth/next/server"');
  expect(serverAuth).toContain('cookies: { secret: cookieSecret }');
  expect(serverAuth).toContain('getNeonAuth().getSession({ query: {} })');
  expect(authHandler).toContain('getNeonAuth().handler().GET(request, context)');
  expect(authHandler).toContain('getNeonAuth().handler().POST(request, context)');
  expect(authHandler).toContain('getNeonAuth().handler().PUT(request, context)');
  expect(authHandler).toContain('getNeonAuth().handler().PATCH(request, context)');
  expect(authHandler).toContain('getNeonAuth().handler().DELETE(request, context)');
  expect(proxy).toContain('getNeonAuth().middleware({ loginUrl: "/login" })');
  expect(clientAuth).toContain("authClient.signOut({})");
  expect(loginActions).toContain("getNeonAuth().signIn.email({ email, password })");
  expect(loginActions).toContain("getNeonAuth().signUp.email({");
});

test("registration completes Neon email-code verification when sign-up requires it", () => {
  expect(loginActions).toContain("verificationRequired: true");
  expect(registerForm).toContain("authClient.emailOtp.verifyEmail({");
  expect(registerForm).toContain("authClient.emailOtp.sendVerificationOtp({");
  expect(registerForm).toContain('type: "email-verification"');
  expect(registerForm).toContain("Continue to sign in");
});
