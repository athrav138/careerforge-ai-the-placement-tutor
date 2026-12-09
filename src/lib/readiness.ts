import "server-only";

import { formatScore } from "@/lib/format-score";
import { prisma } from "@/lib/prisma";
import { calculateCareerSkillCoverage, calculateGitHubReadiness, calculateReadinessCoverage, calculateWeightedReadiness, getReadinessCategory, READINESS_WEIGHTS } from "@/lib/readiness-calculation";
import { selectPreferredRoadmap, summarizeRoadmapTasks } from "@/lib/placement-preparation-logic";

type MetricKey = keyof typeof READINESS_WEIGHTS;

export type ReadinessMetric = {
  score: number;
  available: boolean;
  explanation: string;
};

export type ReadinessRecommendation = {
  id: string;
  title: string;
  detail: string;
  href: string;
};

export type ReadinessProfile = {
  overallScore: number;
  overallScoreAvailable: boolean;
  coverage: number;
  category: string;
  metrics: Record<MetricKey, ReadinessMetric>;
  weakSkillCount: number;
  weakSkillCountAvailable: boolean;
  recommendations: ReadinessRecommendation[];
  computedAt: string;
};

function clampScore(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)));
}
function unavailable(explanation: string): ReadinessMetric {
  return { score: 0, available: false, explanation };
}

function startOfToday() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}

export async function calculateReadiness(studentProfileId: string): Promise<ReadinessProfile> {
  const profile = await prisma.studentProfile.findUnique({
    where: { id: studentProfileId },
    select: { targetCareerId: true },
  });
  const targetCareerId = profile?.targetCareerId ?? null;

  const [latestCareerAnalysis, resume, assessment, legacyAptitudeAttempt, skillPerformances, inProgressRoadmap, notStartedRoadmap, latestRoadmap, interviewStats, projectStats, githubConnection, githubRepositoryCount, linkedinProfile] =
    await Promise.all([
      prisma.careerAnalysis.findFirst({
        where: { studentProfileId, careerRoleId: targetCareerId ?? "" },
        orderBy: { createdAt: "desc" },
        select: { matchPercentage: true, matchedSkills: true, missingSkills: true, careerRole: { select: { title: true } } },
      }),
      prisma.resume.findFirst({
        where: { studentProfileId, targetCareerId: targetCareerId ?? "" },
        orderBy: { createdAt: "desc" },
        select: { analysis: { select: { atsScore: true } } },
      }),
      prisma.assessmentAttempt.findFirst({
        where: { studentProfileId, status: "COMPLETED" },
        orderBy: { completedAt: "desc" },
        select: { percentage: true },
      }),
      prisma.aptitudeAttempt.findFirst({
        where: { studentProfileId },
        orderBy: { createdAt: "desc" },
        select: { score: true, accuracy: true },
      }),
      prisma.skillPerformance.findMany({
        where: { studentProfileId },
        select: { accuracy: true, classification: true },
      }),
      prisma.learningRoadmap.findFirst({
        where: { studentProfileId, careerRoleId: targetCareerId ?? "", status: "IN_PROGRESS" },
        orderBy: { updatedAt: "desc" },
        select: {
          status: true,
          updatedAt: true,
          tasks: { select: { id: true, title: true, category: true, source: true, skillId: true, status: true, dueDate: true } },
        },
      }),
      prisma.learningRoadmap.findFirst({
        where: { studentProfileId, careerRoleId: targetCareerId ?? "", status: "NOT_STARTED" },
        orderBy: { updatedAt: "desc" },
        select: {
          status: true,
          updatedAt: true,
          tasks: { select: { id: true, title: true, category: true, source: true, skillId: true, status: true, dueDate: true } },
        },
      }),
      prisma.learningRoadmap.findFirst({
        where: { studentProfileId, careerRoleId: targetCareerId ?? "" },
        orderBy: { updatedAt: "desc" },
        select: {
          status: true,
          updatedAt: true,
          tasks: { select: { id: true, title: true, category: true, source: true, skillId: true, status: true, dueDate: true } },
        },
      }),
      prisma.interviewSession.aggregate({
        where: { studentProfileId, status: "COMPLETED", score: { not: null } },
        _avg: { score: true },
        _count: { _all: true },
      }),
      prisma.projectRecommendation.groupBy({
        by: ["status"],
        where: {
          studentProfileId,
          project: { is: { OR: [{ careerRoleId: targetCareerId ?? "" }, { careerRoleId: null }] } },
        },
        _count: { _all: true },
      }),
      prisma.gitHubConnection.findUnique({
        where: { studentProfileId },
        select: {
          _count: {
            select: {
              repositories: { where: { hasReadme: true } },
              skillEvidence: true,
            },
          },
        },
      }),
      prisma.gitHubRepository.count({ where: { connection: { is: { studentProfileId } } } }),
      prisma.linkedInProfile.findUnique({
        where: { studentProfileId },
        select: {
          _count: {
            select: {
              skills: true,
              experience: true,
              education: true,
            },
          },
        },
      }),
    ]);

  const roadmap = selectPreferredRoadmap(
    [inProgressRoadmap, notStartedRoadmap, latestRoadmap].filter((item) => item !== null),
  );
  const roadmapSummary = roadmap ? summarizeRoadmapTasks(roadmap.tasks) : null;

  const careerAnalysis = targetCareerId && latestCareerAnalysis
    ? {
        ...latestCareerAnalysis,
        matchedSkills: latestCareerAnalysis.matchedSkills ?? [],
        missingSkills: latestCareerAnalysis.missingSkills ?? [],
      }
    : null;

  const career = careerAnalysis
    ? {
        score: clampScore(careerAnalysis.matchPercentage),
        available: true,
        explanation: `${formatScore(careerAnalysis.matchPercentage)}% match for ${careerAnalysis.careerRole.title}.`,
      }
    : unavailable("Run a career analysis to measure role alignment.");

  const skillCoverage = careerAnalysis
    ? calculateCareerSkillCoverage(careerAnalysis.matchedSkills.length, careerAnalysis.missingSkills.length)
    : null;
  const skills = skillPerformances.length
    ? {
        score: clampScore(skillPerformances.reduce((total, skill) => total + skill.accuracy, 0) / skillPerformances.length),
        available: true,
        explanation: `Average accuracy across ${skillPerformances.length} assessed skill${skillPerformances.length === 1 ? "" : "s"}.`,
      }
    : skillCoverage !== null
      ? {
          score: clampScore(skillCoverage),
          available: true,
          explanation: `${careerAnalysis?.matchedSkills.length ?? 0} matched and ${careerAnalysis?.missingSkills.length ?? 0} missing career skills.`,
        }
      : unavailable("Complete an assessment or career analysis to measure technical skills.");

  const resumeScore = resume?.analysis?.atsScore;
  const resumeMetric = typeof resumeScore === "number"
    ? { score: clampScore(resumeScore), available: true, explanation: `Latest ATS analysis scored ${formatScore(clampScore(resumeScore))}%.` }
    : unavailable("Upload and analyze a resume to measure ATS readiness.");

  const aptitudeSource = assessment?.percentage ?? legacyAptitudeAttempt?.accuracy ?? legacyAptitudeAttempt?.score;
  const aptitude = typeof aptitudeSource === "number"
    ? { score: clampScore(aptitudeSource), available: true, explanation: "Based on the latest completed aptitude attempt." }
    : unavailable("Complete an aptitude assessment to measure problem-solving performance.");

  const learning = roadmapSummary?.progress !== null && roadmapSummary
    ? {
        score: clampScore(roadmapSummary.progress),
        available: true,
        explanation: `${roadmapSummary.completedTaskCount} of ${roadmapSummary.totalTaskCount} eligible roadmap tasks completed.`,
      }
    : unavailable(roadmap
      ? "The selected roadmap has no eligible tasks to measure yet."
      : "Generate a learning roadmap to track completion.");

  const interview = interviewStats._count._all > 0 && interviewStats._avg.score !== null
    ? {
        score: clampScore(interviewStats._avg.score),
        available: true,
        explanation: `Average score across ${interviewStats._count._all} completed mock interview${interviewStats._count._all === 1 ? "" : "s"}.`,
      }
    : unavailable("Complete a mock interview to measure interview performance.");

  const projectCount = projectStats.reduce((total, group) => total + group._count._all, 0);
  const completedProjectCount = projectStats.find((group) => group.status === "COMPLETED")?._count._all ?? 0;
  const projects = projectCount > 0
    ? {
        score: clampScore((completedProjectCount / projectCount) * 100),
        available: true,
        explanation: `${completedProjectCount} of ${projectCount} recommended projects completed as portfolio evidence.`,
      }
    : unavailable("Generate project recommendations to track portfolio evidence.");

  // GitHub evidence
  const githubReadmeCount = githubConnection?._count.repositories ?? 0;
  const githubSkillCount = githubConnection?._count.skillEvidence ?? 0;
  const github = calculateGitHubReadiness(
    Boolean(githubConnection),
    githubRepositoryCount,
    githubReadmeCount,
    githubSkillCount,
  );

  // LinkedIn evidence
  const linkedinScore = linkedinProfile
    ? clampScore(
        (linkedinProfile._count.skills > 0 ? 40 : 0) +
        (linkedinProfile._count.experience > 0 ? 30 : 0) +
        (linkedinProfile._count.education > 0 ? 30 : 0)
      )
    : null;
  const linkedin = linkedinScore !== null
    ? {
        score: linkedinScore,
        available: true,
        explanation: `${linkedinProfile._count.skills} skills, ${linkedinProfile._count.experience} experience entries, ${linkedinProfile._count.education} education entries.`,
      }
    : unavailable("Import LinkedIn profile to provide professional evidence.");

  const metrics = { career, skills, resume: resumeMetric, aptitude, interview, learning, projects, github, linkedin };
  const overallScore = calculateWeightedReadiness(metrics);
  const coverage = calculateReadinessCoverage(metrics);
  const weakSkillCount = skillPerformances.filter((skill) => ["CRITICAL", "WEAK"].includes(skill.classification)).length;
  const recommendations: ReadinessRecommendation[] = [];

  if (!resumeMetric.available || resumeMetric.score < 70) {
    recommendations.push({ id: "resume", title: "Improve resume ATS coverage", detail: resumeMetric.available ? `ATS score is ${formatScore(resumeMetric.score)}%; target 70% or higher.` : resumeMetric.explanation, href: "/dashboard/resume" });
  }
  if (!aptitude.available || aptitude.score < 65) {
    recommendations.push({ id: "aptitude", title: "Practice aptitude questions", detail: aptitude.available ? `Latest aptitude score is ${formatScore(aptitude.score)}%; target 65% or higher.` : aptitude.explanation, href: "/dashboard/aptitude" });
  }
  if (weakSkillCount > 0 || (!skills.available || skills.score < 65)) {
    recommendations.push({ id: "skills", title: "Close technical skill gaps", detail: weakSkillCount ? `${weakSkillCount} skill${weakSkillCount === 1 ? " is" : "s are"} marked weak or critical.` : skills.explanation, href: "/dashboard/skills" });
  }
  if (!learning.available || learning.score < 100) {
    recommendations.push({ id: "roadmap", title: "Complete learning roadmap tasks", detail: learning.explanation, href: "/dashboard/roadmap" });
  }
  if (!interview.available || interview.score < 70) {
    recommendations.push({ id: "interview", title: "Practice a mock interview", detail: interview.available ? `Interview score is ${formatScore(interview.score)}%; target 70% or higher.` : interview.explanation, href: "/dashboard/interview" });
  }
  if (careerAnalysis && careerAnalysis.missingSkills.length > 0) {
    recommendations.push({ id: "career", title: "Address target-role skill gaps", detail: `${careerAnalysis.missingSkills.length} skills are still missing for ${careerAnalysis.careerRole.title}.`, href: "/dashboard/career" });
  }
  if (!github.available || github.score < 60) {
    recommendations.push({ id: "github", title: "Improve GitHub portfolio", detail: github.available ? `GitHub evidence score is ${formatScore(github.score)}%; add more repositories with READMEs.` : github.explanation, href: "/dashboard/github" });
  }
  if (!linkedin.available || linkedin.score < 60) {
    recommendations.push({ id: "linkedin", title: "Complete LinkedIn profile", detail: linkedin.available ? `LinkedIn profile score is ${formatScore(linkedin.score)}%; add skills and experience.` : linkedin.explanation, href: "/dashboard/linkedin" });
  }

  return {
    overallScore,
    overallScoreAvailable: coverage > 0,
    coverage,
    category: getReadinessCategory(overallScore, coverage),
    metrics,
    weakSkillCount,
    weakSkillCountAvailable: skillPerformances.length > 0,
    recommendations: recommendations.slice(0, 5),
    computedAt: new Date().toISOString(),
  };
}

export async function storeDailyReadinessSnapshot(studentProfileId: string, readiness: ReadinessProfile) {
  return prisma.$transaction(async (tx) => {
    // Serialize snapshot creation per student so concurrent POST retries cannot
    // create duplicate same-day rows even though the schema has no day key.
    await tx.$queryRaw`SELECT "id" FROM "StudentProfile" WHERE "id" = ${studentProfileId} FOR UPDATE`;
    const existing = await tx.readinessScore.findFirst({
      where: { studentProfileId, createdAt: { gte: startOfToday() } },
      orderBy: { createdAt: "desc" },
    });
    const data = {
      overallScore: readiness.overallScore,
      careerScore: readiness.metrics.career.score,
      skillScore: readiness.metrics.skills.score,
      resumeScore: readiness.metrics.resume.score,
      aptitudeScore: readiness.metrics.aptitude.score,
      interviewScore: readiness.metrics.interview.score,
      projectScore: readiness.metrics.projects.score,
      roadmapProgress: readiness.metrics.learning.score,
      githubScore: readiness.metrics.github.score,
      linkedinScore: readiness.metrics.linkedin.score,
      weakSkillCount: readiness.weakSkillCount,
    };
    if (existing) return tx.readinessScore.update({ where: { id: existing.id }, data });
    return tx.readinessScore.create({ data: { studentProfileId, ...data } });
  });
}
