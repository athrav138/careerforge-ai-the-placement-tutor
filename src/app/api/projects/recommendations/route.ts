import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { getProjectRecommendations } from "@/lib/projects";
import { prisma } from "@/lib/prisma";
import { isMissingSchemaError } from "@/lib/schema-compat";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const result = await getProjectRecommendations(user.studentProfileId);
    const projectIds = result.recommendations.map((item) => item.project.id);
    const canonicalKeyById = new Map<string, string | null>();
    if (projectIds.length) {
      try {
        const projects = await prisma.project.findMany({ where: { id: { in: projectIds } }, select: { id: true, canonicalKey: true } });
        for (const project of projects) canonicalKeyById.set(project.id, project.canonicalKey);
      } catch (error) {
        // The local guide catalog is optional to the existing recommendation flow.
        // Older schemas can still show their saved recommendations without guide links.
        if (!isMissingSchemaError(error)) console.warn("Unable to link project recommendations to local guide keys.");
      }
    }
    return NextResponse.json({
      ...result,
      recommendations: result.recommendations.map((item) => ({
        ...item,
        project: { ...item.project, canonicalKey: canonicalKeyById.get(item.project.id) ?? null },
      })),
    });
  } catch (error) {
    console.error("Unable to load project recommendations:", error);
    return NextResponse.json({ error: "Unable to load project recommendations." }, { status: 500 });
  }
}
