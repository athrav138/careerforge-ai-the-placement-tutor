import "server-only";

import { prisma } from "@/lib/prisma";
import { isMissingSchemaError } from "@/lib/schema-compat";
import { safePortfolioUrl } from "@/lib/public-portfolio-urls";

/** Returns only the explicitly public, portfolio-safe fields for a profile. */
export async function getPublicPortfolio(profileId: string) {
  let profile;
  try {
    profile = await prisma.studentProfile.findFirst({
      where: { id: profileId, portfolioVisibility: "PUBLIC" },
      select: {
        college: true,
        degree: true,
        branch: true,
        graduationYear: true,
        github: true,
        linkedin: true,
        portfolio: true,
        professionalHeadline: true,
        professionalSummary: true,
        user: { select: { name: true } },
        targetCareer: { select: { title: true } },
        projectRecommendations: {
          where: { status: "COMPLETED" },
          orderBy: [{ completedAt: "desc" }, { createdAt: "desc" }],
          select: {
            summary: true,
            skillsDemonstrated: true,
            repositoryUrl: true,
            demoUrl: true,
            completedAt: true,
            project: { select: { title: true } },
          },
        },
        portfolioSkills: {
          orderBy: { position: "asc" },
          select: { skill: { select: { name: true, category: true } } },
        },
        portfolioProjects: {
          where: { isPublic: true },
          orderBy: [{ featured: "desc" }, { position: "asc" }, { updatedAt: "desc" }],
          select: {
            title: true, description: true, technologies: true, skillsDemonstrated: true,
            repositoryUrl: true, demoUrl: true, completedAt: true, status: true,
            outcomes: true, learningOutcomes: true, featured: true,
          },
        },
        githubConnection: { select: { username: true, repositories: { where: { isPublic: true }, select: { id: true, name: true, description: true, url: true, primaryLanguage: true, pushedAt: true }, orderBy: { pushedAt: "desc" }, take: 100 }, featured: { orderBy: { position: "asc" }, select: { repositoryRowId: true } } } },
        linkedinProfile: { select: { profileUrl: true, headline: true, about: true } },
      },
    });
  } catch (error) {
    if (isMissingSchemaError(error)) return null;
    throw error;
  }

  if (!profile) return null;

  return {
    name: profile.user.name.trim() || "CareerForge Student",
    education: [profile.degree, profile.branch, profile.college].filter((value): value is string => Boolean(value?.trim())),
    graduationYear: profile.graduationYear,
    targetCareer: profile.targetCareer?.title ?? null,
    headline: profile.professionalHeadline,
    summary: profile.professionalSummary,
    skills: profile.portfolioSkills.map((item) => item.skill),
    portfolioProjects: profile.portfolioProjects.map((item) => ({
      ...item, repositoryUrl: safePortfolioUrl(item.repositoryUrl), demoUrl: safePortfolioUrl(item.demoUrl),
      completedAt: item.completedAt?.toISOString() ?? null,
    })),
    github: profile.githubConnection ? {
      username: profile.githubConnection.username,
      repositories: profile.githubConnection.repositories.filter((repo) => profile.githubConnection!.featured.some((featured) => featured.repositoryRowId === repo.id)).map((repo) => ({ ...repo, url: safePortfolioUrl(repo.url), pushedAt: repo.pushedAt?.toISOString() ?? null })),
    } : null,
    linkedinProfile: profile.linkedinProfile ? {
      url: safePortfolioUrl(profile.linkedinProfile.profileUrl) ?? safePortfolioUrl(profile.linkedin),
      headline: profile.linkedinProfile.headline,
      about: profile.linkedinProfile.about,
    } : null,
    links: [
      { label: "GitHub", url: safePortfolioUrl(profile.github) },
      { label: "LinkedIn", url: safePortfolioUrl(profile.linkedin) },
      { label: "Website", url: safePortfolioUrl(profile.portfolio) },
    ].filter((link): link is { label: string; url: string } => Boolean(link.url)),
    projects: profile.projectRecommendations.map((item) => ({
      title: item.project.title,
      summary: item.summary?.trim() || null,
      skills: item.skillsDemonstrated,
      repositoryUrl: safePortfolioUrl(item.repositoryUrl),
      demoUrl: safePortfolioUrl(item.demoUrl),
      completedAt: item.completedAt?.toISOString() ?? null,
    })),
  };
}
