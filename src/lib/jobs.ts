import "server-only";

import { prisma } from "@/lib/prisma";
import { isMissingSchemaError } from "@/lib/schema-compat";
import {
  computeJobMatch,
  isJobApplicationStage,
  type JobApplicationStage,
  type JobMatchResult,
  type StudentJobEvidence,
} from "@/lib/job-matching";

const LISTING_SELECT = {
  id: true,
  source: true,
  externalId: true,
  title: true,
  company: true,
  location: true,
  workMode: true,
  employmentType: true,
  experienceLevel: true,
  description: true,
  requiredSkills: true,
  preferredSkills: true,
  educationLevel: true,
  salaryText: true,
  applicationUrl: true,
  publishedAt: true,
  expiresAt: true,
  lastVerifiedAt: true,
  status: true,
  createdAt: true,
} as const;

export type JobListingRecord = {
  id: string;
  source: string;
  externalId: string;
  title: string;
  company: string;
  location: string | null;
  workMode: string | null;
  employmentType: string | null;
  experienceLevel: string | null;
  description: string | null;
  requiredSkills: string[];
  preferredSkills: string[];
  educationLevel: string | null;
  salaryText: string | null;
  applicationUrl: string;
  publishedAt: Date | null;
  expiresAt: Date | null;
  lastVerifiedAt: Date | null;
  status: string;
  createdAt: Date;
};

export type StudentJobContext = StudentJobEvidence & {
  hasEducation: boolean;
  targetRole: string | null;
};

async function optionalQuery<T>(work: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    return fallback;
  }
}

export async function loadStudentJobContext(studentProfileId: string): Promise<StudentJobContext> {
  const [profile, portfolioProjects, githubConnection, linkedinProfile, professionalEvidence] = await Promise.all([
    prisma.studentProfile.findUnique({
      where: { id: studentProfileId },
      select: {
        degree: true,
        branch: true,
        targetCareer: { select: { title: true } },
        careerAnalyses: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { careerRole: { select: { title: true } } },
        },
        studentSkills: {
          select: {
            skillId: true,
            skill: { select: { id: true, name: true } },
          },
        },
        skillPerformances: {
          select: { skillId: true, accuracy: true, skill: { select: { name: true } } },
        },
        resumes: {
          where: { status: "ANALYZED" },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            createdAt: true,
            analysis: { select: { matchedSkills: true, detectedSkills: true } },
          },
        },
      },
    }),
    optionalQuery(
      () =>
        prisma.portfolioProject.findMany({
          where: { studentProfileId, status: "COMPLETED" },
          select: { skillsDemonstrated: true, technologies: true },
        }),
      [] as { skillsDemonstrated: string[]; technologies: string[] }[],
    ),
    optionalQuery(() => prisma.gitHubConnection.findUnique({ where: { studentProfileId }, select: { isActive: true, syncStatus: true, skillEvidence: { select: { skill: { select: { name: true } } } } } }), null),
    optionalQuery(() => prisma.linkedInProfile.findUnique({ where: { studentProfileId }, select: { skills: { select: { skill: { select: { name: true } } } } } }), null),
    optionalQuery(() => prisma.professionalEvidence.findMany({ where: { studentProfileId }, select: { source: true, evidenceType: true, skill: { select: { name: true } } } }), [] as { source: string; evidenceType: string; skill: { name: string } }[]),
  ]);

  if (!profile) throw new Error("Student profile not found.");

  const resumeSkills = [
    ...(profile.resumes[0]?.analysis?.matchedSkills ?? []),
    ...(profile.resumes[0]?.analysis?.detectedSkills ?? []),
  ];
  const usableGithubEvidence = githubConnection?.isActive && ["SYNCED", "PARTIAL"].includes(githubConnection.syncStatus)
    ? githubConnection.skillEvidence.map((item) => item.skill.name)
    : [];

  return {
    declaredSkills: profile.studentSkills.map((row) => ({
      name: row.skill.name,
      assessed: false,
      measuredScore: null,
    })),
    assessedSkills: profile.skillPerformances.map((row) => ({ name: row.skill.name, assessed: true, measuredScore: row.accuracy })),
    resumeSkills,
    portfolioSkills: [...new Set(portfolioProjects.flatMap((project) => [...project.skillsDemonstrated, ...project.technologies]))],
    githubSkills: usableGithubEvidence,
    linkedinSkills: linkedinProfile?.skills.map((item) => item.skill.name) ?? [],
    professionalSkills: professionalEvidence
      .filter((item) => ["PROJECT", "GITHUB", "APTITUDE", "INTERVIEW"].includes(item.source.toUpperCase()) && item.evidenceType.toUpperCase() !== "INFERRED")
      .map((item) => item.skill.name),
    targetRole: profile.careerAnalyses[0]?.careerRole?.title ?? profile.targetCareer?.title ?? null,
    hasEducation: Boolean(profile.degree || profile.branch),
  };
}

function matchListing(listing: JobListingRecord, context: StudentJobContext): JobMatchResult {
  return computeJobMatch(
    { requiredSkills: listing.requiredSkills, preferredSkills: listing.preferredSkills },
    {
      declaredSkills: context.declaredSkills,
      assessedSkills: context.assessedSkills,
      resumeSkills: context.resumeSkills,
      portfolioSkills: context.portfolioSkills,
      githubSkills: context.githubSkills,
      linkedinSkills: context.linkedinSkills,
      professionalSkills: context.professionalSkills,
      targetRole: context.targetRole,
    },
    {
      experienceLevel: listing.experienceLevel,
      educationLevel: listing.educationLevel,
      hasEducation: context.hasEducation,
    },
  );
}

export type OpportunityListItem = {
  id: string;
  title: string;
  company: string;
  location: string | null;
  workMode: string | null;
  employmentType: string | null;
  experienceLevel: string | null;
  source: string;
  applicationUrl: string;
  publishedAt: string | null;
  expiresAt: string | null;
  matchPercentage: number | null;
  applicationStage: JobApplicationStage | null;
  isExpired: boolean;
};

export type OpportunityListResult = {
  schemaReady: boolean;
  items: OpportunityListItem[];
  total: number;
};

export type JobListFilters = {
  q?: string;
  workMode?: string;
  employmentType?: string;
  experienceLevel?: string;
  source?: string;
  savedOnly?: boolean;
  sort?: "match" | "recent" | "company";
};

export async function listOpportunities(
  studentProfileId: string,
  filters: JobListFilters = {},
): Promise<OpportunityListResult> {
  const context = await loadStudentJobContext(studentProfileId);

  const listings = await optionalQuery(
    () =>
      prisma.jobListing.findMany({
        where: { status: "ACTIVE" },
        orderBy: { publishedAt: "desc" },
        take: 400,
        select: LISTING_SELECT,
      }),
    null as JobListingRecord[] | null,
  );

  if (!listings) return { schemaReady: false, items: [], total: 0 };

  const applications = await optionalQuery(
    () =>
      prisma.opportunityApplication.findMany({
        where: { studentProfileId },
        select: { jobListingId: true, stage: true },
      }),
    [] as { jobListingId: string; stage: string }[],
  );
  const stageByListing = new Map(applications.map((row) => [row.jobListingId, row.stage]));

  const now = Date.now();
  let items: OpportunityListItem[] = listings.map((listing) => {
    const match = matchListing(listing, context);
    const stage = stageByListing.get(listing.id);
    const isExpired = Boolean(listing.expiresAt && listing.expiresAt.getTime() < now);
    return {
      id: listing.id,
      title: listing.title,
      company: listing.company,
      location: listing.location,
      workMode: listing.workMode,
      employmentType: listing.employmentType,
      experienceLevel: listing.experienceLevel,
      source: listing.source,
      applicationUrl: listing.applicationUrl,
      publishedAt: listing.publishedAt?.toISOString() ?? null,
      expiresAt: listing.expiresAt?.toISOString() ?? null,
      matchPercentage: match.matchPercentage,
      applicationStage: isJobApplicationStage(stage) ? stage : null,
      isExpired,
    };
  });

  if (filters.q) {
    const needle = filters.q.toLowerCase();
    items = items.filter(
      (item) =>
        item.title.toLowerCase().includes(needle) ||
        item.company.toLowerCase().includes(needle),
    );
  }
  if (filters.workMode) items = items.filter((item) => item.workMode === filters.workMode);
  if (filters.employmentType) items = items.filter((item) => item.employmentType === filters.employmentType);
  if (filters.experienceLevel) items = items.filter((item) => item.experienceLevel === filters.experienceLevel);
  if (filters.source) items = items.filter((item) => item.source === filters.source);
  if (filters.savedOnly) items = items.filter((item) => item.applicationStage !== null);

  const sort = filters.sort ?? "match";
  items.sort((a, b) => {
    if (sort === "recent") {
      return (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "");
    }
    if (sort === "company") {
      return a.company.localeCompare(b.company) || a.title.localeCompare(b.title);
    }
    return (b.matchPercentage ?? -1) - (a.matchPercentage ?? -1) || a.title.localeCompare(b.title);
  });

  return { schemaReady: true, items, total: items.length };
}

export type OpportunityDetail = {
  schemaReady: boolean;
  listing: (Omit<JobListingRecord, "createdAt"> & { createdAt: string }) | null;
  match: JobMatchResult | null;
  application: {
    id: string;
    stage: JobApplicationStage;
    appliedAt: string | null;
    deadline: string | null;
    notes: string | null;
    createdAt: string;
  } | null;
  targetRole: string | null;
};

export async function getOpportunityDetail(
  jobListingId: string,
  studentProfileId: string,
): Promise<OpportunityDetail> {
  const context = await loadStudentJobContext(studentProfileId);
  let listing: JobListingRecord | null = null;
  let schemaMissing = false;
  try {
    listing = await prisma.jobListing.findUnique({ where: { id: jobListingId }, select: LISTING_SELECT });
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    schemaMissing = true;
  }
  if (schemaMissing) {
    return { schemaReady: false, listing: null, match: null, application: null, targetRole: context.targetRole };
  }
  if (!listing) return { schemaReady: true, listing: null, match: null, application: null, targetRole: context.targetRole };

  const application = await optionalQuery(
    () =>
      prisma.opportunityApplication.findUnique({
        where: {
          studentProfileId_jobListingId: { studentProfileId, jobListingId },
        },
        select: { id: true, stage: true, appliedAt: true, deadline: true, notes: true, createdAt: true },
      }),
    null,
  );

  const match = matchListing(listing, context);
  const { createdAt, ...rest } = listing;
  return {
    schemaReady: true,
    listing: { ...rest, createdAt: createdAt.toISOString() },
    match,
    application: application
      ? {
          id: application.id,
          stage: isJobApplicationStage(application.stage) ? application.stage : "SAVED",
          appliedAt: application.appliedAt?.toISOString() ?? null,
          deadline: application.deadline?.toISOString() ?? null,
          notes: application.notes,
          createdAt: application.createdAt.toISOString(),
        }
      : null,
    targetRole: context.targetRole,
  };
}

export type ApplicationRecord = {
  id: string;
  stage: JobApplicationStage;
  appliedAt: string | null;
  deadline: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  listing: {
    id: string;
    title: string;
    company: string;
    location: string | null;
    workMode: string | null;
    employmentType: string | null;
    applicationUrl: string;
    expiresAt: string | null;
    status: string;
  };
};

export async function listApplications(studentProfileId: string): Promise<{
  schemaReady: boolean;
  items: ApplicationRecord[];
}> {
  const rows = await optionalQuery(
    () =>
      prisma.opportunityApplication.findMany({
        where: { studentProfileId },
        orderBy: { updatedAt: "desc" },
        include: {
          jobListing: {
            select: {
              id: true,
              title: true,
              company: true,
              location: true,
              workMode: true,
              employmentType: true,
              applicationUrl: true,
              expiresAt: true,
              status: true,
            },
          },
        },
      }),
    null,
  );
  if (!rows) return { schemaReady: false, items: [] };

  return {
    schemaReady: true,
    items: rows.map((row) => ({
      id: row.id,
      stage: isJobApplicationStage(row.stage) ? row.stage : "SAVED",
      appliedAt: row.appliedAt?.toISOString() ?? null,
      deadline: row.deadline?.toISOString() ?? null,
      notes: row.notes,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      listing: {
        ...row.jobListing,
        expiresAt: row.jobListing.expiresAt?.toISOString() ?? null,
      },
    })),
  };
}

export type ApplicationWriteResult =
  | { ok: true; id: string }
  | { ok: false; error: string; status: number };

export async function saveOpportunity(
  studentProfileId: string,
  jobListingId: string,
  stage: JobApplicationStage = "SAVED",
): Promise<ApplicationWriteResult> {
  try {
    const listing = await prisma.jobListing.findUnique({
      where: { id: jobListingId },
      select: { id: true, status: true },
    });
    if (!listing) return { ok: false, error: "Opportunity not found.", status: 404 };
    if (listing.status !== "ACTIVE") return { ok: false, error: "This opportunity is no longer active.", status: 410 };

    const existing = await prisma.opportunityApplication.findUnique({
      where: {
        studentProfileId_jobListingId: { studentProfileId, jobListingId },
      },
      select: { id: true },
    });
    if (existing) return { ok: true, id: existing.id };

    try {
      const created = await prisma.opportunityApplication.create({
        data: {
          studentProfileId,
          jobListingId,
          stage,
          appliedAt: stage === "APPLIED" ? new Date() : null,
        },
        select: { id: true },
      });
      return { ok: true, id: created.id };
    } catch (error) {
      // Concurrent saves race past the existence check; the unique constraint
      // decides — treat it as the duplicate it is.
      if ((error as { code?: string })?.code === "P2002") {
        const raced = await prisma.opportunityApplication.findUnique({
          where: {
            studentProfileId_jobListingId: { studentProfileId, jobListingId },
          },
          select: { id: true },
        });
        if (raced) return { ok: true, id: raced.id };
      }
      throw error;
    }
  } catch (error) {
    if (isMissingSchemaError(error)) {
      return { ok: false, error: "Job matching requires a pending database migration.", status: 503 };
    }
    throw error;
  }
}

export async function updateApplication(
  studentProfileId: string,
  applicationId: string,
  patch: {
    stage?: unknown;
    notes?: unknown;
    deadline?: unknown;
    appliedAt?: unknown;
  },
): Promise<ApplicationWriteResult> {
  try {
    const existing = await prisma.opportunityApplication.findFirst({
      where: { id: applicationId, studentProfileId },
      select: { id: true, stage: true, appliedAt: true },
    });
    if (!existing) return { ok: false, error: "Application not found.", status: 404 };

    const data: {
      stage?: string;
      notes?: string | null;
      deadline?: Date | null;
      appliedAt?: Date | null;
    } = {};

    if (patch.stage !== undefined) {
      if (!isJobApplicationStage(patch.stage)) {
        return { ok: false, error: "Invalid application stage.", status: 400 };
      }
      data.stage = patch.stage;
      if (patch.stage === "APPLIED" && !existing.appliedAt && patch.appliedAt === undefined) {
        data.appliedAt = new Date();
      }
    }
    if (patch.notes !== undefined) {
      if (patch.notes !== null && typeof patch.notes !== "string") {
        return { ok: false, error: "Notes must be a string.", status: 400 };
      }
      const notes = typeof patch.notes === "string" ? patch.notes.slice(0, 4000) : null;
      data.notes = notes && notes.trim() ? notes.trim() : null;
    }
    for (const key of ["deadline", "appliedAt"] as const) {
      const value = patch[key];
      if (value === undefined) continue;
      if (value === null) {
        data[key] = null;
        continue;
      }
      if (typeof value !== "string") return { ok: false, error: `${key} must be an ISO date string.`, status: 400 };
      const parsed = new Date(value);
      if (Number.isNaN(parsed.getTime())) {
        return { ok: false, error: `${key} must be a valid date.`, status: 400 };
      }
      data[key] = parsed;
    }

    await prisma.opportunityApplication.update({ where: { id: existing.id }, data });
    return { ok: true, id: existing.id };
  } catch (error) {
    if (isMissingSchemaError(error)) {
      return { ok: false, error: "Job matching requires a pending database migration.", status: 503 };
    }
    throw error;
  }
}

export async function deleteApplication(
  studentProfileId: string,
  applicationId: string,
): Promise<ApplicationWriteResult> {
  try {
    const existing = await prisma.opportunityApplication.findFirst({
      where: { id: applicationId, studentProfileId },
      select: { id: true },
    });
    if (!existing) return { ok: false, error: "Application not found.", status: 404 };
    await prisma.opportunityApplication.delete({ where: { id: existing.id } });
    return { ok: true, id: existing.id };
  } catch (error) {
    if (isMissingSchemaError(error)) {
      return { ok: false, error: "Job matching requires a pending database migration.", status: 503 };
    }
    throw error;
  }
}
