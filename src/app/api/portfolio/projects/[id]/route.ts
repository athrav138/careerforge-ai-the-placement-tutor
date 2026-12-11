import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { safePortfolioUrl } from "@/lib/public-portfolio-urls";

type Context = { params: Promise<{ id: string }> };
const privateJson = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const cleanText = (value: unknown, max: number) => typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
const cleanList = (value: unknown) => Array.isArray(value) ? [...new Set(value.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean))].slice(0, 20) : [];
const cleanDate = (value: unknown) => { if (typeof value !== "string" || !value) return null; const date = new Date(value); return Number.isNaN(date.getTime()) ? null : date; };

export async function PATCH(request: Request, context: Context) {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) return privateJson({ error: "Authentication required." }, 401);
    const { id } = await context.params;
    const existing = await prisma.portfolioProject.findFirst({ where: { id, studentProfileId: user.studentProfileId }, select: { id: true } });
    if (!existing) return privateJson({ error: "Project not found." }, 404);
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return privateJson({ error: "Invalid project." }, 400);
    const input = body as Record<string, unknown>;
    const data: Record<string, unknown> = {};
    if ("title" in input) { const title = cleanText(input.title, 120); if (!title) return privateJson({ error: "Project title is required." }, 400); data.title = title; }
    for (const [key, max] of [["description", 3000], ["problemStatement", 1500], ["proposedSolution", 1500], ["category", 80], ["contribution", 1200]] as const) if (key in input) data[key] = cleanText(input[key], max);
    for (const key of ["technologies", "skillsDemonstrated", "outcomes", "learningOutcomes"] as const) if (key in input) data[key] = cleanList(input[key]);
    for (const key of ["repositoryUrl", "demoUrl"] as const) if (key in input) {
      if (input[key] == null || input[key] === "") data[key] = null;
      else if (typeof input[key] !== "string" || !safePortfolioUrl(input[key])) return privateJson({ error: "Project links must use HTTP or HTTPS." }, 400);
      else data[key] = safePortfolioUrl(input[key]);
    }
    if ("status" in input) data.status = input.status === "COMPLETED" ? "COMPLETED" : input.status === "IN_PROGRESS" ? "IN_PROGRESS" : "PLANNED";
    for (const key of ["startDate", "completedAt"] as const) if (key in input) data[key] = cleanDate(input[key]);
    if ("featured" in input) data.featured = input.featured === true;
    if ("isPublic" in input) data.isPublic = input.isPublic === true;
    if ("position" in input) data.position = Number.isInteger(input.position) ? Math.max(0, Math.min(500, Number(input.position))) : 0;
    const project = await prisma.portfolioProject.update({ where: { id }, data });
    return privateJson({ project });
  } catch (error) {
    console.error("Portfolio project update failed:", error);
    return privateJson({ error: "Unable to update this project." }, 500);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) return privateJson({ error: "Authentication required." }, 401);
    const { id } = await context.params;
    const result = await prisma.portfolioProject.deleteMany({ where: { id, studentProfileId: user.studentProfileId } });
    return result.count ? privateJson({ deleted: true }) : privateJson({ error: "Project not found." }, 404);
  } catch {
    return privateJson({ error: "Unable to remove this project." }, 500);
  }
}
