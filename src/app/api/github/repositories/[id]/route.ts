import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { GitHubClient } from "@/lib/github-client";
import { analyzeReadme } from "@/lib/github-readme";
import { evaluateProject } from "@/lib/github-project-score";
import { getGitHubSchemaCapabilities } from "@/lib/github-schema";
import { getGitHubAppAccessTokenForUser } from "@/lib/github-sync";

// GET /api/github/repositories/[id]
// [id] is the internal GitHubRepository row id (never a raw GitHub repo id
// supplied by the client for lookup — ownership is enforced via the session).
export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const params = await context.params;
    const user = await getCurrentUser();
    if (!user?.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const connection = await prisma.gitHubConnection.findUnique({
      where: { studentProfileId: user.studentProfileId },
      select: { id: true, username: true },
    });
    if (!connection) {
      return NextResponse.json({ error: "GitHub not connected" }, { status: 404 });
    }

    const caps = await getGitHubSchemaCapabilities();

    const repo = await prisma.gitHubRepository.findFirst({
      where: { id: params.id, connectionId: connection.id, isPublic: true, ...(caps.repositoryAccessibility ? { isAccessible: true } : {}) },
      select: {
        id: true, repositoryId: true, name: true, fullName: true, description: true,
        url: true, primaryLanguage: true, languages: true, stars: true, forks: true,
        topics: true, isPublic: true, hasReadme: true, readmeLength: true, hasLicense: true,
        createdAt: true, updatedAt: true, pushedAt: true, lastSyncedAt: true,
        ...(caps.extendedRepos
          ? { isFork: true, isArchived: true, watchers: true, openIssues: true, defaultBranch: true, ownerLogin: true, homepageUrl: true, readmeUrl: true, licenseName: true, diskUsage: true, enrichedAt: true }
          : {}),
      },
    });
    if (!repo) {
      return NextResponse.json({ error: "Repository not found." }, { status: 404 });
    }

    const evaluation = evaluateProject({
      name: repo.name,
      description: repo.description,
      topics: repo.topics,
      primaryLanguage: repo.primaryLanguage,
      languages: (repo.languages as Record<string, number> | null) ?? null,
      stars: repo.stars,
      forks: repo.forks,
      hasReadme: repo.hasReadme,
      readmeLength: repo.readmeLength,
      hasLicense: repo.hasLicense,
      isFork: caps.extendedRepos ? (repo as { isFork?: boolean }).isFork === true : false,
      isArchived: caps.extendedRepos ? (repo as { isArchived?: boolean }).isArchived === true : false,
      pushedAt: repo.pushedAt,
      createdAt: repo.createdAt,
      homepageUrl: caps.extendedRepos ? (repo as { homepageUrl?: string | null }).homepageUrl ?? null : null,
    });

    // Live detail fetch (bounded: 5 requests). Failures degrade to stored data.
    let liveRepository: {
      watchers: number | null;
      openIssues: number | null;
      defaultBranch: string | null;
      licenseName: string | null;
      homepage: string | null;
      visibility: string | null;
    } | null = null;
    let live: {
      readme: { available: boolean; analysis: ReturnType<typeof analyzeReadme>; excerpt: string | null; url: string | null } | null;
      commits: { sha: string; message: string; author: string | null; date: string | null; url: string }[];
      contributors: { login: string; contributions: number }[];
      releases: { tag: string; name: string | null; publishedAt: string | null; url: string }[];
      liveDetailAvailable: boolean;
    } | null = null;

    try {
      const token = await getGitHubAppAccessTokenForUser(user.studentProfileId);
      const client = new GitHubClient(token);
      const [owner, repoName] = repo.fullName.split("/");
      const [detail, readme, commits, contributors, releases] = await Promise.all([
        client.getRepository(owner, repoName),
        client.getRepositoryReadme(owner, repoName),
        client.getRecentCommits(owner, repoName, 10),
        client.getContributors(owner, repoName, 10),
        client.getReleases(owner, repoName, 5),
      ]);
      liveRepository = {
        watchers: detail.watchers_count ?? null,
        openIssues: detail.open_issues_count ?? null,
        defaultBranch: detail.default_branch ?? null,
        licenseName: detail.license?.name ?? detail.license?.spdx_id ?? null,
        homepage: detail.homepage?.trim() ? detail.homepage : null,
        visibility: detail.visibility ?? null,
      };
      const readmeText = GitHubClient.decodeReadme(readme);
      live = {
        readme: readmeText
          ? {
              available: true,
              analysis: analyzeReadme(readmeText),
              excerpt: readmeText.slice(0, 4000),
              url: readme?.html_url ?? repo.url + "/blob/HEAD/README.md",
            }
          : { available: false, analysis: null, excerpt: null, url: repo.url + "/blob/HEAD/README.md" },
        commits: commits.slice(0, 10).map((c) => ({
          sha: c.sha.slice(0, 7),
          message: (c.commit?.message ?? "").split("\n")[0].slice(0, 200),
          author: c.commit?.author?.name ?? null,
          date: c.commit?.author?.date ?? null,
          url: c.html_url,
        })),
        contributors: contributors.slice(0, 10).map((c) => ({ login: c.login, contributions: c.contributions })),
        releases: releases.slice(0, 5).map((r) => ({
          tag: r.tag_name,
          name: r.name ?? null,
          publishedAt: r.published_at ?? null,
          url: r.html_url,
        })),
        liveDetailAvailable: true,
      };
    } catch {
      live = null;
    }

    return NextResponse.json({
      repository: repo,
      evaluation: { ...evaluation, note: "Portfolio-quality estimate computed from available evidence; not an official GitHub metric." },
      live,
      liveRepository,
      connection: { username: connection.username },
      links: {
        repository: repo.url,
        source: `${repo.url}/tree/${liveRepository?.defaultBranch ?? (repo as { defaultBranch?: string | null }).defaultBranch ?? "HEAD"}`,
        issues: `${repo.url}/issues`,
        pullRequests: `${repo.url}/pulls`,
        releases: `${repo.url}/releases`,
      },
    });
  } catch (error) {
    console.error("GitHub repository detail error:", error);
    return NextResponse.json({ error: "Failed to load repository details." }, { status: 500 });
  }
}
