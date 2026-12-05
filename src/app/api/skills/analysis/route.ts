import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { getCurrentSkillGapAnalysis } from "@/lib/skill-gap-service";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const analysis = await getCurrentSkillGapAnalysis(user.studentProfileId);
    return NextResponse.json({ analysis });
  } catch (error) {
    console.error("Unable to load skill analysis:", error);
    return NextResponse.json({ error: "Unable to load skill analysis." }, { status: 500 });
  }
}
