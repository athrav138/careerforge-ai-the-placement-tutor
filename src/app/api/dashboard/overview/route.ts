import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { getDashboardOverview } from "@/lib/dashboard-overview";

export async function GET() {
  let user;
  try {
    user = await getCurrentUser();
  } catch {
    return NextResponse.json(
      { error: "Session verification is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  if (!user.studentProfileId) {
    return NextResponse.json({ error: "Complete your profile before loading the dashboard." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const overview = await getDashboardOverview(
      { name: user.name, email: user.email, onboardingComplete: user.onboardingComplete },
      user.studentProfileId,
    );
    return NextResponse.json(overview, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("Dashboard overview failed:", error);
    return NextResponse.json({ error: "Unable to load your dashboard." }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
