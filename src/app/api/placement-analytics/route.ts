import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { getPlacementAnalytics } from "@/lib/placement-analytics";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user?.studentProfileId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  try {
    const analytics = await getPlacementAnalytics(user.studentProfileId);
    return NextResponse.json(analytics, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Unable to load placement analytics:", error);
    return NextResponse.json({ error: "Unable to load placement analytics." }, { status: 500 });
  }
}
