import "server-only";

import { prisma } from "@/lib/prisma";
import { isMissingSchemaError } from "@/lib/schema-compat";
import { fetchAllProviders, type NormalizedJobListing } from "@/lib/job-providers";

export type JobSyncResult = {
  schemaReady: boolean;
  providers: { source: string; fetched: number; upserted: number; error: string | null }[];
  expired: number;
  syncedAt: string;
};

const SYNC_COOLDOWN_MS = 15 * 60 * 1000;
let lastSyncStartedAt = 0;
let syncInFlight: Promise<JobSyncResult> | null = null;

export function jobSyncCooldownRemaining(): number {
  return Math.max(0, SYNC_COOLDOWN_MS - (Date.now() - lastSyncStartedAt));
}

function dedupeKey(listing: NormalizedJobListing): string {
  return `${listing.company.toLowerCase()}|${listing.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()}`;
}

async function runSync(): Promise<JobSyncResult> {
  const syncStartedAt = new Date();
  const providerResults = await fetchAllProviders();

  // Cross-provider dedupe: first provider wins for identical company+title.
  const seen = new Set<string>();
  const providers: JobSyncResult["providers"] = [];
  let expired = 0;

  for (const result of providerResults) {
    if (result.error || result.listings.length === 0) {
      providers.push({ source: result.source, fetched: result.fetched, upserted: 0, error: result.error });
      continue;
    }

    let upserted = 0;
    for (const listing of result.listings) {
      const key = dedupeKey(listing);
      if (seen.has(key)) continue;
      seen.add(key);
      try {
        await prisma.jobListing.upsert({
          where: { source_externalId: { source: listing.source, externalId: listing.externalId } },
          create: { ...listing, lastVerifiedAt: syncStartedAt },
          update: {
            title: listing.title,
            company: listing.company,
            location: listing.location,
            workMode: listing.workMode,
            employmentType: listing.employmentType,
            experienceLevel: listing.experienceLevel,
            description: listing.description,
            requiredSkills: listing.requiredSkills,
            preferredSkills: listing.preferredSkills,
            educationLevel: listing.educationLevel,
            salaryText: listing.salaryText,
            applicationUrl: listing.applicationUrl,
            publishedAt: listing.publishedAt,
            lastVerifiedAt: syncStartedAt,
            // A listing that reappears in the feed is active again.
            status: "ACTIVE",
          },
        });
        upserted += 1;
      } catch (error) {
        if (!isMissingSchemaError(error)) throw error;
        return {
          schemaReady: false,
          providers: [{ source: result.source, fetched: result.fetched, upserted: 0, error: "schema" }],
          expired: 0,
          syncedAt: syncStartedAt.toISOString(),
        };
      }
    }

    // Listings from a successfully synced provider that were not seen this run
    // are treated as expired/removed by the source.
    const expiredResult = await prisma.jobListing.updateMany({
      where: {
        source: result.source,
        status: "ACTIVE",
        lastVerifiedAt: { lt: syncStartedAt },
      },
      data: { status: "EXPIRED" },
    });
    expired += expiredResult.count;

    providers.push({ source: result.source, fetched: result.fetched, upserted, error: null });
  }

  return { schemaReady: true, providers, expired, syncedAt: syncStartedAt.toISOString() };
}

export async function syncJobListings(): Promise<JobSyncResult> {
  if (syncInFlight) return syncInFlight;
  lastSyncStartedAt = Date.now();
  syncInFlight = runSync().finally(() => {
    syncInFlight = null;
  });
  return syncInFlight;
}
