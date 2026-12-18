import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { readBoundedJsonBody } from "@/lib/bounded-request-body";
import { prisma } from "@/lib/prisma";
import { safePortfolioUrl } from "@/lib/public-portfolio-urls";
import { drainRoadmapSync } from "@/lib/roadmap-sync";
import { enqueueRoadmapSyncEvent, roadmapSyncOutboxAvailable } from "@/lib/roadmap-outbox";

function cleanText(value: unknown, max: number) {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
}

function cleanList(value: unknown) {
  return Array.isArray(value)
    ? [...new Set(value.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean))].slice(0, 20)
    : [];
}

function cleanDate(value: unknown) {
  if (typeof value !== "string" || !value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function validUrl(value: unknown) {
  if (value == null || value === "") return null;
  if (typeof value !== "string") return undefined;
  return safePortfolioUrl(value) ?? undefined;
}

function privateJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) return privateJson({ error: "Authentication required." }, 401);
    const parsed = await readBoundedJsonBody(request, 64 * 1024);
    if (parsed.ok === false) return privateJson({ error: parsed.error }, parsed.status);
    const body: unknown = parsed.data;
    if (!body || typeof body !== "object" || Array.isArray(body)) return privateJson({ error: "Invalid project." }, 400);
    const input = body as Record<string, unknown>;
    const title = cleanText(input.title, 120);
    if (!title) return privateJson({ error: "Project title is required." }, 400);
    const repositoryUrl = validUrl(input.repositoryUrl);
    const demoUrl = validUrl(input.demoUrl);
    if (repositoryUrl === undefined || demoUrl === undefined) return privateJson({ error: "Project links must use HTTP or HTTPS." }, 400);
    const outboxReady = await roadmapSyncOutboxAvailable();
    const project = await prisma.$transaction(async (tx) => {
      const created = await tx.portfolioProject.create({ data: {
      studentProfileId: user.studentProfileId, title,
      description: cleanText(input.description, 3000), problemStatement: cleanText(input.problemStatement, 1500),
      proposedSolution: cleanText(input.proposedSolution, 1500), technologies: cleanList(input.technologies),
      skillsDemonstrated: cleanList(input.skillsDemonstrated), category: cleanText(input.category, 80),
      contribution: cleanText(input.contribution, 1200), status: input.status === "COMPLETED" ? "COMPLETED" : input.status === "IN_PROGRESS" ? "IN_PROGRESS" : "PLANNED",
      repositoryUrl, demoUrl, startDate: cleanDate(input.startDate), completedAt: cleanDate(input.completedAt),
      outcomes: cleanList(input.outcomes), learningOutcomes: cleanList(input.learningOutcomes),
      featured: input.featured === true, isPublic: input.isPublic !== false,
      position: Number.isInteger(input.position) ? Math.max(0, Math.min(500, Number(input.position))) : 0,
      } });
      if (outboxReady && (created.status === "COMPLETED" || created.skillsDemonstrated.length > 0)) {
        await enqueueRoadmapSyncEvent(tx, {
          studentProfileId: user.studentProfileId,
          eventType: "PORTFOLIO_DEMONSTRATION_UPDATED",
          sourceEventId: created.id,
        });
      }
      return created;
    });
    if (project.status === "COMPLETED" || project.skillsDemonstrated.length > 0) {
      await drainRoadmapSync(user.studentProfileId);
    }
    return privateJson({ project }, 201);
  } catch (error) {
    console.error("Portfolio project create failed:", error);
    return privateJson({ error: "Unable to save this project." }, 500);
  }
}
