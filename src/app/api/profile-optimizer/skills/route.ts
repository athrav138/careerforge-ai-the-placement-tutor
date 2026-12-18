import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { readBoundedJsonBody } from "@/lib/bounded-request-body";
import { prisma } from "@/lib/prisma";
import { buildDeclaredSkillCreateData } from "@/lib/profile-skills";
import { getCurrentSkillGapAnalysis } from "@/lib/skill-gap-service";
import { isMissingSchemaError } from "@/lib/schema-compat";

export const dynamic = "force-dynamic";

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user?.studentProfileId) return reply({ error: "Authentication required." }, 401);

  try {
    const parsed = await readBoundedJsonBody(request, 32 * 1024);
    if (parsed.ok === false) return reply({ error: parsed.error }, parsed.status);
    const body: unknown = parsed.data;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return reply({ error: "A valid skill selection is required." }, 400);
    }
    const skillIds = (body as { skillIds?: unknown }).skillIds;
    if (!Array.isArray(skillIds) || skillIds.length === 0 || skillIds.length > 12 || !skillIds.every((id) => typeof id === "string" && id.trim().length > 0 && id.length <= 100)) {
      return reply({ error: "Select between 1 and 12 valid skills." }, 400);
    }
    const requestedIds = [...new Set(skillIds.map((id) => id.trim()))];

    const [existing, skillGap] = await Promise.all([
      prisma.studentSkill.findMany({
        where: { studentProfileId: user.studentProfileId },
        select: { skillId: true },
      }),
      getCurrentSkillGapAnalysis(user.studentProfileId),
    ]);
    const existingIds = new Set(existing.map((item) => item.skillId));
    const roleSkillIds = new Set((skillGap?.result.skills ?? []).filter((skill) => skill.required).map((skill) => skill.skillId));
    const allowedIds = new Set([...existingIds, ...roleSkillIds]);
    const acceptedIds = requestedIds.filter((id) => allowedIds.has(id));
    if (!acceptedIds.length) {
      return reply({ error: "Those skills are not part of your target role requirements or existing profile." }, 400);
    }

    const missingIds = acceptedIds.filter((id) => !existingIds.has(id));
    if (missingIds.length) {
      const skills = await prisma.skill.findMany({
        where: { id: { in: missingIds } },
        select: { id: true, name: true },
      });
      const validIds = new Set(skills.map((skill) => skill.id));
      const rows = skills.map((skill) => buildDeclaredSkillCreateData(user.studentProfileId, skill.id));
      await prisma.studentSkill.createMany({ data: rows, skipDuplicates: true });
      return reply({
        added: skills.map((skill) => ({ id: skill.id, name: skill.name })),
        skipped: requestedIds.filter((id) => !validIds.has(id) || existingIds.has(id)),
      });
    }

    return reply({ added: [], skipped: requestedIds });
  } catch (error) {
    if (isMissingSchemaError(error)) {
      return reply({ error: "Profile skills cannot be updated because the database schema is incomplete.", code: "DATABASE_SCHEMA_INCOMPATIBLE" }, 503);
    }
    console.error("Profile optimizer skill update failed:", error);
    return reply({ error: "Unable to update profile skills right now." }, 500);
  }
}
