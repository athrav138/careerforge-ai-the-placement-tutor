import type { PrismaClient } from "@prisma/client";
import type {
  LinkedInImportPersistence,
  LinkedInImportTransaction,
} from "@/lib/linkedin-import-core";

/** Build the production persistence port around a Prisma client instance. */
export function createPrismaLinkedInImportPersistence(
  prisma: PrismaClient,
): LinkedInImportPersistence {
  return {
    transaction: (operation, options) => prisma.$transaction((tx) => operation({
      findProfile: (studentProfileId) => tx.linkedInProfile.findUnique({
        where: { studentProfileId },
        include: {
          skills: {
            select: {
              id: true,
              skillId: true,
              proficiency: true,
              endorsements: true,
              sourceType: true,
              sourceReference: true,
              userReviewedAt: true,
              verified: true,
              evidenceType: true,
              evidenceConfidence: true,
            },
          },
          experience: true,
          education: true,
        },
      }),
      upsertProfile: async (studentProfileId, create, update) => tx.linkedInProfile.upsert({
        where: { studentProfileId },
        create: { studentProfileId, ...create },
        update,
        select: { id: true },
      }),
      findCanonicalSkills: () => tx.skill.findMany({ select: { id: true, name: true, aliases: true } }),
      createSkill: async (data) => { await tx.linkedInSkill.create({ data }); },
      updateSkill: async (id, data) => { await tx.linkedInSkill.update({ where: { id }, data }); },
      createExperience: async (data) => { await tx.linkedInExperience.create({ data }); },
      updateExperience: async (id, data) => { await tx.linkedInExperience.update({ where: { id }, data }); },
      createEducation: async (data) => { await tx.linkedInEducation.create({ data }); },
      updateEducation: async (id, data) => { await tx.linkedInEducation.update({ where: { id }, data }); },
    } satisfies LinkedInImportTransaction), options),
  };
}
