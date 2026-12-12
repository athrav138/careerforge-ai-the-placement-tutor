import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { isMissingSchemaError, warnLegacyFallback } from "@/lib/schema-compat";
import { getCareerRoleMatch } from "@/lib/career-role-recommendations";
import type { CareerRoleRecommendation } from "@/lib/career-role-matching";

async function getTargetMatch(studentProfileId: string | null | undefined) {
  if (!studentProfileId) return null;
  const profile = await prisma.studentProfile.findUnique({ where: { id: studentProfileId }, select: { targetCareerId: true } });
  return profile?.targetCareerId ? getCareerRoleMatch(studentProfileId, profile.targetCareerId) : null;
}

const legacySelect = {
  id: true,
  title: true,
  domain: true,
  description: true,
  skillRelations: { select: { name: true }, orderBy: { name: "asc" as const } },
} as const;

export async function GET() {
  let user: Awaited<ReturnType<typeof getCurrentUser>>;
  try {
    user = await getCurrentUser();
  } catch (error) {
    console.error("Unable to authenticate career-role request:", error);
    return NextResponse.json({ error: "Unable to load career roles." }, { status: 500 });
  }
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  try {
    const roles = await prisma.careerRole.findMany({
      select: {
        id: true,
        title: true,
        domain: true,
        description: true,
        canonicalKey: true,
        family: true,
        roleSkills: {
          select: {
            importance: true,
            requiredProficiency: true,
            requiredScore: true,
            mandatory: true,
            skill: { select: { name: true } },
          },
          orderBy: { skill: { name: "asc" } },
        },
        skillRelations: { select: { name: true }, orderBy: { name: "asc" } },
      },
      orderBy: { title: "asc" },
    });

    let targetMatch: CareerRoleRecommendation | null = null;
    try { targetMatch = await getTargetMatch(user.studentProfileId); }
    catch (error) { console.warn("Unable to refresh the saved target-role evidence score:", error); }
    return NextResponse.json({
      roles: roles.map((role) => ({
        id: role.id,
        title: role.title,
        domain: role.domain,
        description: role.description,
        canonicalKey: role.canonicalKey,
        family: role.family,
        requiredSkills: role.roleSkills.length
          ? role.roleSkills.map(({ skill }) => skill.name)
          : role.skillRelations.map((skill) => skill.name),
        skillRequirements: role.roleSkills.map(({ skill, ...meta }) => ({
          skill: skill.name,
          ...meta,
        })),
      })),
      targetMatch,
    });
  } catch (error) {
    // Knowledge-base columns/tables may not exist yet on databases where the
    // career-intelligence migration has not been applied. Only schema-missing
    // errors degrade — real outages must still surface.
    if (!isMissingSchemaError(error)) {
      console.error("Unable to load career roles:", error);
      return NextResponse.json({ error: "Unable to load career roles." }, { status: 500 });
    }
    warnLegacyFallback("api/career/roles", error);
    let roles;
    try {
      roles = await prisma.careerRole.findMany({
        select: legacySelect,
        orderBy: { title: "asc" },
      });
    } catch (fallbackError) {
      console.error("Unable to load career roles using the legacy schema:", fallbackError);
      return NextResponse.json({ error: "Unable to load career roles." }, { status: 500 });
    }

    let targetMatch: CareerRoleRecommendation | null = null;
    try { targetMatch = await getTargetMatch(user.studentProfileId); }
    catch (error) { console.warn("Unable to refresh the saved target-role evidence score:", error); }
    return NextResponse.json({
      roles: roles.map((role) => ({
        id: role.id,
        title: role.title,
        domain: role.domain,
        description: role.description,
        requiredSkills: role.skillRelations.map((skill) => skill.name),
        skillRequirements: [],
      })),
      targetMatch,
    });
  }
}
