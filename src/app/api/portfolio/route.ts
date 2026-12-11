import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { safePortfolioUrl } from "@/lib/public-portfolio-urls";

export const dynamic = "force-dynamic";

function response(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

function text(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function list(value: unknown, maxItems = 12) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean))].slice(0, maxItems);
}

function completion(profile: {
  college: string | null; degree: string | null; branch: string | null; graduationYear: number | null;
  professionalSummary: string | null; studentSkills: { id: string }[]; portfolioProjects: { id: string }[];
  github: string | null; linkedin: string | null; certifications: string | null; experience: string | null;
  resumes: { id: string }[]; user: { name: string };
}) {
  const categories = [
    { key: "profile", label: "Basic profile", weight: 15, done: Boolean(profile.user.name.trim()) },
    { key: "summary", label: "Professional summary", weight: 15, done: Boolean(profile.professionalSummary?.trim()) },
    { key: "education", label: "Education", weight: 10, done: Boolean(profile.college || profile.degree || profile.branch || profile.graduationYear) },
    { key: "skills", label: "Skills showcase", weight: 15, done: profile.studentSkills.length > 0 },
    { key: "projects", label: "Projects", weight: 20, done: profile.portfolioProjects.length > 0 },
    { key: "github", label: "GitHub", weight: 5, done: Boolean(profile.github) },
    { key: "linkedin", label: "LinkedIn", weight: 5, done: Boolean(profile.linkedin) },
    { key: "certifications", label: "Certifications", weight: 5, done: Boolean(profile.certifications?.trim()) },
    { key: "experience", label: "Experience", weight: 5, done: Boolean(profile.experience?.trim()) },
    { key: "resume", label: "Resume", weight: 5, done: profile.resumes.length > 0 },
  ];
  const applicable = categories.filter((item) => item.key === "profile" || item.done || !["certifications", "experience"].includes(item.key));
  const total = applicable.reduce((sum, item) => sum + item.weight, 0);
  const earned = applicable.reduce((sum, item) => sum + (item.done ? item.weight : 0), 0);
  const includedKeys = new Set(applicable.map((item) => item.key));
  return { percent: total ? Math.round(earned * 100 / total) : 0, categories: categories.map((item) => ({ ...item, scored: includedKeys.has(item.key) })) };
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) return response({ error: "Authentication required." }, 401);
    const profile = await prisma.studentProfile.findUnique({
      where: { id: user.studentProfileId },
      select: {
        id: true, college: true, degree: true, branch: true, graduationYear: true, cgpa: true,
        careerGoal: true, programmingLanguages: true, frameworks: true, databases: true, tools: true,
        certifications: true, experience: true, github: true, linkedin: true, portfolio: true,
        portfolioVisibility: true, professionalHeadline: true, professionalSummary: true,
        targetCareer: { select: { title: true } }, user: { select: { name: true } },
        studentSkills: { select: { id: true, level: true, skill: { select: { id: true, name: true, category: true } } }, orderBy: { createdAt: "asc" } },
        portfolioSkills: { select: { id: true, skillId: true, position: true, skill: { select: { id: true, name: true, category: true } } }, orderBy: { position: "asc" } },
        portfolioProjects: { orderBy: [{ featured: "desc" }, { position: "asc" }, { updatedAt: "desc" }] },
        projectRecommendations: { where: { status: "COMPLETED" }, orderBy: [{ completedAt: "desc" }, { createdAt: "desc" }], select: { id: true, status: true, summary: true, skillsDemonstrated: true, repositoryUrl: true, demoUrl: true, completedAt: true, project: { select: { title: true } } } },
        githubConnection: { select: { username: true, totalRepositories: true, repositories: { where: { isPublic: true }, select: { id: true, name: true, fullName: true, description: true, url: true, primaryLanguage: true, languages: true, pushedAt: true }, orderBy: { pushedAt: "desc" }, take: 100 }, featured: { orderBy: { position: "asc" }, select: { repositoryRowId: true } } } },
        linkedinProfile: { select: { profileUrl: true, headline: true, about: true, skills: { select: { skill: { select: { name: true } } } } } },
        resumes: { select: { id: true }, take: 1 },
      },
    });
    if (!profile) return response({ error: "Student profile not found." }, 404);
    const score = completion(profile);
    return response({
      profile: {
        name: profile.user.name, headline: profile.professionalHeadline, summary: profile.professionalSummary,
        education: { institution: profile.college, degree: profile.degree, department: profile.branch, graduationYear: profile.graduationYear, cgpa: profile.cgpa },
        targetRole: profile.targetCareer?.title ?? profile.careerGoal,
        skillSources: profile.studentSkills.map(({ level, skill }) => ({ ...skill, declaredProficiency: level, assessed: false })),
        skills: profile.portfolioSkills.map(({ skillId, position, skill }) => ({ id: skillId, position, ...skill })),
        projects: profile.portfolioProjects,
        completedProjectEvidence: profile.projectRecommendations,
        github: profile.githubConnection ? {
          username: profile.githubConnection.username,
          url: `https://github.com/${encodeURIComponent(profile.githubConnection.username)}`,
          publicRepositoryCount: profile.githubConnection.repositories.length,
          featuredIds: profile.githubConnection.featured.map((item) => item.repositoryRowId),
          repositories: profile.githubConnection.repositories.map((repo) => ({ ...repo, languages: repo.languages ?? null })),
        } : null,
        linkedin: profile.linkedinProfile ? {
          url: safePortfolioUrl(profile.linkedinProfile.profileUrl) ?? safePortfolioUrl(profile.linkedin),
          headline: profile.linkedinProfile.headline, summary: profile.linkedinProfile.about,
          skills: profile.linkedinProfile.skills.map((item) => item.skill.name), imported: true,
        } : null,
        certifications: profile.certifications?.split(/[\n,;]/).map((value) => value.trim()).filter(Boolean) ?? [],
        resumeAvailable: profile.resumes.length > 0,
        visibility: profile.portfolioVisibility,
      },
      completion: score,
    });
  } catch (error) {
    console.error("Career portfolio load failed:", error);
    return response({ error: "Unable to load portfolio data." }, 500);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) return response({ error: "Authentication required." }, 401);
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return response({ error: "Invalid portfolio update." }, 400);
    const input = body as Record<string, unknown>;
    const data: { professionalHeadline?: string | null; professionalSummary?: string | null } = {};
    if ("headline" in input) data.professionalHeadline = text(input.headline, 120) || null;
    if ("summary" in input) data.professionalSummary = text(input.summary, 1200) || null;
    if (!Object.keys(data).length) return response({ error: "No supported portfolio fields were provided." }, 400);
    await prisma.studentProfile.update({ where: { id: user.studentProfileId }, data });
    return response({ saved: true });
  } catch {
    return response({ error: "Unable to save portfolio changes." }, 500);
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) return response({ error: "Authentication required." }, 401);
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return response({ error: "Invalid skills selection." }, 400);
    const ids = list((body as Record<string, unknown>).skillIds, 40);
    const skills = await prisma.studentSkill.findMany({ where: { studentProfileId: user.studentProfileId, skillId: { in: ids } }, select: { skillId: true } });
    if (skills.length !== ids.length) return response({ error: "Choose skills from your saved CareerForge skills." }, 400);
    await prisma.$transaction([
      prisma.portfolioSkill.deleteMany({ where: { studentProfileId: user.studentProfileId } }),
      ...ids.map((skillId, position) => prisma.portfolioSkill.create({ data: { studentProfileId: user.studentProfileId!, skillId, position } })),
    ]);
    return response({ saved: true, count: ids.length });
  } catch {
    return response({ error: "Unable to save your skills showcase." }, 500);
  }
}
