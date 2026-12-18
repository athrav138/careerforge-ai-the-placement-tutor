import "server-only";

import { prisma } from "@/lib/prisma";

type GapSeverity = "HIGH" | "MEDIUM" | "LOW";

export type ProfileOptimization = {
  score: number;
  profile: {
    targetRole: string;
    headline: string;
    summary: string;
    skills: string[];
  };
  sources: {
    profile: boolean;
    resume: boolean;
    evidence: boolean;
  };
  consistencyGaps: {
    id: string;
    severity: GapSeverity;
    title: string;
    detail: string;
    href: string;
  }[];
  recommendations: {
    id: string;
    title: string;
    detail: string;
    href: string;
  }[];
  computedAt: string;
};

const normalize = (value: string | null | undefined) => value?.trim() ?? "";

function clamp(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function hasSkill(text: string, skill: string) {
  return text.toLowerCase().includes(skill.toLowerCase());
}

export async function calculateProfileOptimization(studentProfileId: string): Promise<ProfileOptimization> {
  const profile = await prisma.studentProfile.findUnique({
    where: { id: studentProfileId },
    select: {
      targetDomain: true,
      targetCareerId: true,
      careerGoal: true,
      preferredDomain: true,
      programmingLanguages: true,
      frameworks: true,
      databases: true,
      tools: true,
      certifications: true,
      projects: true,
      experience: true,
      studentSkills: { select: { skill: { select: { name: true } } } },
      targetCareer: { select: { title: true, skillRelations: { select: { name: true } } } },
    },
  });

  if (!profile) {
    throw new Error("Student profile not found.");
  }

  const resume = await prisma.resume.findFirst({
    where: { studentProfileId, targetCareerId: profile.targetCareerId ?? "" },
    orderBy: { createdAt: "desc" },
    select: { extractedText: true, analysis: { select: { detectedSkills: true, atsScore: true } } },
  });
  const targetRole = normalize(profile.targetCareer?.title) || normalize(profile.targetDomain);
  const declaredSkills = profile.studentSkills.map(({ skill }) => skill.name);
  const resumeSkills = resume?.analysis?.detectedSkills ?? [];
  const allProfileText = [
    profile.careerGoal,
    profile.preferredDomain,
    profile.programmingLanguages,
    profile.frameworks,
    profile.databases,
    profile.tools,
    profile.certifications,
    profile.projects,
    profile.experience,
  ].map(normalize).join(" ");
  const sourceText = [allProfileText, resume?.extractedText, resumeSkills.join(" ")]
    .map(normalize)
    .join(" ");

  const gaps: ProfileOptimization["consistencyGaps"] = [];
  const recommendations: ProfileOptimization["recommendations"] = [];
  const requiredSkills = profile.targetCareer?.skillRelations.map((skill) => skill.name) ?? [];
  const missingRoleSkills = requiredSkills.filter((skill) => !hasSkill(sourceText, skill));

  if (!targetRole) {
    gaps.push({
      id: "target-role",
      severity: "HIGH",
      title: "Choose a target role",
      detail: "A target role is required to align your resume and preparation with career requirements.",
      href: "/dashboard/career",
    });
  }
  if (!resume) {
    gaps.push({
      id: "resume-missing",
      severity: "HIGH",
      title: "Add a current resume",
      detail: "There is no uploaded resume to compare against your profile and role requirements.",
      href: "/dashboard/resume",
    });
  } else if (!resume.analysis) {
    gaps.push({
      id: "resume-analysis",
      severity: "MEDIUM",
      title: "Analyze your latest resume",
      detail: "Run ATS analysis so recommendations can be grounded in detected skills and keywords.",
      href: "/dashboard/resume",
    });
  }
  if (missingRoleSkills.length > 0) {
    gaps.push({
      id: "role-skills",
      severity: "HIGH",
      title: "Close target-role skill gaps",
      detail: `${missingRoleSkills.slice(0, 4).join(", ")}${missingRoleSkills.length > 4 ? ` and ${missingRoleSkills.length - 4} more` : ""} are not visible across your current evidence.`,
      href: "/dashboard/career",
    });
  }

  const profileOnlySkills = declaredSkills.filter((skill) => !hasSkill(sourceText.replace(skill, ""), skill));
  if (profileOnlySkills.length > 0) {
    gaps.push({
      id: "unsupported-skills",
      severity: "MEDIUM",
      title: "Add proof for declared skills",
      detail: `${profileOnlySkills.slice(0, 4).join(", ")}${profileOnlySkills.length > 4 ? ` and ${profileOnlySkills.length - 4} more` : ""} appear in your profile without matching resume or project evidence.`,
      href: "/dashboard/profile",
    });
  }

  if (targetRole && !hasSkill(sourceText, targetRole)) {
    recommendations.push({
      id: "role-language",
      title: `Use ${targetRole} language consistently`,
      detail: `Mention the target role in your resume summary where it accurately reflects your goals.`,
      href: "/dashboard/resume",
    });
  }
  if (missingRoleSkills.length > 0) {
    recommendations.push({
      id: "skill-keywords",
      title: "Surface high-value role skills",
      detail: `Prioritize evidence and measurable outcomes for ${missingRoleSkills.slice(0, 3).join(", ")}.`,
      href: "/dashboard/career",
    });
  }
  const score = clamp(100 - gaps.filter((gap) => gap.severity === "HIGH").length * 18 - gaps.filter((gap) => gap.severity === "MEDIUM").length * 10 - gaps.filter((gap) => gap.severity === "LOW").length * 4);

  return {
    score,
    profile: {
      targetRole: targetRole || "Target role not selected",
      headline: targetRole ? `${targetRole} candidate` : "Career profile",
      summary: normalize(profile.careerGoal) || "Add a concise career summary to align your professional story.",
      skills: [...new Set([...declaredSkills, ...resumeSkills])].slice(0, 18),
    },
    sources: {
      profile: Boolean(profile.targetDomain || declaredSkills.length || allProfileText),
      resume: Boolean(resume),
      evidence: Boolean(resume || declaredSkills.length || profile.projects),
    },
    consistencyGaps: gaps.slice(0, 8),
    recommendations: recommendations.slice(0, 6),
    computedAt: new Date().toISOString(),
  };
}
