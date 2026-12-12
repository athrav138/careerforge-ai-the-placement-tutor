import "server-only";

import { prisma } from "@/lib/prisma";
import { isMissingSchemaError, warnLegacyFallback } from "@/lib/schema-compat";
import { rankCareerRoles, type CareerRoleCandidate, type CareerStudentEvidence } from "@/lib/career-role-matching";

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

/** Compute recommendations from canonical role skills and a student's saved evidence. */
export async function getCareerRoleRecommendations(studentProfileId: string, excludeRoleId?: string | null) {
  const profile = await prisma.studentProfile.findUnique({
    where: { id: studentProfileId },
    select: {
      studentSkills: { select: { skill: { select: { name: true } } } },
      skillPerformances: { select: { accuracy: true, skill: { select: { name: true } } } },
      portfolioSkills: { select: { skill: { select: { name: true } } } },
      portfolioProjects: { select: { skillsDemonstrated: true, technologies: true } },
      resumes: {
        where: { status: "ANALYZED" },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { analysis: { select: { matchedSkills: true, detectedSkills: true } } },
      },
    },
  });
  if (!profile) return [];

  const evidence: CareerStudentEvidence = {
    declaredSkills: profile.studentSkills.map(({ skill }) => skill.name),
    assessedSkills: profile.skillPerformances.map(({ skill, accuracy }) => ({ name: skill.name, score: accuracy })),
    portfolioSkills: [
      ...profile.portfolioSkills.map(({ skill }) => skill.name),
      ...profile.portfolioProjects.flatMap((project) => [...project.skillsDemonstrated, ...project.technologies]),
    ],
    resumeSkills: [
      ...(profile.resumes[0]?.analysis?.matchedSkills ?? []),
      ...(profile.resumes[0]?.analysis?.detectedSkills ?? []),
    ],
  };
  if (!evidence.declaredSkills.length && !evidence.assessedSkills.length && !evidence.portfolioSkills.length && !evidence.resumeSkills.length) return [];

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
    evidence,
    { excludeRoleId, limit: 3 },
  );
}
