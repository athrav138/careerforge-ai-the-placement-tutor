import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";

export async function GET(request: Request) {
  try {
    console.info("Authentication callback session resolution started.", { operation: "auth.callback" });
    const user = await getCurrentUser();
    if (!user) {
      console.warn("Authentication callback has no active session.", { operation: "auth.callback" });
      return NextResponse.redirect(new URL("/login?error=auth_failed", request.url));
    }

    console.info("Authentication callback profile resolution completed.", { operation: "auth.callback" });
    return NextResponse.redirect(new URL("/dashboard", request.url));
  } catch (error) {
    const details = error && typeof error === "object"
      ? error as { name?: unknown; message?: unknown; stack?: unknown; code?: unknown }
      : {};
    const redact = (value: unknown) => typeof value === "string"
      ? value
        .replace(/(?:postgres(?:ql)?|https?):\/\/[^\s"'<>]+/gi, "[REDACTED_URL]")
        .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[REDACTED_EMAIL]")
        .replace(/\bBearer\s+\S+/gi, "Bearer [REDACTED]")
        .replace(/\b(?:eyJ[A-Za-z0-9_-]{10,}\.){2}[A-Za-z0-9_-]+\b/g, "[REDACTED_TOKEN]")
        .slice(0, 4000)
      : undefined;
    console.error("Authentication callback profile resolution failed.", {
      operation: "auth.callback",
      errorName: typeof details.name === "string" ? details.name.slice(0, 64) : "UnknownError",
      code: typeof details.code === "string" && /^[A-Z0-9_-]{1,64}$/i.test(details.code) ? details.code : undefined,
      message: redact(details.message),
      stack: redact(details.stack),
    });
    return NextResponse.redirect(new URL("/login?error=profile_sync_failed", request.url));
  }
}
