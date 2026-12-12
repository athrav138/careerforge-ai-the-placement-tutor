import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getCurrentUser } from "@/lib/auth-server";
import { connectAndSyncGitHub, syncGitHubConnection, GitHubSyncError } from "@/lib/github-sync";
import { synchronizeRoadmapAfterEvidence } from "@/lib/roadmap-sync";

// POST /api/github/sync
// Two supported modes:
//  1. OAuth/PAT stored token: empty body → resync using the stored credential.
//  2. Legacy direct token: { accessToken, username } → validate, store, sync.
// The access token is never echoed back in any response.
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const body: unknown = await request.json().catch(() => null);
    const hasTokenPayload =
      body !== null &&
      typeof body === "object" &&
      typeof (body as Record<string, unknown>).accessToken === "string";

    if (hasTokenPayload) {
      const { accessToken, username } = body as Record<string, unknown>;
      if (
        typeof accessToken !== "string" || accessToken.length > 512 || !accessToken.trim() ||
        typeof username !== "string" || username.length > 39 || !username.trim()
      ) {
        return NextResponse.json({ error: "A valid access token and username are required." }, { status: 400 });
      }
      const summary = await connectAndSyncGitHub(user.studentProfileId, accessToken.trim());
      await synchronizeRoadmapAfterEvidence({ studentProfileId: user.studentProfileId, event: "GITHUB_EVIDENCE_SYNCED", eventId: randomUUID() });
      return NextResponse.json({ success: true, ...summary });
    }

    const summary = await syncGitHubConnection(user.studentProfileId);
    if (summary.status !== "AUTH_ERROR") {
      await synchronizeRoadmapAfterEvidence({ studentProfileId: user.studentProfileId, event: "GITHUB_EVIDENCE_SYNCED", eventId: randomUUID() });
    }
    return NextResponse.json({ success: summary.status !== "AUTH_ERROR", ...summary });
  } catch (error) {
    if (error instanceof GitHubSyncError) {
      const status =
        error.code === "AUTH" ? 401 :
        error.code === "RATE_LIMITED" ? 429 :
        error.code === "NOT_CONNECTED" ? 404 : 500;
      return NextResponse.json({ error: error.message, code: error.code }, { status });
    }
    console.error("GitHub sync error:", error);
    return NextResponse.json({ error: "Failed to sync GitHub data." }, { status: 500 });
  }
}
