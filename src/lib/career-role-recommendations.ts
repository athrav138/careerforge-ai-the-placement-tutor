import "server-only";

import { prisma } from "@/lib/prisma";
import { isMissingSchemaError, warnLegacyFallback } from "@/lib/schema-compat";
import { rankCareerRoles, type CareerRoleCandidate } from "@/lib/career-role-matching";

type RoleRequirementRow = {
  id: string;
  title: string;
  skillRelations: { name: string }[];
  roleSkills?: { skill: { name: string } }[];
};

function toCandidates(roles: RoleRequirementRow[]): CareerRoleCandidate[] {
  return roles.map((role) => ({
    id: role.id,
    title: role.title,
    requiredSkills: role.roleSkills?.length
      ? role.roleSkills.map(({ skill }) => skill.name)
      : role.skillRelations.map((skill) => skill.name),
  }));
}

/** Compute fresh recommendations from a student's declared skills and the role catalog. */
export async function getCareerRoleRecommendations(studentProfileId: string, excludeRoleId?: string | null) {
  const profile = await prisma.studentProfile.findUnique({
    where: { id: studentProfileId },
    select: { studentSkills: { select: { skill: { select: { name: true } } } } },
  });
  if (!profile?.studentSkills.length) return [];

  const legacySelect = {
    id: true,
    title: true,
    skillRelations: { select: { name: true }, orderBy: { name: "asc" as const } },
  } as const;

  let roles: RoleRequirementRow[];
  try {
    roles = await prisma.careerRole.findMany({
      select: {
        id: true,
        title: true,
        roleSkills: { select: { skill: { select: { name: true } } }, orderBy: { skill: { name: "asc" } } },
        skillRelations: { select: { name: true }, orderBy: { name: "asc" } },
      },
      orderBy: { title: "asc" },
    });
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    warnLegacyFallback("career-role-recommendations", error);
    roles = await prisma.careerRole.findMany({ select: legacySelect, orderBy: { title: "asc" } });
  }

  return rankCareerRoles(
    toCandidates(roles),
    profile.studentSkills.map(({ skill }) => skill.name),
    { excludeRoleId, limit: 3 },
  );
}
