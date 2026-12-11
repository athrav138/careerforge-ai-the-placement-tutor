import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { listApplications, saveOpportunity } from "@/lib/jobs";
import { isJobApplicationStage } from "@/lib/job-matching";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user?.studentProfileId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  try {
    const result = await listApplications(user.studentProfileId);
    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("Unable to list job applications:", error);
    return NextResponse.json({ error: "Unable to load applications." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user?.studentProfileId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let body: { jobListingId?: unknown; stage?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const jobListingId = typeof body.jobListingId === "string" ? body.jobListingId : null;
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
}
