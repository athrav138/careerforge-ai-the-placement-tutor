import "server-only";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isMissingSchemaError, warnLegacyFallback } from "@/lib/schema-compat";
import { CAREER_SCORING_CONFIG, rankCareerRoles, type CareerRoleCandidate, type CareerSkillEvidence, type CareerStudentEvidence } from "@/lib/career-role-matching";

type RoleRequirementRow = {
  id: string;
  title: string;
  skillRelations: { name: string }[];
  roleSkills?: { importance: string; requiredProficiency: string; requiredScore: number | null; verifiedAt: Date | null; skill: { name: string } }[];
};

function toCandidates(roles: RoleRequirementRow[]): CareerRoleCandidate[] {
  return roles.map((role) => ({
    id: role.id,
    title: role.title,
    requiredSkills: role.roleSkills?.length
      ? role.roleSkills.map(({ skill }) => skill.name)
      : role.skillRelations.map((skill) => skill.name),
    skillRequirements: role.roleSkills?.map(({ skill, importance, requiredScore, requiredProficiency, verifiedAt }) => ({
      name: skill.name,
      importance,
      requiredScore: requiredScore ?? proficiencyMinimum(requiredProficiency),
      requiredProficiency,
      verified: verifiedAt != null,
    })),
  }));
}

function proficiencyMinimum(value: string) {
  return ({ BEGINNER: 0, BASIC: 40, INTERMEDIATE: 60, ADVANCED: 80 } as Record<string, number>)[value.toUpperCase()] ?? null;
}

function buildCareerEvidence(profile: NonNullable<Awaited<ReturnType<typeof loadStudentEvidence>>>) {
  const evidence: CareerSkillEvidence[] = [];
  for (const { skill } of profile.studentSkills) {
    evidence.push({ name: skill.name, source: "DECLARED", score: CAREER_SCORING_CONFIG.sourceCredits.DECLARED, detail: "Student-declared" });
  }
  for (const { skill, accuracy, lastAssessedAt } of profile.skillPerformances) {
    evidence.push({ name: skill.name, source: "ASSESSMENT", score: accuracy, observedAt: lastAssessedAt.toISOString(), detail: `Assessment accuracy ${Math.round(accuracy)}%` });
  }
  for (const project of profile.portfolioProjects) {
    if (project.status.toUpperCase() !== "COMPLETED") continue;
    const names = [...project.skillsDemonstrated, ...project.technologies];
    for (const name of names) evidence.push({ name, source: "PROJECT", score: CAREER_SCORING_CONFIG.sourceCredits.PROJECT, observedAt: (project.completedAt ?? project.updatedAt).toISOString(), detail: `Completed portfolio project: ${project.title}` });
  }
  for (const project of profile.portfolioSkills) {
    evidence.push({ name: project.skill.name, source: "DECLARED", score: CAREER_SCORING_CONFIG.sourceCredits.DECLARED, detail: "Portfolio skill selection" });
  }
  const latestResume = profile.resumes[0];
  for (const name of [...(latestResume?.analysis?.matchedSkills ?? []), ...(latestResume?.analysis?.detectedSkills ?? [])]) {
    evidence.push({ name, source: "RESUME", score: CAREER_SCORING_CONFIG.sourceCredits.RESUME, observedAt: latestResume?.createdAt.toISOString() ?? null, detail: "Skill mentioned in latest analyzed resume" });
  }
  if (profile.githubConnection?.isActive && ["SYNCED", "PARTIAL"].includes(profile.githubConnection.syncStatus)) {
    for (const item of profile.githubConnection.skillEvidence) {
      const confidence = item.confidence.toUpperCase() as keyof typeof CAREER_SCORING_CONFIG.githubConfidenceCredits;
      evidence.push({ name: item.skill.name, source: "GITHUB", score: CAREER_SCORING_CONFIG.githubConfidenceCredits[confidence] ?? CAREER_SCORING_CONFIG.sourceCredits.GITHUB, observedAt: item.lastAnalyzedAt.toISOString(), detail: `Unverified GitHub repository signal (${item.evidenceCount} repositories, ${item.confidence.toLowerCase()} evidence strength)` });
    }
  }
  for (const item of profile.linkedinProfile?.skills ?? []) {
    evidence.push({ name: item.skill.name, source: "LINKEDIN", score: CAREER_SCORING_CONFIG.sourceCredits.LINKEDIN, observedAt: profile.linkedinProfile?.lastSyncedAt?.toISOString() ?? null, detail: `LinkedIn profile skill${item.endorsements ? ` with ${item.endorsements} endorsements` : ""}` });
  }
  for (const item of profile.professionalEvidence) {
    const sourceType = item.source.toUpperCase();
    const confidence = item.confidence.toUpperCase() as keyof typeof CAREER_SCORING_CONFIG.professionalConfidenceCredits;
    const score = CAREER_SCORING_CONFIG.professionalConfidenceCredits[confidence] ?? CAREER_SCORING_CONFIG.sourceCredits.PROFESSIONAL;
    const source: CareerSkillEvidence["source"] = item.evidenceType.toUpperCase() === "INFERRED" ? "INFERRED" : sourceType === "RESUME" ? "RESUME" : sourceType === "LINKEDIN" ? "LINKEDIN" : "PROFESSIONAL";
    const sourceScore = source === "RESUME" ? CAREER_SCORING_CONFIG.sourceCredits.RESUME
      : source === "LINKEDIN" ? CAREER_SCORING_CONFIG.sourceCredits.LINKEDIN
        : source === "INFERRED" ? CAREER_SCORING_CONFIG.sourceCredits.INFERRED : score;
    evidence.push({ name: item.skill.name, source, score: sourceScore, observedAt: item.updatedAt.toISOString(), detail: `${item.source} ${item.evidenceType.toLowerCase()} evidence (${item.confidence.toLowerCase()} confidence)` });
  }
  return { evidence };
}

const careerEvidenceSelect = {
    studentSkills: { select: { skill: { select: { name: true } } } },
    skillPerformances: { select: { accuracy: true, lastAssessedAt: true, skill: { select: { name: true } } } },
    portfolioSkills: { select: { skill: { select: { name: true } } } },
    portfolioProjects: { select: { title: true, status: true, completedAt: true, updatedAt: true, skillsDemonstrated: true, technologies: true } },
    resumes: { where: { status: "ANALYZED" }, orderBy: { createdAt: "desc" as const }, take: 1, select: { createdAt: true, analysis: { select: { matchedSkills: true, detectedSkills: true } } } },
    githubConnection: { select: { isActive: true, syncStatus: true, skillEvidence: { select: { confidence: true, evidenceCount: true, lastAnalyzedAt: true, skill: { select: { name: true } } } } } },
    linkedinProfile: { select: { lastSyncedAt: true, skills: { select: { endorsements: true, skill: { select: { name: true } } } } } },
    professionalEvidence: { select: { source: true, evidenceType: true, confidence: true, updatedAt: true, skill: { select: { name: true } } } },
} as const;

type LoadedCareerEvidenceProfile = Prisma.StudentProfileGetPayload<{ select: typeof careerEvidenceSelect }>;

async function loadStudentEvidence(studentProfileId: string): Promise<LoadedCareerEvidenceProfile | null> {
  try {
    return await prisma.studentProfile.findUnique({ where: { id: studentProfileId }, select: careerEvidenceSelect });
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    warnLegacyFallback("career-recommendations-evidence", error);
    const legacy = await prisma.studentProfile.findUnique({
      where: { id: studentProfileId },
      select: {
        studentSkills: { select: { skill: { select: { name: true } } } },
        skillPerformances: { select: { accuracy: true, lastAssessedAt: true, skill: { select: { name: true } } } },
        portfolioSkills: { select: { skill: { select: { name: true } } } },
        portfolioProjects: { select: { title: true, status: true, completedAt: true, updatedAt: true, skillsDemonstrated: true, technologies: true } },
        resumes: { where: { status: "ANALYZED" }, orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true, analysis: { select: { matchedSkills: true, detectedSkills: true } } } },
      },
    });
    return legacy ? { ...legacy, githubConnection: null, linkedinProfile: null, professionalEvidence: [] } as unknown as LoadedCareerEvidenceProfile : null;
  }
}

export async function getCareerStudentEvidence(studentProfileId: string): Promise<CareerStudentEvidence | null> {
  const profile = await loadStudentEvidence(studentProfileId);
  return profile ? { declaredSkills: [], assessedSkills: [], portfolioSkills: [], resumeSkills: [], ...buildCareerEvidence(profile) } : null;
}

/** Compute recommendations from canonical role skills and a student's saved evidence. */
export async function getCareerRoleRecommendations(studentProfileId: string, excludeRoleId?: string | null) {
  const evidence = await getCareerStudentEvidence(studentProfileId);
  if (!evidence || !evidence.evidence?.length) return [];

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
        roleSkills: { select: { importance: true, requiredProficiency: true, requiredScore: true, verifiedAt: true, skill: { select: { name: true } } }, orderBy: { skill: { name: "asc" } } },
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

/** Score one selected catalog role with the same model used by recommendations. */
export async function getCareerRoleMatch(studentProfileId: string, careerRoleId: string | null | undefined) {
  if (!careerRoleId) return null;
  const evidence = await getCareerStudentEvidence(studentProfileId);
  if (!evidence?.evidence?.length) return null;
  let roles: RoleRequirementRow[];
  try {
    roles = await prisma.careerRole.findMany({
      where: { id: careerRoleId },
      select: {
        id: true,
        title: true,
        roleSkills: { select: { importance: true, requiredProficiency: true, requiredScore: true, verifiedAt: true, skill: { select: { name: true } } }, orderBy: { skill: { name: "asc" } } },
        skillRelations: { select: { name: true }, orderBy: { name: "asc" } },
      },
    });
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    warnLegacyFallback("career-role-match", error);
    roles = await prisma.careerRole.findMany({
      where: { id: careerRoleId },
      select: { id: true, title: true, skillRelations: { select: { name: true }, orderBy: { name: "asc" } } },
    });
  }
  return rankCareerRoles(toCandidates(roles), evidence, { limit: 1 })[0] ?? null;
}
