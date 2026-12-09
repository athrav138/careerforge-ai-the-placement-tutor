import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { isMissingSchemaError, warnLegacyFallback } from "@/lib/schema-compat";

const projectColumns = {
  id: true,
  title: true,
  description: true,
  difficulty: true,
  domain: true,
  technologies: true,
  requiredSkills: true,
  estimatedDuration: true,
  careerRoleId: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function GET() {
  const user = await getCurrentUser();
  if (!user?.studentProfileId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const profile = await prisma.studentProfile.findUnique({ where: { id: user.studentProfileId }, select: { targetCareerId: true } });
  const where = profile?.targetCareerId ? { OR: [{ careerRoleId: profile.targetCareerId }, { careerRoleId: null }] } : {};
  let projects;
  try {
    projects = await prisma.project.findMany({
      where,
      select: { ...projectColumns, careerRole: { select: { title: true } }, skillRelations: { select: { name: true } } },
      orderBy: [{ difficulty: "asc" }, { title: "asc" }],
    });
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    warnLegacyFallback("api/projects", error);
    const legacy = await prisma.project.findMany({
      where,
      select: projectColumns,
      orderBy: [{ difficulty: "asc" }, { title: "asc" }],
    });
    projects = legacy.map((project) => ({ ...project, careerRole: null, skillRelations: [] }));
  }
  return NextResponse.json({ projects });
}
