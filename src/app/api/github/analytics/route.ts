import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { getGitHubSchemaCapabilities } from "@/lib/github-schema";
import { evaluateProject } from "@/lib/github-project-score";
import { getGitHubConnectionForUser, getGitHubConnectionMeta } from "@/lib/github-sync";

// GET /api/github/analytics — portfolio analytics computed entirely from
// synchronized GitHub data. Every metric is labeled by its evidence source;
// nothing is presented as an official GitHub score.
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user?.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    const connection = await getGitHubConnectionForUser(user.studentProfileId);
    if (!connection) {
      return NextResponse.json({ error: "GitHub not connected" }, { status: 404 });
    }
    const caps = await getGitHubSchemaCapabilities();
    const connectionMeta = caps.connectionMeta ? await getGitHubConnectionMeta(connection.id, caps) : null;
    const evidenceReady = connection.isActive && ["SYNCED", "PARTIAL"].includes(connectionMeta?.syncStatus ?? "") && connectionMeta?.authMode === "GITHUB_APP_PUBLIC";

    const [repos, skillEvidence, studentProfile] = await Promise.all([
      prisma.gitHubRepository.findMany({
        where: { connectionId: connection.id, isPublic: true, ...(caps.repositoryAccessibility ? { isAccessible: true } : {}) },
        select: {
          id: true, name: true, fullName: true, description: true, url: true,
          primaryLanguage: true, languages: true, stars: true, forks: true,
          topics: true, isPublic: true, hasReadme: true, readmeLength: true,
          hasLicense: true, createdAt: true, updatedAt: true, pushedAt: true,
          ...(caps.extendedRepos
            ? { isFork: true, isArchived: true, watchers: true, homepageUrl: true }
            : {}),
        },
      }),
      prisma.gitHubSkillEvidence.findMany({
        where: { connectionId: connection.id },
        include: { skill: { select: { name: true, category: true } } },
      }),
      prisma.studentProfile.findUnique({
        where: { id: user.studentProfileId },
        select: {
          targetCareer: {
            select: {
              title: true,
              skillRelations: { select: { name: true } },
            },
          },
        },
      }),
    ]);

    const total = repos.length;
    const count = (fn: (r: (typeof repos)[number]) => boolean) => repos.filter(fn).length;
    const isFork = (r: (typeof repos)[number]) => caps.extendedRepos && (r as { isFork?: boolean }).isFork === true;
    const isArchived = (r: (typeof repos)[number]) => caps.extendedRepos && (r as { isArchived?: boolean }).isArchived === true;

    // --- Language composition (GitHub-reported byte totals, summed) ---
    const languageBytes = new Map<string, number>();
    const reposWithLanguages = count((r) => {
      const langs = r.languages as Record<string, number> | null;
      return langs != null && Object.keys(langs).length > 0;
    });
    for (const repo of repos) {
      const langs = repo.languages as Record<string, number> | null;
      if (!langs) continue;
      for (const [lang, bytes] of Object.entries(langs)) {
        languageBytes.set(lang, (languageBytes.get(lang) ?? 0) + bytes);
      }
    }
    const totalBytes = [...languageBytes.values()].reduce((a, b) => a + b, 0);
    const languageDistribution = [...languageBytes.entries()]
      .map(([language, bytes]) => ({
        language,
        bytes,
        share: totalBytes > 0 ? Math.round((bytes / totalBytes) * 1000) / 10 : 0,
        repoCount: repos.filter((r) => {
          const langs = r.languages as Record<string, number> | null;
          return langs != null && language in langs;
        }).length,
      }))
      .sort((a, b) => b.bytes - a.bytes);

    // --- Repository analytics ---
    const now = Date.now();
    const DAY = 24 * 60 * 60 * 1000;
    const repositoryAnalytics = {
      total,
      publicRepos: count((r) => r.isPublic),
      privateRepos: count((r) => !r.isPublic),
      forked: caps.extendedRepos ? count(isFork) : null,
      original: caps.extendedRepos ? count((r) => !isFork(r)) : null,
      archived: caps.extendedRepos ? count(isArchived) : null,
      withReadme: count((r) => r.hasReadme),
      withoutReadme: count((r) => !r.hasReadme),
      withLicense: count((r) => r.hasLicense),
      withHomepage: caps.extendedRepos ? count((r) => Boolean((r as { homepageUrl?: string | null }).homepageUrl)) : null,
      pushedLast30d: count((r) => r.pushedAt != null && now - r.pushedAt.getTime() <= 30 * DAY),
      pushedLast90d: count((r) => r.pushedAt != null && now - r.pushedAt.getTime() <= 90 * DAY),
      neverPushed: count((r) => r.pushedAt == null),
      totalStars: repos.reduce((s, r) => s + r.stars, 0),
      totalForks: repos.reduce((s, r) => s + r.forks, 0),
      uniquePrimaryLanguages: new Set(repos.map((r) => r.primaryLanguage).filter(Boolean)).size,
      repositoriesWithLanguageData: reposWithLanguages,
    };

    // --- Portfolio quality (transparent per-repo model, aggregated) ---
    const evaluations = repos.map((repo) =>
      evaluateProject({
        name: repo.name,
        description: repo.description,
        topics: repo.topics,
        primaryLanguage: repo.primaryLanguage,
        languages: (repo.languages as Record<string, number> | null) ?? null,
        stars: repo.stars,
        forks: repo.forks,
        hasReadme: repo.hasReadme,
        readmeLength: repo.readmeLength,
        hasLicense: repo.hasLicense,
        isFork: isFork(repo),
        isArchived: isArchived(repo),
        pushedAt: repo.pushedAt,
        createdAt: repo.createdAt,
        homepageUrl: caps.extendedRepos ? (repo as { homepageUrl?: string | null }).homepageUrl ?? null : null,
      }),
    );
    const portfolioQualityScore = total > 0
      ? Math.round(evaluations.reduce((s, e) => s + e.score, 0) / total)
      : 0;
    const gradeCounts = evaluations.reduce(
      (acc, e) => ({ ...acc, [e.grade]: (acc[e.grade] ?? 0) + 1 }),
      {} as Record<string, number>,
    );
    const portfolioQuality = {
      score: portfolioQualityScore,
      gradeDistribution: gradeCounts,
      explanation: "Average of per-repository portfolio-quality scores (documentation, description, activity, originality). An estimate from available evidence — not an official GitHub metric.",
    };

    // --- Career relevance: detected tech vs target-career required skills ---
    const requiredSkills = (studentProfile?.targetCareer?.skillRelations ?? []).map((s) => s.name.toLowerCase());
    const evidenceNames = skillEvidence.map((e) => e.skill?.name?.toLowerCase()).filter(Boolean) as string[];
    const matched = requiredSkills.filter((skill) => evidenceNames.includes(skill));
    const missing = requiredSkills.filter((skill) => !evidenceNames.includes(skill));
    const safeSkillEvidence = evidenceReady ? skillEvidence : [];
    const careerRelevance = {
      targetCareer: studentProfile?.targetCareer?.title ?? null,
      requiredSkillCount: requiredSkills.length,
      githubEvidenceMatches: evidenceReady ? matched : [],
      missingSkills: evidenceReady ? missing : requiredSkills,
      note: "GitHub evidence shows technology exposure in repositories; it does not prove assessed proficiency.",
    };

    // --- Skill evidence summary ---
    const skills = {
      total: safeSkillEvidence.length,
      highConfidence: safeSkillEvidence.filter((s) => s.confidence === "HIGH").length,
      mediumConfidence: safeSkillEvidence.filter((s) => s.confidence === "MEDIUM").length,
      lowConfidence: safeSkillEvidence.filter((s) => s.confidence === "LOW").length,
      byCategory: safeSkillEvidence.reduce<Record<string, number>>((acc, s) => {
        const category = s.skill?.category ?? "Uncategorized";
        acc[category] = (acc[category] ?? 0) + 1;
        return acc;
      }, {}),
    };

    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      syncedAt: connection.lastSyncedAt,
      disclaimer: "All figures are computed from repositories synchronized from GitHub. Language shares represent byte composition of code, not proficiency. Scores are CareerForge estimates, not official GitHub metrics.",
      repositoryAnalytics,
      languageDistribution,
      languageDistributionNote: "Share of total bytes across detected languages (GitHub-reported language statistics).",
      portfolioQuality,
      careerRelevance,
      skills,
      // Backward-compatible aggregate for older consumers.
      overallScore: portfolioQualityScore,
      analytics: {
        profileCompleteness: { score: null, note: "See profile section for GitHub-reported fields." },
        repositoryActivity: {
          score: null,
          details: {
            pushedLast30d: repositoryAnalytics.pushedLast90d >= 0 ? repositoryAnalytics.pushedLast30d : 0,
            pushedLast90d: repositoryAnalytics.pushedLast90d,
            totalRepositories: total,
          },
        },
        technicalSkills: { score: null, details: skills.byCategory, totalSkills: skills.total },
        projectQuality: { score: portfolioQualityScore, details: portfolioQuality.gradeDistribution },
        technologyDiversity: {
          score: null,
          details: { uniqueLanguages: repositoryAnalytics.uniquePrimaryLanguages, totalRepositories: total },
        },
      },
    });
  } catch (error) {
    console.error("GitHub analytics error:", error);
    return NextResponse.json({ error: "Failed to calculate GitHub analytics." }, { status: 500 });
  }
}
