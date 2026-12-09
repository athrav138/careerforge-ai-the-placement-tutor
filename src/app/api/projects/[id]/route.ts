import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { isMissingSchemaError, warnLegacyFallback } from "@/lib/schema-compat";
import { legacyProjectSelect, legacyProjectWithSkillsSelect } from "@/lib/projects";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const user = await getCurrentUser();
  if (!user?.studentProfileId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  let project;
  try {
    project = await prisma.project.findUnique({ where: { id: params.id }, select: legacyProjectWithSkillsSelect });
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    warnLegacyFallback("api/projects/detail", error);
    const legacy = await prisma.project.findUnique({
      where: { id: params.id },
      select: { ...legacyProjectSelect, careerRole: { select: { title: true } } },
    });
    project = legacy ? { ...legacy, skillRelations: [] } : null;
  }
  if (!project) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  const recommendation = await prisma.projectRecommendation.findUnique({
    where: { studentProfileId_projectId: { studentProfileId: user.studentProfileId, projectId: project.id } },
  });
  return NextResponse.json({ project, recommendation });
}
