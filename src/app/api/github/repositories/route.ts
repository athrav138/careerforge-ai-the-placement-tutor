import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { getGitHubSchemaCapabilities } from "@/lib/github-schema";
import { getGitHubConnectionForUser } from "@/lib/github-sync";
import type { Prisma } from "@prisma/client";

const SORTS = {
  updated: { updatedAt: "desc" },
  created: { createdAt: "desc" },
  stars: { stars: "desc" },
  forks: { forks: "desc" },
  name: { name: "asc" },
} as const;

type SortKey = keyof typeof SORTS;

// GET /api/github/repositories?page=&pageSize=&q=&visibility=&sort=&language=&topic=&forked=&archived=
// Returns a page of the student's SYNCED repositories. Filtering/sorting happen
// in the database over the complete synchronized dataset — nothing is fetched
// from GitHub on this request path.
export async function GET(request: Request) {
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
    const params = new URL(request.url).searchParams;

    const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(params.get("pageSize") ?? "24", 10) || 24));
    const q = (params.get("q") ?? "").trim().slice(0, 200);
    const visibility = params.get("visibility") ?? "all";
    const sortParam = (params.get("sort") ?? "updated") as SortKey;
    const sort = SORTS[sortParam] ?? SORTS.updated;
    const language = (params.get("language") ?? "").trim().slice(0, 100);
    const topic = (params.get("topic") ?? "").trim().slice(0, 100);
    const forkedParam = params.get("forked");
    const archivedParam = params.get("archived");

    const where: Prisma.GitHubRepositoryWhereInput = { connectionId: connection.id };

    if (visibility === "public") where.isPublic = true;
    else if (visibility === "private") where.isPublic = false;

    if (q) {
      where.OR = [
        { name: { contains: q, mode: "insensitive" } },
        { fullName: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { topics: { has: q.toLowerCase() } },
      ];
    }
    if (language) where.primaryLanguage = { equals: language, mode: "insensitive" };
    if (topic) where.topics = { has: topic.toLowerCase() };
    if (caps.extendedRepos) {
      if (forkedParam === "true") where.isFork = true;
      if (forkedParam === "false") where.isFork = false;
      if (archivedParam === "true") where.isArchived = true;
      if (archivedParam === "false") where.isArchived = false;
    }

    const [total, repositories] = await Promise.all([
      prisma.gitHubRepository.count({ where }),
      prisma.gitHubRepository.findMany({
        where,
        orderBy: sort,
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          repositoryId: true,
          name: true,
          fullName: true,
          description: true,
          url: true,
          primaryLanguage: true,
          languages: true,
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
          lastSyncedAt: true,
          ...(caps.extendedRepos
            ? { isFork: true, isArchived: true, watchers: true, openIssues: true, defaultBranch: true, ownerLogin: true, homepageUrl: true, readmeUrl: true, licenseName: true, diskUsage: true, enrichedAt: true }
            : {}),
        },
      }),
    ]);

    // Lightweight facets for the filter UI (computed over the full dataset).
    const [languageGroups, publicCount, privateCount] = await Promise.all([
      prisma.gitHubRepository.groupBy({
        by: ["primaryLanguage"],
        where: { connectionId: connection.id, primaryLanguage: { not: null } },
        _count: { _all: true },
      }),
      prisma.gitHubRepository.count({ where: { connectionId: connection.id, isPublic: true } }),
      prisma.gitHubRepository.count({ where: { connectionId: connection.id, isPublic: false } }),
    ]);

    return NextResponse.json({
      repositories,
      total,
      page,
      pageSize,
      facets: {
        languages: languageGroups
          .map((g) => ({ language: g.primaryLanguage, count: g._count._all }))
          .sort((a, b) => b.count - a.count),
        visibility: { public: publicCount, private: privateCount },
      },
      syncedAt: connection.lastSyncedAt,
      extendedMetadata: caps.extendedRepos,
    });
  } catch (error) {
    console.error("GitHub repositories error:", error);
    return NextResponse.json({ error: "Failed to fetch repositories." }, { status: 500 });
  }
}
