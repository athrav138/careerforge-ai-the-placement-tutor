import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { readBoundedJsonBody } from "@/lib/bounded-request-body";
import { isProjectRecommendationStatus } from "@/lib/projects";
import { legacyProjectSelect, legacyProjectWithSkillsSelect } from "@/lib/projects";
import { prisma } from "@/lib/prisma";
import { safePortfolioUrl } from "@/lib/public-portfolio-urls";
import { isMissingSchemaError, warnLegacyFallback } from "@/lib/schema-compat";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const params = await context.params;
    const user = await getCurrentUser();
    if (!user?.studentProfileId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  let recommendation;
  try {
    recommendation = await prisma.projectRecommendation.findUnique({
      where: { id: params.id },
      select: {
        id: true, studentProfileId: true, projectId: true, relevanceScore: true, reason: true,
        status: true, repositoryUrl: true, demoUrl: true, summary: true, skillsDemonstrated: true,
        startedAt: true, completedAt: true, createdAt: true,
        project: { select: legacyProjectWithSkillsSelect },
      },
    });
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    warnLegacyFallback("api/project-recommendation/detail", error);
    const legacy = await prisma.projectRecommendation.findUnique({
      where: { id: params.id },
      select: {
        id: true, studentProfileId: true, projectId: true, relevanceScore: true, reason: true,
        status: true, repositoryUrl: true, demoUrl: true, summary: true, skillsDemonstrated: true,
        startedAt: true, completedAt: true, createdAt: true,
        project: { select: { ...legacyProjectSelect, careerRole: { select: { title: true } } } },
      },
    });
    recommendation = legacy ? { ...legacy, project: { ...legacy.project, skillRelations: [] } } : null;
  }
  if (!recommendation) return NextResponse.json({ error: "Project recommendation not found." }, { status: 404 });
  if (recommendation.studentProfileId !== user.studentProfileId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return NextResponse.json({ recommendation });
  } catch {
    return NextResponse.json({ error: "Unable to load this project recommendation." }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const params = await context.params;
    const user = await getCurrentUser();
    if (!user?.studentProfileId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const parsed = await readBoundedJsonBody(request, 32 * 1024);
    if ("error" in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = (parsed.data && typeof parsed.data === "object" && !Array.isArray(parsed.data)
      ? parsed.data
      : null) as Record<string, unknown> | null;
    if (!body || !isProjectRecommendationStatus(body.status)) {
      return NextResponse.json({ error: "A valid project status is required." }, { status: 400 });
    }
    let repositoryUrl: string | null = null;
    if (body.repositoryUrl != null && body.repositoryUrl !== "") {
      if (typeof body.repositoryUrl !== "string" || !safePortfolioUrl(body.repositoryUrl)) {
        return NextResponse.json({ error: "Project links must use HTTP or HTTPS." }, { status: 400 });
      }
      repositoryUrl = safePortfolioUrl(body.repositoryUrl);
    }
    let demoUrl: string | null = null;
    if (body.demoUrl != null && body.demoUrl !== "") {
      if (typeof body.demoUrl !== "string" || !safePortfolioUrl(body.demoUrl)) {
        return NextResponse.json({ error: "Project links must use HTTP or HTTPS." }, { status: 400 });
      }
      demoUrl = safePortfolioUrl(body.demoUrl);
    }
    const summary = typeof body.summary === "string" ? body.summary.trim().slice(0, 2_000) || null : null;

  let recommendation;
  try {
    recommendation = await prisma.projectRecommendation.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        studentProfileId: true,
        startedAt: true,
        skillsDemonstrated: true,
        project: { select: { skillRelations: { select: { name: true } } } },
      },
    });
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    warnLegacyFallback("api/project-recommendation/update lookup", error);
    const legacy = await prisma.projectRecommendation.findUnique({
      where: { id: params.id },
      select: { id: true, studentProfileId: true, startedAt: true, skillsDemonstrated: true, project: { select: { id: true } } },
    });
    recommendation = legacy ? { ...legacy, project: { skillRelations: [] } } : null;
  }
  if (!recommendation) return NextResponse.json({ error: "Project recommendation not found." }, { status: 404 });
  if (recommendation.studentProfileId !== user.studentProfileId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const now = new Date();
  const data = {
      status: body.status,
      repositoryUrl,
      demoUrl,
      summary,
      startedAt: body.status === "RECOMMENDED" ? null : recommendation.startedAt ?? now,
      completedAt: body.status === "COMPLETED" ? now : null,
      skillsDemonstrated: body.status === "COMPLETED" ? recommendation.project.skillRelations.map((skill) => skill.name) : recommendation.skillsDemonstrated,
    };
  let updated;
  try {
    updated = await prisma.projectRecommendation.update({
      where: { id: recommendation.id },
      data,
      select: {
        id: true, studentProfileId: true, projectId: true, relevanceScore: true, reason: true,
        status: true, repositoryUrl: true, demoUrl: true, summary: true, skillsDemonstrated: true,
        startedAt: true, completedAt: true, createdAt: true,
        project: { select: legacyProjectWithSkillsSelect },
      },
    });
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    warnLegacyFallback("api/project-recommendation/update", error);
    const legacy = await prisma.projectRecommendation.update({
      where: { id: recommendation.id },
      data,
      select: {
        id: true, studentProfileId: true, projectId: true, relevanceScore: true, reason: true,
        status: true, repositoryUrl: true, demoUrl: true, summary: true, skillsDemonstrated: true,
        startedAt: true, completedAt: true, createdAt: true,
        project: { select: { ...legacyProjectSelect, careerRole: { select: { title: true } } } },
      },
    });
    updated = { ...legacy, project: { ...legacy.project, skillRelations: [] } };
  }
  return NextResponse.json({ recommendation: updated });
  } catch {
    return NextResponse.json({ error: "Unable to update this project recommendation." }, { status: 500 });
  }
}
