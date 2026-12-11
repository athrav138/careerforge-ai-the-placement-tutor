import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { jobSyncCooldownRemaining, syncJobListings } from "@/lib/job-sync";

export const dynamic = "force-dynamic";

export async function POST() {
  const user = await getCurrentUser();
  if (!user?.studentProfileId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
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
