import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { getGitHubConnectionForUser } from "@/lib/github-sync";
import { getGitHubSchemaCapabilities } from "@/lib/github-schema";

// GET /api/github/activity — development activity derived ONLY from stored
// repository push timestamps. No fabricated contribution streaks: GitHub's
// events/contributions endpoints are not queried here, so the UI labels this
// as repository-level activity, not commit-level contributions.
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const connection = await getGitHubConnectionForUser(user.studentProfileId);
    if (!connection) {
      return NextResponse.json({ error: "GitHub not connected" }, { status: 404 });
    }

    const caps = await getGitHubSchemaCapabilities();
    const repos = await prisma.gitHubRepository.findMany({
      where: { connectionId: connection.id, isPublic: true, ...(caps.repositoryAccessibility ? { isAccessible: true } : {}) },
      select: {
        id: true, name: true, fullName: true, url: true, primaryLanguage: true,
        pushedAt: true, isPublic: true, stars: true, forks: true,
      },
      orderBy: { pushedAt: "desc" },
    });

    const now = Date.now();
    const DAY = 24 * 60 * 60 * 1000;
    const windows = { last7d: 0, last30d: 0, last90d: 0, last365d: 0, older: 0, never: 0 };
    let newestPush: Date | null = null;

    for (const repo of repos) {
      if (!repo.pushedAt) { windows.never += 1; continue; }
      const age = now - repo.pushedAt.getTime();
      if (!newestPush || repo.pushedAt > newestPush) newestPush = repo.pushedAt;
      if (age <= 7 * DAY) windows.last7d += 1;
      else if (age <= 30 * DAY) windows.last30d += 1;
      else if (age <= 90 * DAY) windows.last90d += 1;
      else if (age <= 365 * DAY) windows.last365d += 1;
      else windows.older += 1;
    }

    const mostActive = repos
      .filter((r) => r.pushedAt)
      .slice(0, 10)
      .map((r) => ({
        id: r.id, name: r.name, fullName: r.fullName, url: r.url,
        primaryLanguage: r.primaryLanguage, pushedAt: r.pushedAt, stars: r.stars, forks: r.forks,
      }));

    const stale = repos
      .filter((r) => !r.pushedAt || now - r.pushedAt.getTime() > 365 * DAY)
      .slice(0, 10)
      .map((r) => ({ id: r.id, name: r.name, url: r.url, pushedAt: r.pushedAt }));

    return NextResponse.json({
      dataSource: "repository_push_timestamps",
      disclaimer: "Based on each repository's last push timestamp. Commit-level activity is available per repository in the detail view.",
      totalRepositories: repos.length,
      windows,
      newestPush,
      mostActive,
      inactive: stale,
      syncedAt: connection.lastSyncedAt,
    });
  } catch (error) {
    console.error("GitHub activity error:", error);
    return NextResponse.json({ error: "Failed to load activity." }, { status: 500 });
  }
}
