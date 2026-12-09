import "server-only";

import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import {
  GitHubApiError,
  GitHubClient,
  GitHubRateLimitError,
  detectTechnologies,
  mapWithConcurrency,
  type GitHubRepository as GitHubRepoPayload,
} from "@/lib/github-client";
import { decryptGitHubToken, encryptGitHubToken } from "@/lib/github-token-crypto";
import { getGitHubSchemaCapabilities, type GitHubSchemaCapabilities } from "@/lib/github-schema";
import { ensureSkillRecords } from "@/lib/skill-resolver";
import { isMissingSchemaError } from "@/lib/schema-compat";

// Maximum repositories enriched (languages + README) per sync run. The full
// repository list is always synchronized; enrichment is bounded so large
// accounts do not exhaust the GitHub rate limit in one request.
const ENRICH_PER_SYNC = 40;
const ENRICH_CONCURRENCY = 4;
const ENRICH_STALE_MS = 7 * 24 * 60 * 60 * 1000;
const SYNC_LOCK_MS = 10 * 60 * 1000;

export interface GitHubSyncSummary {
  status: "SYNCED" | "PARTIAL" | "ALREADY_RUNNING" | "AUTH_ERROR";
  repositories: number;
  skills: number;
  enriched: number;
  message?: string;
}

export class GitHubSyncError extends Error {
  constructor(message: string, public readonly code: "NOT_CONNECTED" | "AUTH" | "RATE_LIMITED" | "FAILED") {
    super(message);
    this.name = "GitHubSyncError";
  }
}

function isAuthError(error: unknown): boolean {
  return error instanceof GitHubApiError && (error.status === 401 || error.status === 403);
}

/** Strip a raw /user payload down to safe, displayable profile fields. */
export function sanitizeProfileSnapshot(profile: Record<string, unknown>, organizations: { login: string; html_url: string }[]) {
  const allowed = [
    "login", "name", "bio", "company", "location", "email", "blog",
    "twitter_username", "html_url", "avatar_url", "type", "public_repos",
    "public_gists", "followers", "following", "created_at",
  ] as const;
  const snapshot: Record<string, unknown> = {};
  for (const key of allowed) {
    if (profile[key] !== undefined) snapshot[key] = profile[key];
  }
  snapshot.organizations = organizations;
  return snapshot;
}

function baseRepoData(connectionId: string, repo: GitHubRepoPayload) {
  return {
    connectionId,
    repositoryId: repo.id.toString(),
    name: repo.name,
    fullName: repo.full_name,
    description: repo.description,
    url: repo.html_url,
    primaryLanguage: repo.language,
    stars: repo.stargazers_count,
    forks: repo.forks_count,
    topics: repo.topics ?? [],
    isPublic: repo.visibility ? repo.visibility === "public" : repo.private !== true,
    hasReadme: false,
    hasLicense: repo.license?.key != null || repo.license?.spdx_id != null,
    licenseName: repo.license?.name ?? repo.license?.spdx_id ?? null,
    isFork: repo.fork === true,
    isArchived: repo.archived === true,
    watchers: repo.watchers_count ?? 0, // /user/repos does not return watchers_count; 0 = unknown, never inferred from stars
    openIssues: repo.open_issues_count ?? 0,
    defaultBranch: repo.default_branch ?? null,
    ownerLogin: repo.owner?.login ?? repo.full_name.split("/")[0] ?? null,
    homepageUrl: repo.homepage?.trim() ? repo.homepage : null,
    readmeUrl: null as string | null,
    diskUsage: typeof repo.size === "number" ? repo.size : null,
    createdAt: new Date(repo.created_at),
    updatedAt: new Date(repo.updated_at),
    pushedAt: repo.pushed_at ? new Date(repo.pushed_at) : null,
    lastSyncedAt: new Date(),
  };
}

/** Split repo payload into columns that exist on the current schema. */
function repoWriteData(
  connectionId: string,
  repo: GitHubRepoPayload,
  caps: GitHubSchemaCapabilities,
) {
  const data = baseRepoData(connectionId, repo);
  if (!caps.extendedRepos) {
    const legacy = { ...data } as Record<string, unknown>;
    for (const key of ["licenseName", "isFork", "isArchived", "watchers", "openIssues", "defaultBranch", "ownerLogin", "homepageUrl", "readmeUrl", "diskUsage", "enrichedAt"]) {
      delete legacy[key];
    }
    return legacy as ReturnType<typeof baseRepoData>;
  }
  return data;
}

async function setSyncState(
  connectionId: string,
  state: { status?: string; error?: string | null; startedAt?: Date | null; total?: number | null; snapshot?: unknown; username?: string; scope?: string | null; isActive?: boolean },
  caps: GitHubSchemaCapabilities,
) {
  if (!caps.connectionMeta) return;
  const data: Record<string, unknown> = {};
  if (state.status !== undefined) data.syncStatus = state.status;
  if (state.error !== undefined) data.syncError = state.error;
  if (state.startedAt !== undefined) data.syncStartedAt = state.startedAt;
  if (state.total !== undefined) data.totalRepositories = state.total;
  if (state.snapshot !== undefined) data.profileSnapshot = state.snapshot;
  if (Object.keys(data).length === 0) return;
  try {
    // select limits the RETURNING clause — mutations return full records by
    // default, which would select migration-only columns on legacy schemas.
    await prisma.gitHubConnection.update({ where: { id: connectionId }, data, select: { id: true } });
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
  }
}

/** Columns present on every supported schema version (pre-migration safe). */
const LEGACY_CONNECTION_SELECT = {
  id: true,
  studentProfileId: true,
  username: true,
  accessToken: true,
  scope: true,
  lastSyncedAt: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

/**
 * Load the GitHub connection owned by a student's profile. Uses an explicit
 * legacy-safe select: an unselected findUnique would request the new
 * migration columns and fail on databases where they do not exist yet.
 */
export function getGitHubConnectionForUser(studentProfileId: string) {
  return prisma.gitHubConnection.findUnique({
    where: { studentProfileId },
    select: LEGACY_CONNECTION_SELECT,
  });
}

/** Load connection metadata fields that only exist post-migration. */
export function getGitHubConnectionMeta(connectionId: string) {
  return prisma.gitHubConnection.findUnique({
    where: { id: connectionId },
    select: {
      profileSnapshot: true,
      syncStatus: true,
      syncError: true,
      syncStartedAt: true,
      totalRepositories: true,
    },
  });
}

/** Store (or replace) the encrypted token for a student's GitHub connection. */
export async function storeGitHubToken(
  studentProfileId: string,
  accessToken: string,
  scope?: string | null,
): Promise<void> {
  const caps = await getGitHubSchemaCapabilities();
  const encrypted = encryptGitHubToken(accessToken);
  const data = {
    accessToken: encrypted,
    ...(scope !== undefined ? { scope } : {}),
    isActive: true,
    ...(caps.connectionMeta ? { syncStatus: "PENDING", syncError: null } : {}),
  };
  await prisma.gitHubConnection.upsert({
    where: { studentProfileId },
    create: { studentProfileId, username: "", ...data },
    update: data,
    select: { id: true },
  });
}

/**
 * Synchronize the student's GitHub connection: profile, organizations, ALL
 * accessible repositories (paginated), bounded enrichment, and skill evidence.
 * Manual featured selections and previously synced rows are preserved; stale
 * rows are only removed after a complete, successful repository listing.
 */
export async function syncGitHubConnection(studentProfileId: string): Promise<GitHubSyncSummary> {
  const caps = await getGitHubSchemaCapabilities();
  const connection = await prisma.gitHubConnection.findUnique({
    where: { studentProfileId },
    select: {
      id: true,
      accessToken: true,
      username: true,
      lastSyncedAt: true,
      ...(caps.connectionMeta ? { syncStartedAt: true, syncStatus: true } : {}),
    },
  });
  if (!connection) {
    throw new GitHubSyncError("GitHub is not connected.", "NOT_CONNECTED");
  }

  if (caps.connectionMeta && connection.syncStatus === "SYNCING" && connection.syncStartedAt) {
    const elapsed = Date.now() - connection.syncStartedAt.getTime();
    if (elapsed < SYNC_LOCK_MS) {
      return { status: "ALREADY_RUNNING", repositories: 0, skills: 0, enriched: 0, message: "A synchronization is already in progress." };
    }
  }

  const accessToken = decryptGitHubToken(connection.accessToken);
  const client = new GitHubClient(accessToken);

  await setSyncState(connection.id, { status: "SYNCING", error: null, startedAt: new Date() }, caps);

  let profile;
  let organizations: { login: string; html_url: string }[] = [];
  let repos: GitHubRepoPayload[];
  let listComplete = false;
  try {
    [profile, organizations, repos] = await Promise.all([
      client.getProfile(),
      client.getOrganizations().catch(() => [] as { login: string; html_url: string }[]),
      client.getAllRepositories(),
    ]);
    listComplete = true;
  } catch (error) {
    const auth = isAuthError(error);
    const rateLimited = error instanceof GitHubRateLimitError;
    await setSyncState(connection.id, {
      status: auth ? "AUTH_ERROR" : rateLimited ? "PARTIAL" : "ERROR",
      error: auth
        ? "GitHub authorization is no longer valid. Please reconnect your account."
        : rateLimited
          ? "GitHub rate limit reached before synchronization completed. Try again later."
          : "Synchronization failed while fetching repositories.",
      startedAt: null,
    }, caps);
    if (auth) throw new GitHubSyncError("GitHub authorization expired or was revoked. Reconnect your account.", "AUTH");
    if (rateLimited) throw new GitHubSyncError("GitHub rate limit reached. Please try again later.", "RATE_LIMITED");
    throw new GitHubSyncError("Failed to fetch GitHub data.", "FAILED");
  }

  const now = new Date();
  const snapshot = sanitizeProfileSnapshot(profile as unknown as Record<string, unknown>, organizations);

  // Upsert connection metadata.
  const connectionData: Record<string, unknown> = {
    username: profile.login || connection.username,
    isActive: true,
    lastSyncedAt: now,
    updatedAt: now,
  };
  if (caps.connectionMeta) {
    connectionData.profileSnapshot = snapshot;
    connectionData.totalRepositories = repos.length;
    connectionData.syncStatus = "SYNCING";
    connectionData.syncError = null;
  }
  await prisma.gitHubConnection.update({ where: { id: connection.id }, data: connectionData, select: { id: true } });

  // Write every repository — never deletes rows during the write phase.
  // Uses a pre-fetched id map + chunked transactions instead of upsert so the
  // path works on Prisma clients that predate the (connectionId, repositoryId)
  // unique constraint as well.
  const seenRepositoryIds: string[] = [];
  const existingRows = await prisma.gitHubRepository.findMany({
    where: { connectionId: connection.id },
    select: { id: true, repositoryId: true },
  });
  const existingIdByRepositoryId = new Map(existingRows.map((row) => [row.repositoryId, row.id]));

  const rowsToCreate: Prisma.GitHubRepositoryUncheckedCreateInput[] = [];
  const updateOps: Prisma.PrismaPromise<unknown>[] = [];

  for (const repo of repos) {
    const data = repoWriteData(connection.id, repo, caps);
    seenRepositoryIds.push(data.repositoryId);
    const existingId = existingIdByRepositoryId.get(data.repositoryId);
    if (existingId) {
      // Preserve enriched fields (languages, hasReadme, readmeLength,
      // enrichedAt, readmeUrl) and manual linkage on update.
      updateOps.push(
        prisma.gitHubRepository.update({
          where: { id: existingId },
          select: { id: true },
          data: {
            name: data.name,
            fullName: data.fullName,
            description: data.description,
            url: data.url,
            primaryLanguage: data.primaryLanguage,
            stars: data.stars,
            forks: data.forks,
            topics: data.topics,
            isPublic: data.isPublic,
            hasLicense: data.hasLicense,
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
            pushedAt: data.pushedAt,
            lastSyncedAt: now,
            ...(caps.extendedRepos
              ? {
                  licenseName: data.licenseName,
                  isFork: data.isFork,
                  isArchived: data.isArchived,
                  watchers: data.watchers,
                  openIssues: data.openIssues,
                  defaultBranch: data.defaultBranch,
                  ownerLogin: data.ownerLogin,
                  homepageUrl: data.homepageUrl,
                  diskUsage: data.diskUsage,
                }
              : {}),
          },
        }),
      );
    } else {
      rowsToCreate.push(data as Prisma.GitHubRepositoryUncheckedCreateInput);
    }
  }

  const WRITE_CHUNK = 250;
  for (let i = 0; i < updateOps.length; i += WRITE_CHUNK) {
    await prisma.$transaction(updateOps.slice(i, i + WRITE_CHUNK));
  }
  for (let i = 0; i < rowsToCreate.length; i += 1000) {
    await prisma.gitHubRepository.createMany({ data: rowsToCreate.slice(i, i + 1000) });
  }

  // Remove repositories GitHub no longer returns — only after a COMPLETE
  // listing, and never rows the student has featured.
  if (listComplete) {
    const stale = await prisma.gitHubRepository.findMany({
      where: { connectionId: connection.id, repositoryId: { notIn: seenRepositoryIds } },
      select: { id: true, repositoryId: true },
    });
    if (stale.length > 0) {
      let protectedRowIds = new Set<string>();
      if (caps.featured) {
        const featuredRows = await prisma.gitHubFeaturedRepository.findMany({
          where: { connectionId: connection.id },
          select: { repositoryRowId: true },
        });
        protectedRowIds = new Set(featuredRows.map((f) => f.repositoryRowId));
      }
      const deletable = stale.filter((row) => !protectedRowIds.has(row.id)).map((row) => row.id);
      if (deletable.length > 0) {
        await prisma.gitHubRepository.deleteMany({ where: { id: { in: deletable } } });
      }
    }
  }

  // Bounded enrichment: languages + README for repos not enriched recently.
  const repoRows = await prisma.gitHubRepository.findMany({
    where: { connectionId: connection.id },
    select: {
      id: true,
      repositoryId: true,
      name: true,
      fullName: true,
      topics: true,
      primaryLanguage: true,
      languages: true,
      hasReadme: true,
      readmeLength: true,
      isPublic: true,
      pushedAt: true,
      ...(caps.extendedRepos ? { enrichedAt: true, isFork: true } : {}),
    },
    orderBy: { pushedAt: "desc" },
  });

  const needsEnrichment = (row: (typeof repoRows)[number]) => {
    if (caps.extendedRepos) {
      if (!row.enrichedAt) return true;
      return Date.now() - row.enrichedAt.getTime() > ENRICH_STALE_MS;
    }
    // Legacy schema has no enrichedAt; readmeLength === null means never checked.
    return row.readmeLength === null;
  };

  // Prefer original repos with recent activity; forks last.
  const candidates = repoRows
    .filter(needsEnrichment)
    .sort((a, b) => {
      const forkA = caps.extendedRepos ? (a.isFork ? 1 : 0) : 0;
      const forkB = caps.extendedRepos ? (b.isFork ? 1 : 0) : 0;
      if (forkA !== forkB) return forkA - forkB;
      return (b.pushedAt?.getTime() ?? 0) - (a.pushedAt?.getTime() ?? 0);
    })
    .slice(0, ENRICH_PER_SYNC);

  let enriched = 0;
  let enrichmentFailed = false;

  await mapWithConcurrency(candidates, ENRICH_CONCURRENCY, async (row) => {
    const [owner, repoName] = row.fullName.split("/");
    if (!owner || !repoName) return;
    try {
      const [languages, readme] = await Promise.all([
        client.getRepositoryLanguages(owner, repoName),
        client.getRepositoryReadme(owner, repoName),
      ]);
      const readmeText = GitHubClient.decodeReadme(readme);
      const readmeLength = readmeText?.length ?? 0;
      const update: Record<string, unknown> = {
        languages: languages as object,
        hasReadme: readmeText != null,
        readmeLength,
        lastSyncedAt: now,
      };
      if (caps.extendedRepos) {
        update.enrichedAt = now;
        update.readmeUrl = readme?.html_url ?? null;
      }
      await prisma.gitHubRepository.update({ where: { id: row.id }, data: update, select: { id: true } });
      enriched += 1;
    } catch (error) {
      if (error instanceof GitHubRateLimitError || isAuthError(error)) {
        enrichmentFailed = true;
        throw error;
      }
      // Individual repo failures must not delete or block the sync.
    }
  }).catch((error) => {
    if (error instanceof GitHubRateLimitError) {
      throw new GitHubSyncError("GitHub rate limit reached during enrichment. Please try again later.", "RATE_LIMITED");
    }
    if (isAuthError(error)) {
      throw new GitHubSyncError("GitHub authorization expired or was revoked. Reconnect your account.", "AUTH");
    }
    enrichmentFailed = true;
  });

  // Rebuild skill evidence from all synced repositories.
  const refreshed = await prisma.gitHubRepository.findMany({
    where: { connectionId: connection.id },
    select: { repositoryId: true, name: true, topics: true, languages: true },
  });

  const skillMap = new Map<string, string[]>();
  for (const repo of refreshed) {
    const languages = (repo.languages ?? {}) as Record<string, number>;
    const technologies = detectTechnologies(languages, repo.name, repo.topics);
    for (const tech of technologies) {
      const skillName = tech.trim().toLowerCase();
      if (!skillName) continue;
      const list = skillMap.get(skillName) ?? [];
      list.push(repo.repositoryId);
      skillMap.set(skillName, list);
    }
  }

  const skillEntries = Array.from(skillMap.entries());
  const skillIds = await ensureSkillRecords(skillEntries.map(([name]) => name), "TECHNICAL");
  const skillsWithIds = skillEntries.flatMap(([name, repoIds]) => {
    const skillId = skillIds.get(name);
    return skillId ? [{ skillId, repoIds }] : [];
  });

  await prisma.$transaction(async (tx) => {
    await tx.gitHubSkillEvidence.deleteMany({ where: { connectionId: connection.id } });
    if (skillsWithIds.length > 0) {
      await tx.gitHubSkillEvidence.createMany({
        data: skillsWithIds.map(({ skillId, repoIds }) => ({
          connectionId: connection.id,
          skillId,
          repositoryIds: repoIds,
          confidence: repoIds.length >= 3 ? "HIGH" : repoIds.length >= 2 ? "MEDIUM" : "LOW",
          evidenceCount: repoIds.length,
          lastAnalyzedAt: now,
        })),
      });
    }
  });

  const remaining = repoRows.length - enriched;
  const status: GitHubSyncSummary["status"] =
    enrichmentFailed || remaining > ENRICH_PER_SYNC ? "PARTIAL" : "SYNCED";

  await setSyncState(connection.id, {
    status,
    error: status === "PARTIAL" ? "Some repository details could not be refreshed this run; they will retry on the next sync." : null,
    startedAt: null,
    total: repos.length,
  }, caps);

  return {
    status,
    repositories: repos.length,
    skills: skillsWithIds.length,
    enriched,
    message: status === "PARTIAL" ? "Synchronization partially completed; remaining repositories will be enriched on the next sync." : undefined,
  };
}

/** OAuth/PAT entry point: persist the token, then synchronize. */
export async function connectAndSyncGitHub(
  studentProfileId: string,
  accessToken: string,
  scope?: string | null,
): Promise<GitHubSyncSummary> {
  await storeGitHubToken(studentProfileId, accessToken, scope);
  return syncGitHubConnection(studentProfileId);
}
