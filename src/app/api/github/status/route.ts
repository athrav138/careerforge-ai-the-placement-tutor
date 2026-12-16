import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { getGitHubSchemaCapabilities } from "@/lib/github-schema";
import { getGitHubConnectionForUser, getGitHubConnectionMeta } from "@/lib/github-sync";

// Connection + synchronization status for the dashboard.
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const [connection, caps] = await Promise.all([
      getGitHubConnectionForUser(user.studentProfileId),
      getGitHubSchemaCapabilities(),
    ]);

    if (!connection) {
      return NextResponse.json({
        connected: false,
        oauthConfigured: Boolean(process.env.GITHUB_APP_CLIENT_ID && process.env.GITHUB_APP_CLIENT_SECRET),
        authorizationModel: "PUBLIC_REPOSITORIES_ONLY",
        privateRepositoriesSupported: false,
      });
    }

    const visibleRepositoryWhere = {
      connectionId: connection.id,
      isPublic: true,
      ...(caps.repositoryAccessibility ? { isAccessible: true } : {}),
    };
    const [repoCount, quarantinedRepositoryCount] = await Promise.all([
      prisma.gitHubRepository.count({ where: visibleRepositoryWhere }),
      prisma.gitHubRepository.count({
        where: {
          connectionId: connection.id,
          OR: [
            { isPublic: false },
            ...(caps.repositoryAccessibility ? [{ isAccessible: false }] : []),
          ],
        },
      }),
    ]);
    const meta = caps.connectionMeta ? await getGitHubConnectionMeta(connection.id, caps) : null;
    const isDisconnected = !connection.isActive || (caps.connectionMeta && meta?.syncStatus === "DISCONNECTED");

    return NextResponse.json({
      connected: !isDisconnected,
      disconnected: isDisconnected,
      historicalDataRetained: repoCount > 0 || quarantinedRepositoryCount > 0,
      username: connection.username,
      isActive: connection.isActive,
      scope: connection.scope,
      lastSyncedAt: connection.lastSyncedAt,
      connectedAt: connection.createdAt,
      syncStatus: caps.connectionMeta ? (meta?.syncStatus ?? "IDLE") : "IDLE",
      syncError: caps.connectionMeta ? (meta?.syncError ?? null) : null,
      syncStartedAt: caps.connectionMeta ? (meta?.syncStartedAt ?? null) : null,
      totalRepositories: caps.connectionMeta ? (meta?.totalRepositories ?? repoCount) : repoCount,
      repositoryCount: repoCount,
      quarantinedRepositoryCount,
      authorizationModel: "PUBLIC_REPOSITORIES_ONLY",
      privateRepositoriesSupported: false,
      needsReconnect: isDisconnected || Boolean(caps.connectionMeta && meta?.syncStatus === "AUTH_ERROR") || Boolean(caps.githubAppAuth && meta?.authMode !== "GITHUB_APP_PUBLIC"),
      featuredSupported: caps.featured,
      extendedMetadata: caps.extendedRepos,
      oauthConfigured: Boolean(process.env.GITHUB_APP_CLIENT_ID && process.env.GITHUB_APP_CLIENT_SECRET),
    });
  } catch (error) {
    console.error("GitHub status error:", error);
    return NextResponse.json({ error: "Failed to load GitHub status." }, { status: 500 });
  }
}
