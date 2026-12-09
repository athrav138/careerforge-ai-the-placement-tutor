import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { scoreResumeText } from "@/lib/resume-analysis";

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  try {
    const user = await getCurrentUser();
    if (!user || !user.studentProfileId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const resumeId = params.id;

    const resume = await prisma.resume.findUnique({
      where: { id: resumeId },
      select: {
        id: true,
        studentProfileId: true,
        extractedText: true,
        targetCareer: {
          select: {
            title: true,
            skillRelations: { select: { name: true } },
          },
        },
      },
    });

    if (!resume) {
      return NextResponse.json({ error: "Resume not found" }, { status: 404 });
    }

    if (resume.studentProfileId !== user.studentProfileId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (!resume.targetCareer) {
      return NextResponse.json({ error: "No target career found to analyze against" }, { status: 400 });
    }

    const requiredSkills = resume.targetCareer.skillRelations.map(s => s.name);
    const allSkills = await prisma.skill.findMany({ select: { name: true } });
    const analysisResult = scoreResumeText(
      resume.extractedText || "",
      requiredSkills,
      allSkills.map((skill) => skill.name),
    );

    const analysis = await prisma.resumeAnalysis.upsert({
      where: { resumeId: resume.id },
      create: {
        resumeId: resume.id,
        ...analysisResult,
      },
      update: {
        ...analysisResult,
      }
    });

    await prisma.resume.update({
      where: { id: resume.id },
      data: { status: "ANALYZED" }
    });

    return NextResponse.json({ analysis });
  } catch (error) {
    console.error("Resume analyze error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
