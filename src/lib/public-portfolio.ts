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
