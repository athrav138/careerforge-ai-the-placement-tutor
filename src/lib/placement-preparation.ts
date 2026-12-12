import "server-only";

import { prisma } from "@/lib/prisma";
import { calculateReadiness } from "@/lib/readiness";
import {
  buildPreparationActionItems,
  readinessDisplayScore,
  selectCurrentCareerAnalysis,
  selectPreferredRoadmap,
  summarizeCareerSkillGaps,
  summarizeRoadmapTasks,
} from "@/lib/placement-preparation-logic";
import { getCurrentSkillGapAnalysis } from "@/lib/skill-gap-service";
import { isMissingSchemaError, warnLegacyFallback } from "@/lib/schema-compat";

async function getCompatibleSkillGapAnalysis(studentProfileId: string) {
  try {
    return await getCurrentSkillGapAnalysis(studentProfileId);
  } catch (error) {
    // Career preparation can still load from its established records when a
    // development database has not received the optional KB schema yet.
    // Keep connection, permission, and other operational failures visible.
    if (!isMissingSchemaError(error)) throw error;
    warnLegacyFallback("placement-preparation", error);
    return null;
  }
}

/** Compose a preparation overview from student-scoped records and existing rules. */
export async function getPlacementPreparation(studentProfileId: string) {
  const profile = await prisma.studentProfile.findUnique({
    where: { id: studentProfileId },
    select: {
      targetDomain: true,
      targetCareer: { select: { id: true, title: true } },
    },
  });

  const targetCareerId = profile?.targetCareer?.id ?? null;
  const [inProgressRoadmap, notStartedRoadmap, latestRoadmap, careerAnalysisRecord, readiness, actions, skillAnalysis] = await Promise.all([
    prisma.learningRoadmap.findFirst({
      where: { studentProfileId, careerRoleId: targetCareerId ?? "", status: "IN_PROGRESS" },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        status: true,
        updatedAt: true,
        tasks: { select: { id: true, title: true, category: true, source: true, skillId: true, status: true, dueDate: true } },
      },
    }),
    prisma.learningRoadmap.findFirst({
      where: { studentProfileId, careerRoleId: targetCareerId ?? "", status: "NOT_STARTED" },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        status: true,
        updatedAt: true,
        tasks: { select: { id: true, title: true, category: true, source: true, skillId: true, status: true, dueDate: true } },
      },
    }),
    prisma.learningRoadmap.findFirst({
      where: { studentProfileId, careerRoleId: profile?.targetCareer?.id ?? "" },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        status: true,
        updatedAt: true,
        tasks: { select: { id: true, title: true, category: true, source: true, skillId: true, status: true, dueDate: true } },
      },
    }),
    targetCareerId ? prisma.careerAnalysis.findFirst({
      where: { studentProfileId, careerRoleId: targetCareerId },
      orderBy: { createdAt: "desc" },
      select: {
        careerRoleId: true,
        careerRole: { select: { title: true } },
        matchPercentage: true,
        evidenceMatchScore: true,
        declaredSkillCoverage: true,
        scoringVersion: true,
        matchedSkills: true,
        missingSkills: true,
        createdAt: true,
      },
    }) : Promise.resolve(null),
    calculateReadiness(studentProfileId),
    prisma.careerAction.findMany({
      where: { studentProfileId },
      orderBy: [{ completed: "asc" }, { updatedAt: "desc" }],
      take: 100,
      select: {
        id: true,
        title: true,
        description: true,
        reason: true,
        category: true,
        priority: true,
        actionUrl: true,
        estimatedMinutes: true,
        completed: true,
        source: true,
      },
    }),
    getCompatibleSkillGapAnalysis(studentProfileId),
  ]);

  const activeRoadmap = selectPreferredRoadmap(
    [inProgressRoadmap, notStartedRoadmap, latestRoadmap].filter((roadmap) => roadmap !== null),
  );
  const roadmapProgress = activeRoadmap ? summarizeRoadmapTasks(activeRoadmap.tasks) : null;
  const now = new Date();
  const openItems = buildPreparationActionItems(actions, readiness.recommendations);
  const selectedAnalysis = selectCurrentCareerAnalysis(careerAnalysisRecord ? [careerAnalysisRecord] : [], targetCareerId);
  const currentAnalysis = selectedAnalysis ? {
    ...selectedAnalysis,
    matchedSkills: selectedAnalysis.matchedSkills ?? [],
    missingSkills: selectedAnalysis.missingSkills ?? [],
  } : null;
  const analyzedSkills = skillAnalysis?.result.skills ?? [];
  const weakSkills = analyzedSkills
    .filter((skill) => skill.assessed && ["BEGINNER", "BASIC"].includes(skill.proficiency ?? ""))
    .map((skill) => ({ skill: skill.name, accuracy: skill.measuredScore ?? 0, classification: skill.proficiency ?? "ASSESSED" }));
  const strongSkills = analyzedSkills
    .filter((skill) => skill.assessed && skill.proficiency === "ADVANCED")
    .map((skill) => skill.name);
  const unassessedSkills = analyzedSkills.filter((skill) => skill.required && !skill.assessed);

  return {
    targetCareer: profile?.targetCareer?.title ?? profile?.targetDomain ?? null,
    careerAnalysis: currentAnalysis ? {
      role: currentAnalysis.careerRole.title,
      matchPercentage: currentAnalysis.matchPercentage,
      evidenceMatchScore: currentAnalysis.evidenceMatchScore,
      declaredSkillCoverage: currentAnalysis.declaredSkillCoverage,
      scoringVersion: currentAnalysis.scoringVersion,
      matchedSkills: currentAnalysis.matchedSkills,
      missingSkills: currentAnalysis.missingSkills,
      analyzedAt: currentAnalysis.createdAt,
    } : null,
    skillGaps: {
      ...summarizeCareerSkillGaps(
        currentAnalysis ? { matchedSkills: currentAnalysis.matchedSkills, missingSkills: currentAnalysis.missingSkills } : null,
        weakSkills.map((item) => ({ skill: item.skill, accuracy: item.accuracy, classification: item.classification })),
        strongSkills,
      ),
      coveragePercentage: skillAnalysis?.result.coveragePercentage ?? null,
      requiredSkillCount: skillAnalysis?.result.requiredSkillCount ?? 0,
      assessedRequiredSkillCount: skillAnalysis?.result.assessedRequiredSkillCount ?? 0,
      unassessed: unassessedSkills.map((skill) => skill.name),
      priorities: analyzedSkills
        .filter((skill) => skill.required && skill.priority !== "LOW")
        .map((skill) => ({ skill: skill.name, priority: skill.priority, severity: skill.severity, measuredScore: skill.measuredScore })),
    },
    readiness: {
      overallScore: readiness.overallScore,
      overallScoreAvailable: readinessDisplayScore(readiness) !== null,
      coverage: readiness.coverage,
      category: readiness.category,
      metrics: readiness.metrics,
      weakSkillCount: readiness.weakSkillCount,
      computedAt: readiness.computedAt,
    },
    roadmap: activeRoadmap ? {
      title: activeRoadmap.title,
      status: activeRoadmap.status,
      progress: roadmapProgress?.progress ?? null,
      totalTaskCount: roadmapProgress?.totalTaskCount ?? 0,
      openTaskCount: roadmapProgress?.openTaskCount ?? 0,
      completedTaskCount: roadmapProgress?.completedTaskCount ?? 0,
      overdueTaskCount: roadmapProgress?.overdueTaskCount ?? 0,
    } : null,
    actions: {
      totalOpen: openItems.length,
      highPriority: openItems.filter((item) => item.priority === "HIGH").length,
      completed: actions.filter((item) => item.completed).length,
      items: openItems.slice(0, 10),
    },
    generatedAt: now.toISOString(),
  };
}
