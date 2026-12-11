import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { getOpportunityDetail } from "@/lib/jobs";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user?.studentProfileId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!id || id.length > 64) {
    return NextResponse.json({ error: "Invalid opportunity id." }, { status: 400 });
  }

  try {
    const detail = await getOpportunityDetail(id, user.studentProfileId);
    if (!detail.schemaReady) {
      return NextResponse.json(
        { error: "Job matching requires a pending database migration." },
        { status: 503 },
      );
    }
    if (!detail.listing) {
      return NextResponse.json({ error: "Opportunity not found." }, { status: 404 });
    }
    return NextResponse.json(detail, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("Unable to load job opportunity:", error);
    return NextResponse.json({ error: "Unable to load opportunity." }, { status: 500 });
  }
}
