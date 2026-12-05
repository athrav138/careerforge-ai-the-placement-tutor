import "server-only";

import { prisma } from "@/lib/prisma";
import { isMissingSchemaError } from "@/lib/schema-compat";

export type ResolvedSkill = {
  id: string;
  name: string;
  category: string;
};

const SELECT = { id: true, name: true, category: true } as const;

/**
 * Resolve a skill reference to a canonical Skill record.
 * Accepts (in priority order): Skill.id, exact name, alias, then
 * case-insensitive name match. Returns null when nothing matches —
 * callers decide how to handle misses.
 */
export async function resolveSkill(ref: string | null | undefined): Promise<ResolvedSkill | null> {
  if (!ref || !ref.trim()) return null;
  const raw = ref.trim();

  const byId = await prisma.skill.findUnique({ where: { id: raw }, select: SELECT });
  if (byId) return byId;

  const byName = await prisma.skill.findUnique({ where: { name: raw }, select: SELECT });
  if (byName) return byName;

  try {
    const byAlias = await prisma.skill.findFirst({
      where: { OR: [{ aliases: { has: raw } }, { aliases: { has: raw.toLowerCase() } }] },
      select: SELECT,
    });
    if (byAlias) return byAlias;
  } catch (error) {
    // aliases column arrives with the KB migration — skip alias matching on
    // legacy schemas; name-based resolution still works.
    if (!isMissingSchemaError(error)) throw error;
  }

  return prisma.skill.findFirst({
    where: { name: { equals: raw, mode: "insensitive" } },
    select: SELECT,
  });
}

/** Batch variant — resolves many refs, preserving order, nulls for misses. */
export async function resolveSkills(refs: (string | null | undefined)[]): Promise<(ResolvedSkill | null)[]> {
  return Promise.all(refs.map((ref) => resolveSkill(ref)));
}


/** Create missing normalized skill names in one batch and return their IDs. */
export async function ensureSkillRecords(names: string[], category: string): Promise<Map<string, string>> {
  const normalizedNames = [...new Set(names.map((name) => name.trim().toLowerCase()).filter(Boolean))];
  if (normalizedNames.length === 0) return new Map();

  return prisma.$transaction(async (tx) => {
    await tx.skill.createMany({
      data: normalizedNames.map((name) => ({ name, category })),
      skipDuplicates: true,
    });
    const skills = await tx.skill.findMany({
      where: { name: { in: normalizedNames } },
      select: { id: true, name: true },
    });
    return new Map(skills.map((skill) => [skill.name, skill.id]));
  });
}
