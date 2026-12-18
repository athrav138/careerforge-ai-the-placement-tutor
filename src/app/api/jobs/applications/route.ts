import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { readBoundedJsonBody } from "@/lib/bounded-request-body";
import { listApplications, saveOpportunity } from "@/lib/jobs";
import { isJobApplicationStage } from "@/lib/job-matching";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const result = await listApplications(user.studentProfileId);
    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return NextResponse.json({ error: "Unable to load applications." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const parsed = await readBoundedJsonBody(request, 16 * 1024);
    if ("error" in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    if (!parsed.data || typeof parsed.data !== "object" || Array.isArray(parsed.data)) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    const body = parsed.data as { jobListingId?: unknown; stage?: unknown };

    const jobListingId = typeof body?.jobListingId === "string" ? body.jobListingId : null;
    if (!jobListingId || jobListingId.length > 64) {
      return NextResponse.json({ error: "jobListingId is required." }, { status: 400 });
    }
    const stage = body.stage === undefined ? "SAVED" : body.stage;
    if (!isJobApplicationStage(stage)) {
      return NextResponse.json({ error: "Invalid stage." }, { status: 400 });
    }

    const result = await saveOpportunity(user.studentProfileId, jobListingId, stage);
    if (result.ok === false) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ id: result.id }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Unable to save application." }, { status: 500 });
  }
}
