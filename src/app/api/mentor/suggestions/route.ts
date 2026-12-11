import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { buildMentorContext } from "@/lib/mentor/context";
import { buildSuggestedQuestions } from "@/lib/mentor/suggestions";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user?.studentProfileId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  try {
    const context = await buildMentorContext(user.studentProfileId);
    return NextResponse.json(
      { questions: buildSuggestedQuestions(context) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Unable to build mentor suggestions:", error);
    return NextResponse.json({ error: "Unable to load mentor suggestions." }, { status: 500 });
  }
}
