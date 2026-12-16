import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { jobSyncCooldownRemaining, syncJobListings } from "@/lib/job-sync";

export const dynamic = "force-dynamic";

function hasValidWorkerSecret(request: Request): boolean {
  const secret = (process.env.JOB_SYNC_WORKER_SECRET || process.env.CRON_SECRET || "").trim();
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return false;
  const token = header.slice(7).trim();
  if (!token) return false;
  const digestA = createHash("sha256").update(token).digest();
  const digestB = createHash("sha256").update(secret).digest();
  return timingSafeEqual(digestA, digestB);
}

export async function POST(request: Request) {
  if (!hasValidWorkerSecret(request)) {
    let user: Awaited<ReturnType<typeof getCurrentUser>>;
    try {
      user = await getCurrentUser();
    } catch {
      return NextResponse.json({ error: "Authentication service unavailable." }, { status: 503 });
    }
    if (!user?.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    return NextResponse.json(
      { error: "Global job synchronization is restricted to authorized background workers." },
      { status: 403 },
    );
  }

  const cooldownMs = jobSyncCooldownRemaining();
  if (cooldownMs > 0) {
    return NextResponse.json(
      { error: "A sync ran recently. Try again later.", retryAfterSeconds: Math.ceil(cooldownMs / 1000) },
      { status: 429 },
    );
  }

  try {
    const result = await syncJobListings();
    if (!result.schemaReady) {
      return NextResponse.json(
        { error: "Job matching requires a pending database migration." },
        { status: 503 },
      );
    }
    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("Job provider sync failed:", error);
    return NextResponse.json({ error: "Job provider sync failed." }, { status: 502 });
  }
}
