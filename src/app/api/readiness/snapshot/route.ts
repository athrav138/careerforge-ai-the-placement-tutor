import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { calculateReadiness, storeDailyReadinessSnapshot } from "@/lib/readiness";

export async function POST() {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const readiness = await calculateReadiness(user.studentProfileId);
    const snapshot = await storeDailyReadinessSnapshot(user.studentProfileId, readiness);
    return NextResponse.json({ snapshotId: snapshot.id, createdAt: snapshot.createdAt.toISOString() });
  } catch (error) {
    console.error("Unable to record readiness snapshot:", error);
    return NextResponse.json({ error: "Unable to record readiness snapshot." }, { status: 500 });
  }
}
