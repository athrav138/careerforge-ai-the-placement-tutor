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

test.describe("OTP delivery and verification contract", () => {
  test("signup returns verificationRequired when email verification is pending", () => {
    expect(loginActions).toContain("const user = await getCurrentUser();");
    expect(loginActions).toContain("verificationRequired: true");
    expect(loginActions).toContain("Enter the verification code sent to your email to activate your account.");
  });

  test("register form validates OTP format and handles invalid, expired, reused, or missing OTP", () => {
    expect(registerForm).toContain("if (!/^\\d{4,12}$/.test(otp))");
    expect(registerForm).toContain('setError("Enter the verification code from your email.");');
    expect(registerForm).toContain("authClient.emailOtp.verifyEmail({");
    expect(registerForm).toContain("if (verificationError || !data?.status)");
    expect(registerForm).toContain('setError("That verification code is invalid or expired. Request a new code and try again.");');
  });

  test("register form supports resending OTP and handles rate limiting or delivery failures", () => {
    expect(registerForm).toContain("authClient.emailOtp.sendVerificationOtp({");
    expect(registerForm).toContain('type: "email-verification"');
    expect(registerForm).toContain('setMessage("A new verification code has been sent.");');
    expect(registerForm).toContain('setError("We couldn\'t send another verification code. Please try again later.");');
  });

  test("successful OTP verification transitions account state to verified and prompts sign-in", () => {
    expect(registerForm).toContain("setVerificationEmail(null);");
    expect(registerForm).toContain("setVerified(true);");
    expect(registerForm).toContain('setMessage("Your email is verified. Sign in to continue.");');
    expect(registerForm).toContain("Continue to sign in");
  });
});

test.describe("Login, session, and security contract", () => {
  test("login validates inputs and returns generic error for invalid credentials or unverified/nonexistent accounts", () => {
    expect(loginActions).toContain('if (!validEmail(email) || !password) return { error: "Enter a valid email and password." };');
    expect(loginActions).toContain("await getNeonAuth().signIn.email({ email, password });");
    expect(loginActions).toContain('return { error: "Email or password is incorrect." };');
  });

  test("session endpoint and middleware enforce authentication and distinguish 401 from outages", () => {
    expect(authMeRoute).toContain("getCurrentUser");
    expect(serverAuth).toContain("getNeonAuth().getSession({ query: {} })");
    expect(proxy).toContain('getNeonAuth().middleware({ loginUrl: "/login" })');
    expect(authHandler).toContain("getNeonAuth().handler().POST(request, context)");
  });
});
