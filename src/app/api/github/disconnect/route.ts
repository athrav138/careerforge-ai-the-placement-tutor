import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { decryptGitHubToken } from "@/lib/github-token-crypto";
import { revokeAccessToken } from "@/lib/github-oauth";

// Disconnects GitHub: best-effort token revocation at GitHub, then deletes the
// connection and all derived data (repos, skill evidence, featured selections)
// via cascade. Stored credentials are removed with the row.
export async function POST() {
  try {
    const user = await getCurrentUser();
    if (!user || !user.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const connection = await prisma.gitHubConnection.findUnique({
      where: { studentProfileId: user.studentProfileId },
      select: { id: true, accessToken: true },
    });
    if (!connection) {
      return NextResponse.json({ success: true, message: "GitHub was not connected." });
    }

    try {
      const token = decryptGitHubToken(connection.accessToken);
      await revokeAccessToken(token);
    } catch {
      // Revocation is best-effort; local deletion proceeds regardless.
    }

    await prisma.gitHubConnection.delete({ where: { id: connection.id } });

    return NextResponse.json({ success: true, message: "GitHub disconnected successfully" });
  } catch (error) {
    console.error("GitHub disconnect error:", error);
    return NextResponse.json({ error: "Failed to disconnect GitHub" }, { status: 500 });
  }
}
