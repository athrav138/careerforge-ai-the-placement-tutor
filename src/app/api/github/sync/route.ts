import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { GitHubClient, detectTechnologies } from "@/lib/github-client";
import { encryptGitHubToken } from "@/lib/github-token-crypto";
import { ensureSkillRecords } from "@/lib/skill-resolver";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user || !user.studentProfileId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "A valid GitHub token and username are required." }, { status: 400 });
    }

    const { accessToken, username } = body as Record<string, unknown>;

    if (typeof accessToken !== "string" || accessToken.length > 512 || !accessToken.trim()
      || typeof username !== "string" || username.length > 39 || !username.trim()) {
      return NextResponse.json({ error: "Access token and username are required." }, { status: 400 });
    }

    const encryptedAccessToken = encryptGitHubToken(accessToken);
    const client = new GitHubClient(accessToken);

    // Fetch GitHub profile
    const profile = await client.getProfile();

    // Fetch repositories
    const repositories = await client.getRepositories();

    // Enrich repositories with languages and README outside transaction
    const enrichedRepos = await Promise.all(
      repositories.map(repo => client.enrichRepository(repo))
    );

    // Detect skills from repositories (in-memory, outside transaction)
    const skillMap = new Map<string, string[]>();
    for (const repo of enrichedRepos) {
      const technologies = detectTechnologies(
        repo.languages || {},
        repo.name,
        repo.topics
      );
      
      for (const tech of technologies) {
        const skillName = tech.trim().toLowerCase();
        if (!skillName) continue;
        if (!skillMap.has(skillName)) {
          skillMap.set(skillName, []);
        }
        skillMap.get(skillName)!.push(repo.id.toString());
      }
    }

    // Ensure skill records exist with two batched statements, outside the write transaction.
    const skillEntries = Array.from(skillMap.entries());
    const skillIds = await ensureSkillRecords(skillEntries.map(([name]) => name), "TECHNICAL");
    const skillsWithIds = skillEntries.flatMap(([name, repoIds]) => {
      const skillId = skillIds.get(name);
      return skillId ? [{ skillId, repoIds }] : [];
    });

    // Store in database using a fast batch transaction
    const result = await prisma.$transaction(
      async (tx) => {
        // Upsert GitHub connection
        const connection = await tx.gitHubConnection.upsert({
          where: { studentProfileId: user.studentProfileId! },
          create: {
            studentProfileId: user.studentProfileId!,
            username: profile.login,
            accessToken: encryptedAccessToken,
            scope: "public_repo",
            lastSyncedAt: new Date(),
            isActive: true,
          },
          update: {
            username: profile.login,
            accessToken: encryptedAccessToken,
            lastSyncedAt: new Date(),
            isActive: true,
          },
        });

        // Delete old repositories
        await tx.gitHubRepository.deleteMany({
          where: { connectionId: connection.id },
        });

        // Prepare repository records
        const repoData = enrichedRepos.map((repo) => ({
          connectionId: connection.id,
          repositoryId: repo.id.toString(),
          name: repo.name,
          fullName: repo.full_name,
          description: repo.description,
          url: repo.html_url,
          primaryLanguage: repo.language,
          languages: repo.languages || {},
          stars: repo.stargazers_count,
          forks: repo.forks_count,
          topics: repo.topics,
          isPublic: repo.visibility === "public",
          hasReadme: (repo.readmeLength ?? 0) > 0,
          readmeLength: repo.readmeLength,
          hasLicense: repo.license?.key !== null,
          createdAt: new Date(repo.created_at),
          updatedAt: new Date(repo.updated_at),
          pushedAt: repo.pushed_at ? new Date(repo.pushed_at) : null,
        }));

        // Create new repositories in batch
        if (repoData.length > 0) {
          await tx.gitHubRepository.createMany({
            data: repoData,
          });
        }

        // Delete old skill evidence
        await tx.gitHubSkillEvidence.deleteMany({
          where: { connectionId: connection.id },
        });

        // Prepare skill evidence records
        const skillEvidenceData = skillsWithIds.map(({ skillId, repoIds }) => {
          const confidence = repoIds.length >= 3 ? "HIGH" : repoIds.length >= 2 ? "MEDIUM" : "LOW";
          return {
            connectionId: connection.id,
            skillId,
            repositoryIds: repoIds,
            confidence,
            evidenceCount: repoIds.length,
          };
        });

        // Create skill evidence in batch
        if (skillEvidenceData.length > 0) {
          await tx.gitHubSkillEvidence.createMany({
            data: skillEvidenceData,
          });
        }

        return {
          connection: {
            id: connection.id,
            username: connection.username,
            lastSyncedAt: connection.lastSyncedAt,
          },
          repositories: repoData.length,
          skills: skillsWithIds.length,
        };
      },
      {
        timeout: 15000,
      }
    );

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("GitHub sync error:", error);
    return NextResponse.json(
      { error: "Failed to sync GitHub data" },
      { status: 500 }
    );
  }
}
