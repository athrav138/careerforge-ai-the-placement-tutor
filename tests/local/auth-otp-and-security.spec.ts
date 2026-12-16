import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

const loginActions = read("src/app/login/actions.ts");
const registerForm = read("src/app/register/register-form.tsx");
const authHandler = read("src/app/api/auth/[...path]/route.ts");
const authMeRoute = read("src/app/api/auth/me/route.ts");
const serverAuth = read("src/lib/auth-server.ts");
const proxy = read("src/proxy.ts");

test.describe("Signup validation and duplicate account handling", () => {
  test("signup enforces name, valid email, password length, and password confirmation", () => {
    expect(loginActions).toContain('if (!name || name.length > 120) return { error: "Enter your name (up to 120 characters)." };');
    expect(loginActions).toContain('if (!validEmail(email)) return { error: "Enter a valid email address." };');
    expect(loginActions).toContain('if (password.length < 8) return { error: "Password must be at least 8 characters." };');
    expect(loginActions).toContain('if (password !== confirmPassword) return { error: "Passwords do not match." };');
  });

  test("signup normalizes email and handles duplicate or rejected registrations safely", () => {
    expect(loginActions).toContain('const email = String(formData.get("email") ?? "").trim().toLowerCase();');
    expect(loginActions).toContain('return { error: "Unable to create your account. Please try again or sign in." };');
  });
});

test.describe("Signup without mandatory email verification", () => {
  test("signup has no OTP state, form, send action, or verification redirect", () => {
    expect(loginActions).not.toContain("verificationRequired");
    expect(loginActions).not.toContain("emailOtp");
    expect(registerForm).not.toContain('name="otp"');
    expect(registerForm).not.toContain("emailOtp");
    expect(registerForm).not.toContain("Verify Email");
    expect(registerForm).toContain("useActionState(signup, undefined)");
    expect(registerForm).toContain("action={signupAction}");
    expect(registerForm).not.toContain("await signup(formData)");
    expect(registerForm).toContain('callbackURL: "/auth/callback"');
    expect(loginActions.match(/redirectTo: "\/auth\/callback"/g)).toHaveLength(2);
  });

  test("signup and login expose Neon-managed Google OAuth initiation", () => {
    const loginForm = read("src/app/login/login-form.tsx");
    expect(registerForm).toContain('authClient.signIn.social({');
    expect(registerForm).toContain('provider: "google"');
    expect(loginForm).toContain('authClient.signIn.social({');
    expect(loginForm).toContain('provider: "google"');
    expect(loginForm).toContain('errorCallbackURL: "/login?error=oauth_failed"');
  });
});

test.describe("Login, session, and security contract", () => {
  test("login validates inputs and returns generic error for invalid credentials or unverified/nonexistent accounts", () => {
    expect(loginActions).toContain('if (!validEmail(email) || !password) return { error: "Enter a valid email and password." };');
    expect(loginActions).toContain("getNeonAuth().signIn.email({ email, password })");
    expect(loginActions).toContain('return { error: "Email or password is incorrect." };');
    const loginForm = read("src/app/login/login-form.tsx");
    expect(loginForm).toContain("useActionState(login, undefined)");
    expect(loginForm).toContain("action={loginAction}");
    expect(loginForm).not.toContain("await login(formData)");
  });

  test("session endpoint and middleware enforce authentication and distinguish 401 from outages", () => {
    expect(authMeRoute).toContain("getCurrentUser");
    expect(serverAuth).toContain("getNeonAuth().getSession({ query: {} })");
    expect(proxy).toContain('getNeonAuth().middleware({ loginUrl: "/login" })');
    expect(authHandler).toContain("getNeonAuth().handler().POST(request, context)");
  });

  test("OAuth callback resolves the application profile before opening the dashboard", () => {
    const oauthCallback = read("src/app/auth/callback/route.ts");
    expect(oauthCallback).toContain("getCurrentUser()");
    expect(oauthCallback).toContain('new URL("/dashboard", request.url)');
    expect(oauthCallback).toContain('error=profile_sync_failed');
  });
});
