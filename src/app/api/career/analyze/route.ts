import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { normalizeSkillName } from "@/lib/skill-normalization";
import { refreshSkillGapSnapshot } from "@/lib/skill-gap-service";
import { isMissingSchemaError, warnLegacyFallback } from "@/lib/schema-compat";

type AnalyzeInput = {
  careerRoleId?: string;
};

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const body = (await request.json()) as AnalyzeInput;
    if (!body.careerRoleId) return NextResponse.json({ error: "Please select a career role." }, { status: 400 });

    const profile = await prisma.studentProfile.findUnique({
      where: { userId: user.id },
      select: {
        id: true,
        studentSkills: { select: { skill: { select: { name: true } } } },
      },
    });
    if (!profile) return NextResponse.json({ error: "Complete your profile before analyzing a career." }, { status: 400 });

    // RoleSkill is a KB-migration relation — fall back to legacy
    // skillRelations on databases where the migration is not applied.
    let career;
    try {
      career = await prisma.careerRole.findUnique({
        where: { id: body.careerRoleId },
        select: {
          id: true,
          title: true,
          roleSkills: { select: { skill: { select: { name: true } } }, orderBy: { skill: { name: "asc" } } },
          skillRelations: { select: { name: true }, orderBy: { name: "asc" } },
        },
      });
    } catch (error) {
      if (!isMissingSchemaError(error)) throw error;
      warnLegacyFallback("api/career/analyze", error);
      career = await prisma.careerRole.findUnique({
        where: { id: body.careerRoleId },
        select: {
          id: true,
          title: true,
          skillRelations: { select: { name: true }, orderBy: { name: "asc" } },
        },
      });
      if (career) (career as { roleSkills?: { skill: { name: string } }[] }).roleSkills = [];
    }
    if (!career) return NextResponse.json({ error: "Career role not found." }, { status: 404 });

    const studentSkills = new Set(profile.studentSkills.map(({ skill }) => normalizeSkillName(skill.name)));
    const roleSkillNames =
      (career as { roleSkills?: { skill: { name: string } }[] }).roleSkills ?? [];
    const requiredSkills = roleSkillNames.length
      ? roleSkillNames.map(({ skill }) => skill.name)
      : career.skillRelations.map((skill) => skill.name);
    const matchedSkills = requiredSkills.filter((skill) => studentSkills.has(normalizeSkillName(skill)));
    const missingSkills = requiredSkills.filter((skill) => !studentSkills.has(normalizeSkillName(skill)));
    const matchPercentage = requiredSkills.length ? Math.round((matchedSkills.length / requiredSkills.length) * 100) : 0;
    const recommendations = missingSkills.map((skill) => `Learn ${skill}`);

    const analysis = await prisma.$transaction(async (tx) => {
      await tx.studentProfile.update({
        where: { id: profile.id },
        data: { targetCareerId: career.id, targetDomain: career.title },
      });
      const createdAnalysis = await tx.careerAnalysis.create({
        data: {
          studentProfileId: profile.id,
          careerRoleId: career.id,
          matchPercentage,
          matchedSkills,
          missingSkills,
          recommendations,
        },
        select: {
          id: true,
          careerRole: { select: { title: true } },
          matchPercentage: true,
          matchedSkills: true,
          missingSkills: true,
          recommendations: true,
          createdAt: true,
        },
      });
      return createdAnalysis;
    }, { timeout: 30000 });

    // Keep the snapshot refresh outside the career-analysis transaction. A
    // missing optional KB table can abort its PostgreSQL transaction even if
    // the query error is caught, rolling back the saved career analysis.
    try {
      await refreshSkillGapSnapshot(prisma, profile.id, analysis.id);
    } catch (snapshotError) {
      console.warn("Career analysis saved, but skill-gap snapshot refresh failed:", snapshotError);
      // SkillGap snapshots require the pending KB migrations; the career
      // analysis remains available on legacy schemas.
    }

    return NextResponse.json({
      analysis: {
        id: analysis.id,
        career: analysis.careerRole.title,
        matchPercentage: analysis.matchPercentage,
        matchedSkills: analysis.matchedSkills,
        missingSkills: analysis.missingSkills,
        recommendations: analysis.recommendations,
        createdAt: analysis.createdAt,
      },
    });
  } catch {
    return NextResponse.json({ error: "Unable to analyze this career." }, { status: 500 });
  }
}
