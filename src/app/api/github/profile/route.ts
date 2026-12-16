import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { getGitHubSchemaCapabilities } from "@/lib/github-schema";

// GET /api/github/profile — connected account profile + portfolio metrics.
// Profile fields come from the cached GitHub /user snapshot stored at sync
// time; nothing is fabricated when GitHub did not return a field.
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || !user.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const caps = await getGitHubSchemaCapabilities();
    const connection = await prisma.gitHubConnection.findUnique({
      where: { studentProfileId: user.studentProfileId },
      select: {
        id: true,
        username: true,
        lastSyncedAt: true,
        isActive: true,
        createdAt: true,
        scope: true,
        ...(caps.connectionMeta ? { profileSnapshot: true, syncStatus: true, totalRepositories: true } : {}),
        ...(caps.githubAppAuth ? { authMode: true } : {}),
        repositories: {
          where: { isPublic: true, ...(caps.repositoryAccessibility ? { isAccessible: true } : {}) },
          select: {
            id: true,
            repositoryId: true,
            name: true,
            fullName: true,
            description: true,
            url: true,
            primaryLanguage: true,
            stars: true,
            forks: true,
            topics: true,
            isPublic: true,
            hasReadme: true,
            readmeLength: true,
            hasLicense: true,
            createdAt: true,
            updatedAt: true,
            pushedAt: true,
          },
          orderBy: { stars: "desc" },
        },
        skillEvidence: {
          select: {
            id: true,
            skill: { select: { id: true, name: true, category: true } },
            confidence: true,
            evidenceCount: true,
            repositoryIds: true,
            ...(caps.skillProvenance ? { evidenceTypes: true, verificationStatus: true } : {}),
          },
        },
      },
    });

    if (!connection) {
      return NextResponse.json({ error: "GitHub not connected" }, { status: 404 });
    }

    const repos = connection.repositories;
    const syncStatus = caps.connectionMeta ? ((connection as { syncStatus?: string }).syncStatus ?? "IDLE") : "IDLE";
    const skills = ["SYNCED", "PARTIAL"].includes(syncStatus) ? connection.skillEvidence : [];

    const snapshot = (connection as { profileSnapshot?: Record<string, unknown> | null }).profileSnapshot ?? null;
    const organizations = Array.isArray(snapshot?.organizations)
      ? (snapshot.organizations as { login: string; html_url: string }[])
      : [];

    const profileMetrics = {
      totalRepositories: repos.length,
      publicRepositories: repos.length,
      privateRepositories: 0,
      totalStars: repos.reduce((sum, r) => sum + r.stars, 0),
      publicStars: repos.reduce((sum, r) => sum + r.stars, 0),
      totalForks: repos.reduce((sum, r) => sum + r.forks, 0),
      repositoriesWithReadme: repos.filter((r) => r.hasReadme).length,
      repositoriesWithLicense: repos.filter((r) => r.hasLicense).length,
      uniqueLanguages: new Set(repos.map((r) => r.primaryLanguage).filter(Boolean)).size,
      totalSkills: skills.length,
      highConfidenceSkills: skills.filter((s) => s.confidence === "HIGH").length,
    };

    return NextResponse.json({
      connection: {
        id: connection.id,
        username: connection.username,
        lastSyncedAt: connection.lastSyncedAt,
        isActive: connection.isActive,
        connectedAt: connection.createdAt,
        scope: connection.scope,
        syncStatus,
        authorizationModel: "PUBLIC_REPOSITORIES_ONLY",
        authMode: caps.githubAppAuth ? (connection as { authMode?: string }).authMode ?? "LEGACY_OAUTH" : "LEGACY_OAUTH",
      },
      profile: snapshot,
      organizations,
      metrics: profileMetrics,
      repositories: repos,
      skills,
    });
  } catch (error) {
    console.error("GitHub profile error:", error);
    return NextResponse.json({ error: "Failed to fetch GitHub profile." }, { status: 500 });
  }
}
