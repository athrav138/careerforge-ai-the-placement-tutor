import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { calculateReadiness } from "@/lib/readiness";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const readiness = await calculateReadiness(user.studentProfileId);
    return NextResponse.json(readiness, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch {
    return NextResponse.json({ error: "Unable to calculate readiness." }, { status: 500 });
  }
}
