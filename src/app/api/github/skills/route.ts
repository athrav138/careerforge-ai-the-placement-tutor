import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { getGitHubSchemaCapabilities } from "@/lib/github-schema";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || !user.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const caps = await getGitHubSchemaCapabilities();
    const connection = await prisma.gitHubConnection.findUnique({
      where: { studentProfileId: user.studentProfileId },
      select: {
        id: true,
        username: true,
        isActive: true,
        ...(caps.connectionMeta ? { syncStatus: true } : {}),
        skillEvidence: {
          select: {
            id: true,
            confidence: true,
            evidenceCount: true,
            repositoryIds: true,
            skill: { select: { id: true, name: true, category: true } },
            ...(caps.skillProvenance ? {
              evidenceTypes: true,
              evidenceDetails: true,
              verificationStatus: true,
            } : {}),
          },
          orderBy: {
            evidenceCount: "desc",
          },
        },
      },
    });

    if (!connection) {
      return NextResponse.json({ error: "GitHub not connected" }, { status: 404 });
    }

    // Get student's target career for alignment
    const studentProfile = await prisma.studentProfile.findUnique({
      where: { id: user.studentProfileId },
      select: {
        targetCareer: {
          select: {
            skillRelations: { select: { name: true } },
          },
        },
      },
    });

    const requiredSkills = studentProfile?.targetCareer?.skillRelations.map(s => s.name.toLowerCase()) || [];

    const isDisconnected = !connection.isActive || (caps.connectionMeta && (connection as { syncStatus?: string }).syncStatus === "DISCONNECTED");

    const skills = connection.skillEvidence.map(evidence => ({
      id: evidence.skill.id,
      name: evidence.skill.name,
      category: evidence.skill.category,
      confidence: evidence.confidence,
      evidenceCount: evidence.evidenceCount,
      repositoryIds: evidence.repositoryIds,
      isCareerRelevant: requiredSkills.includes(evidence.skill.name.toLowerCase()),
      isHistorical: isDisconnected,
      stale: isDisconnected,
      // Provenance fields from GitHub App migration
      ...(caps.skillProvenance ? {
        evidenceTypes: evidence.evidenceTypes,
        evidenceDetails: evidence.evidenceDetails,
        verificationStatus: evidence.verificationStatus,
      } : {}),
    }));

    // Group by confidence
    const byConfidence = {
      high: skills.filter(s => s.confidence === "HIGH"),
      medium: skills.filter(s => s.confidence === "MEDIUM"),
      low: skills.filter(s => s.confidence === "LOW"),
    };

    // Career alignment
    const careerAlignment = {
      relevant: skills.filter(s => s.isCareerRelevant),
      missing: requiredSkills.filter(
        skill => !skills.some(s => s.name.toLowerCase() === skill)
      ),
      stronglyDemonstrated: skills.filter(s => s.isCareerRelevant && s.confidence === "HIGH"),
    };

    return NextResponse.json({
      skills,
      byConfidence,
      careerAlignment,
      totalSkills: skills.length,
      careerRelevantSkills: careerAlignment.relevant.length,
      stronglyDemonstratedSkills: careerAlignment.stronglyDemonstrated.length,
      // Metadata about evidence provenance support
      evidenceProvenanceSupported: caps.skillProvenance,
      connectionActive: !isDisconnected,
      isHistorical: isDisconnected,
    });
  } catch (error) {
    console.error("GitHub skills error:", error);
    return NextResponse.json(
      { error: "Failed to fetch GitHub skills" },
      { status: 500 }
    );
  }
}
