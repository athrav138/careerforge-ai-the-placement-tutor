import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { decryptGitHubToken } from "@/lib/github-token-crypto";
import { revokeAccessToken } from "@/lib/github-oauth";
import { getGitHubSchemaCapabilities } from "@/lib/github-schema";

// Disconnects GitHub: best-effort token revocation at GitHub, clears stored
// credentials, and marks the connection inactive/disconnected while retaining
// repository history, skill evidence, and featured selections as historical
// records (excluded from active Career Intelligence scoring until reconnect).
export async function POST() {
  try {
    const user = await getCurrentUser();
    if (!user || !user.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const [connection, caps] = await Promise.all([
      prisma.gitHubConnection.findUnique({
        where: { studentProfileId: user.studentProfileId },
        select: { id: true, accessToken: true, isActive: true },
      }),
      getGitHubSchemaCapabilities(),
    ]);
    if (!connection) {
      return NextResponse.json({ success: true, disconnected: true, historicalDataRetained: false, message: "GitHub was not connected." });
    }

    if (connection.accessToken) {
      try {
        const token = decryptGitHubToken(connection.accessToken);
        await revokeAccessToken(token);
      } catch {
        // Revocation is best-effort; local credential clearing proceeds regardless.
      }
    }

    await prisma.gitHubConnection.update({
      where: { id: connection.id },
      select: { id: true },
      data: {
        accessToken: "",
        scope: null,
        isActive: false,
        ...(caps.githubAppAuth
          ? {
              refreshToken: null,
              tokenExpiresAt: null,
              refreshTokenExpiresAt: null,
              githubUserId: null,
            }
          : {}),
        ...(caps.connectionMeta
          ? {
              syncStatus: "DISCONNECTED",
              syncError: "GitHub account disconnected. Reconnect to refresh repository and skill evidence.",
              syncStartedAt: null,
            }
          : {}),
      },
    });

    return NextResponse.json({
      success: true,
      disconnected: true,
      historicalDataRetained: true,
      message: "GitHub disconnected; credentials removed and historical portfolio data retained.",
    });
  } catch (error) {
    console.error("GitHub disconnect error:", error);
    return NextResponse.json({ error: "Failed to disconnect GitHub" }, { status: 500 });
  }
}
