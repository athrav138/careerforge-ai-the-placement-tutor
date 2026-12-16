import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { getGitHubSchemaCapabilities } from "@/lib/github-schema";
import { evaluateProject } from "@/lib/github-project-score";
import { getGitHubConnectionForUser } from "@/lib/github-sync";

const CATEGORIES = new Set(["PERSONAL", "COLLEGE", "INTERNSHIP", "OTHER"]);

function unavailable() {
  return NextResponse.json(
    { error: "Featured projects require the GitHub portfolio migration.", code: "FEATURE_UNAVAILABLE", available: false },
    { status: 503 },
  );
}

// GET /api/github/featured — manual selections + transparent auto-recommendations.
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
    if (!caps.featured) return unavailable();

    const [featured, repos] = await Promise.all([
      prisma.gitHubFeaturedRepository.findMany({
        where: { connectionId: connection.id, repository: { isPublic: true, ...(caps.repositoryAccessibility ? { isAccessible: true } : {}) } },
        orderBy: [{ isPrimary: "desc" }, { position: "asc" }, { createdAt: "asc" }],
        include: { repository: true },
      }),
      prisma.gitHubRepository.findMany({ where: { connectionId: connection.id, isPublic: true, ...(caps.repositoryAccessibility ? { isAccessible: true } : {}) } }),
    ]);

    const manualRowIds = new Set(featured.map((f) => f.repositoryRowId));

    // Automatic recommendations: scored transparently, forks labeled, manual
    // picks excluded from suggestions.
    const scored = repos
      .filter((repo) => !manualRowIds.has(repo.id))
      .map((repo) => ({
        repo,
        evaluation: evaluateProject({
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
        }),
      }))
      .filter(({ evaluation }) => evaluation.score >= 35)
      .sort((a, b) => b.evaluation.score - a.evaluation.score)
      .slice(0, 6);

    return NextResponse.json({
      available: true,
      featured: featured.map((f) => ({
        id: f.id,
        isPrimary: f.isPrimary,
        category: f.category,
        note: f.note,
        position: f.position,
        repository: f.repository,
      })),
      recommendations: scored.map(({ repo, evaluation }) => ({
        repositoryId: repo.id,
        repository: repo,
        score: evaluation.score,
        grade: evaluation.grade,
        reasons: evaluation.reasons,
        missing: evaluation.missing,
        improvements: evaluation.improvements,
        isFork: evaluation.isFork,
      })),
    });
  } catch (error) {
    console.error("GitHub featured GET error:", error);
    return NextResponse.json({ error: "Failed to load featured projects." }, { status: 500 });
  }
}

// PATCH /api/github/featured — pin/unpin/primary/note/category/reorder.
// Body: { repositoryRowId, action, note?, category?, orderedIds? }
export async function PATCH(request: Request) {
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
    if (!caps.featured) return unavailable();

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    const action = typeof body.action === "string" ? body.action : "";
    const repositoryRowId = typeof body.repositoryRowId === "string" ? body.repositoryRowId : null;

    const ownsRepo = async (rowId: string) =>
      prisma.gitHubRepository.findFirst({ where: { id: rowId, connectionId: connection.id, isPublic: true, ...(caps.repositoryAccessibility ? { isAccessible: true } : {}) }, select: { id: true } });

    switch (action) {
      case "pin": {
        if (!repositoryRowId || !(await ownsRepo(repositoryRowId))) {
          return NextResponse.json({ error: "Repository not found." }, { status: 404 });
        }
        const max = await prisma.gitHubFeaturedRepository.aggregate({
          where: { connectionId: connection.id },
          _max: { position: true },
        });
        const entry = await prisma.gitHubFeaturedRepository.upsert({
          where: { connectionId_repositoryRowId: { connectionId: connection.id, repositoryRowId } },
          create: {
            connectionId: connection.id,
            repositoryRowId,
            position: (max._max.position ?? -1) + 1,
            category: typeof body.category === "string" && CATEGORIES.has(body.category) ? body.category : null,
            note: typeof body.note === "string" ? body.note.slice(0, 2000) : null,
          },
          update: {},
        });
        return NextResponse.json({ success: true, entry });
      }
      case "unpin": {
        if (!repositoryRowId) return NextResponse.json({ error: "repositoryRowId is required." }, { status: 400 });
        await prisma.gitHubFeaturedRepository.deleteMany({
          where: { connectionId: connection.id, repositoryRowId },
        });
        return NextResponse.json({ success: true });
      }
      case "primary": {
        if (!repositoryRowId || !(await ownsRepo(repositoryRowId))) {
          return NextResponse.json({ error: "Repository not found." }, { status: 404 });
        }
        await prisma.$transaction([
          prisma.gitHubFeaturedRepository.updateMany({
            where: { connectionId: connection.id },
            data: { isPrimary: false },
          }),
          prisma.gitHubFeaturedRepository.updateMany({
            where: { connectionId: connection.id, repositoryRowId },
            data: { isPrimary: true },
          }),
        ]);
        return NextResponse.json({ success: true });
      }
      case "update": {
        if (!repositoryRowId) return NextResponse.json({ error: "repositoryRowId is required." }, { status: 400 });
        const data: { note?: string | null; category?: string | null } = {};
        if (typeof body.note === "string" || body.note === null) {
          data.note = typeof body.note === "string" ? body.note.slice(0, 2000) : null;
        }
        if (typeof body.category === "string" && CATEGORIES.has(body.category)) {
          data.category = body.category;
        } else if (body.category === null) {
          data.category = null;
        }
        const result = await prisma.gitHubFeaturedRepository.updateMany({
          where: { connectionId: connection.id, repositoryRowId },
          data,
        });
        if (result.count === 0) return NextResponse.json({ error: "Featured entry not found." }, { status: 404 });
        return NextResponse.json({ success: true });
      }
      case "reorder": {
        const orderedIds = Array.isArray(body.orderedIds) ? body.orderedIds.filter((x): x is string => typeof x === "string") : [];
        if (orderedIds.length === 0 || orderedIds.length > 50) {
          return NextResponse.json({ error: "orderedIds must be a non-empty array (max 50)." }, { status: 400 });
        }
        await prisma.$transaction(
          orderedIds.map((repositoryRowId, index) =>
            prisma.gitHubFeaturedRepository.updateMany({
              where: { connectionId: connection.id, repositoryRowId },
              data: { position: index },
            }),
          ),
        );
        return NextResponse.json({ success: true });
      }
      default:
        return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
    }
  } catch (error) {
    console.error("GitHub featured PATCH error:", error);
    return NextResponse.json({ error: "Failed to update featured projects." }, { status: 500 });
  }
}
