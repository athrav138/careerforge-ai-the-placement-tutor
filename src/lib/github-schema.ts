import "server-only";
import { prisma } from "@/lib/prisma";
import { isMissingSchemaError } from "@/lib/schema-compat";

// Detects whether the GitHub portfolio-intelligence migration
// (20261210120000_github_portfolio_intelligence) has been applied. Probes are
// cached per process; missing columns/tables degrade gracefully instead of
// breaking the module on databases that have not been migrated yet.

export interface GitHubSchemaCapabilities {
  /** GitHubConnection.profileSnapshot/syncStatus/totalRepositories exist. */
  connectionMeta: boolean;
  /** Extended GitHubRepository columns (isFork, watchers, ...) exist. */
  extendedRepos: boolean;
  /** GitHubFeaturedRepository table exists. */
  featured: boolean;
}

let cached: Promise<GitHubSchemaCapabilities> | null = null;

async function probe(select: Record<string, unknown>, model: "gitHubConnection" | "gitHubRepository" | "gitHubFeaturedRepository"): Promise<boolean> {
  try {
    const delegate = prisma[model] as unknown as { findFirst?: (args: unknown) => Promise<unknown> } | undefined;
    // A stale generated client (e.g. dev server started before `prisma generate`)
    // simply lacks the delegate — treat as "feature unavailable", not an outage.
    if (!delegate || typeof delegate.findFirst !== "function") return false;
    await delegate.findFirst({ select, take: 1 });
    return true;
  } catch (error) {
    if (isMissingSchemaError(error)) return false;
    // Unknown-field validation errors mean the running client predates the
    // migration — also an "unavailable" signal, not a real failure.
    if (error instanceof Error && error.name === "PrismaClientValidationError") return false;
    throw error;
  }
}

export function getGitHubSchemaCapabilities(): Promise<GitHubSchemaCapabilities> {
  if (!cached) {
    cached = (async () => {
      const [connectionMeta, extendedRepos, featured] = await Promise.all([
        probe({ syncStatus: true }, "gitHubConnection"),
        probe({ isFork: true }, "gitHubRepository"),
        probe({ id: true }, "gitHubFeaturedRepository"),
      ]);
      return { connectionMeta, extendedRepos, featured };
    })();
    cached.catch(() => {
      cached = null; // allow retry after transient failures
    });
  }
  return cached;
}

export function resetGitHubSchemaCapabilitiesForTests(): void {
  cached = null;
}
