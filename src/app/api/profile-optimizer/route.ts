import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { getProfileOptimizerAnalysis } from "@/lib/profile-optimizer";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user?.studentProfileId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    const analysis = await getProfileOptimizerAnalysis(user.studentProfileId);
    if (!analysis) {
      return NextResponse.json({ error: "Student profile not found." }, { status: 404 });
    }
    return NextResponse.json(analysis.report, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("Unable to calculate profile quality:", error);
    return NextResponse.json({ error: "Unable to calculate profile quality." }, { status: 500 });
  }
}
