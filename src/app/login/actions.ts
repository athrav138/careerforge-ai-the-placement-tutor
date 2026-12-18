"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getNeonAuth } from "@/lib/auth-server";

export type AuthActionResult = {
  error?: string;
  redirectTo?: "/auth/callback";
};

function validEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function sanitizedAuthFailure(operation: string, error: unknown) {
  const details = error && typeof error === "object"
    ? error as { name?: unknown; message?: unknown; stack?: unknown; status?: unknown; code?: unknown }
    : {};
  const redact = (value: unknown) => typeof value === "string"
    ? value
      .replace(/(?:postgres(?:ql)?|https?):\/\/[^\s"'<>]+/gi, "[REDACTED_URL]")
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[REDACTED_EMAIL]")
      .replace(/\bBearer\s+\S+/gi, "Bearer [REDACTED]")
      .replace(/\b(?:eyJ[A-Za-z0-9_-]{10,}\.){2}[A-Za-z0-9_-]+\b/g, "[REDACTED_TOKEN]")
      .slice(0, 4000)
    : undefined;
  const code = typeof details.code === "string" && /^[A-Z0-9_-]{1,64}$/i.test(details.code)
    ? details.code
    : undefined;

  console.error("Neon Auth operation failed.", {
    operation,
    errorName: typeof details.name === "string" ? details.name.slice(0, 64) : "UnknownError",
    status: typeof details.status === "number" ? details.status : undefined,
    code,
    message: redact(details.message),
    stack: redact(details.stack),
  });
}

export async function login(_previousState: AuthActionResult | undefined, formData: FormData): Promise<AuthActionResult> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!validEmail(email) || !password) return { error: "Enter a valid email and password." };

  let error: unknown;
  try {
    ({ error } = await getNeonAuth().signIn.email({ email, password }));
  } catch {
    console.warn("Neon Auth sign-in request failed before a response was received.");
    return { error: "Sign-in is temporarily unavailable. Please try again." };
  }
  if (error) {
    const safeError = error as { status?: number; code?: string };
    console.warn("Neon Auth sign-in rejected", { status: safeError.status, code: safeError.code });
    return { error: "Email or password is incorrect." };
  }

  revalidatePath("/dashboard", "layout");
  // The Next.js adapter has just written the session cookie to the outgoing
  // response. Navigate after the action response so the callback can read it.
  return { redirectTo: "/auth/callback" };
}

export async function signup(_previousState: AuthActionResult | undefined, formData: FormData): Promise<AuthActionResult> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (!name || name.length > 120) return { error: "Enter your name (up to 120 characters)." };
  if (!validEmail(email)) return { error: "Enter a valid email address." };
  if (password.length < 8) return { error: "Password must be at least 8 characters." };
  if (password !== confirmPassword) return { error: "Passwords do not match." };

  let error: unknown;
  const signupStartedAt = Date.now();
  console.info("Neon Auth signup request started.", { operation: "signup.email" });
  try {
    ({ error } = await getNeonAuth().signUp.email({
      email,
      name,
      password,
    }));
    const safeError = error as { status?: number; code?: string } | undefined;
    console.info("Neon Auth signup request completed.", {
      operation: "signup.email",
      elapsedMs: Date.now() - signupStartedAt,
      rejected: Boolean(error),
      status: safeError?.status,
      code: safeError?.code,
    });
  } catch (signupError) {
    sanitizedAuthFailure("signup.email", signupError);
    return { error: "Unable to create your account. Please try again." };
  }
  if (error) {
    const safeError = error as { status?: number; code?: string; message?: string };
    const requestHeaders = await headers();
    const rawOrigin = requestHeaders.get("origin");
    const rawRequestId = requestHeaders.get("x-request-id");
    let requestOrigin: string | null = null;
    try {
      requestOrigin = rawOrigin ? new URL(rawOrigin).origin : null;
    } catch {
      // Keep malformed, user-controlled origin text out of logs.
    }
    console.warn("Neon Auth sign-up rejected", {
      timestampUtc: new Date().toISOString(),
      method: "POST",
      path: "/sign-up/email",
      origin: requestOrigin,
      requestId: rawRequestId && /^[A-Za-z0-9._:-]{1,128}$/.test(rawRequestId) ? rawRequestId : null,
      status: safeError.status,
      sdkCode: safeError.code,
      providerMessage: typeof safeError.message === "string"
        ? safeError.message
          .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]")
          .replace(/\b(?:eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+)\b/g, "[REDACTED_TOKEN]")
          .slice(0, 240)
        : null,
    });
    return { error: "Unable to create your account. Please try again or sign in." };
  }

  revalidatePath("/dashboard", "layout");
  // The Next.js adapter has just written the session cookie to the outgoing
  // response. Navigate after the action response so the callback can read it.
  return { redirectTo: "/auth/callback" };
}

export async function requestPasswordReset(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!validEmail(email)) return { error: "Enter a valid email address." };

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!siteUrl) return { error: "Password recovery is not configured for this site." };

  try {
    const redirectTo = new URL("/reset-password", siteUrl).toString();
    const { error } = await getNeonAuth().requestPasswordReset({ email, redirectTo });
    if (error) return { error: "Password reset could not be started. Please try again later." };
  } catch {
    console.warn("Password reset request failed before a response was received.");
    return { error: "Password reset could not be started. Please try again later." };
  }

  return { message: "If an account exists for that email, a reset link will arrive shortly." };
}

export async function updatePassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  const token = String(formData.get("token") ?? "");
  if (!token) return { error: "Your reset link is invalid or has expired. Request a new one." };
  if (password.length < 8) return { error: "Password must be at least 8 characters." };
  if (password !== confirmPassword) return { error: "Passwords do not match." };

  try {
    const { error } = await getNeonAuth().resetPassword({ newPassword: password, token });
    if (error) return { error: "Unable to update your password. Request a new reset link and try again." };
  } catch (resetError) {
    sanitizedAuthFailure("password.reset", resetError);
    return { error: "Unable to update your password. Request a new reset link and try again." };
  }

  revalidatePath("/", "layout");
  return { message: "Your password has been updated. You can now sign in." };
}
