// Client-safe view types for the Job Matching module (mirrors API payloads).

export type OpportunityListItemView = {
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
  applicationStage: string | null;
  isExpired: boolean;
};

export type OpportunityListResponse = {
  schemaReady: boolean;
  items: OpportunityListItemView[];
  total: number;
};

export type JobMatchBreakdownView = {
  matchPercentage: number | null;
  matchedRequired: string[];
  missingRequired: string[];
  matchedPreferred: string[];
  missingPreferred: string[];
  evidenceBacked: string[];
  evidenceProvenance: { skill: string; sources: string[] }[];
  declaredUnverified: string[];
  educationCompatible: boolean | null;
  experienceCompatible: boolean | null;
  eligibilityNotes: string[];
  improvements: string[];
};

export type OpportunityDetailView = {
  schemaReady: boolean;
  listing: {
    id: string;
    source: string;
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
    publishedAt: string | null;
    expiresAt: string | null;
    lastVerifiedAt: string | null;
    status: string;
    createdAt: string;
  } | null;
  match: JobMatchBreakdownView | null;
  application: {
    id: string;
    stage: string;
    appliedAt: string | null;
    deadline: string | null;
    notes: string | null;
    createdAt: string;
  } | null;
  targetRole: string | null;
};

export type ApplicationListItemView = {
  id: string;
  stage: string;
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

export type ApplicationListResponse = {
  schemaReady: boolean;
  items: ApplicationListItemView[];
};

export const JOB_STAGES = [
  "SAVED",
  "INTERESTED",
  "PREPARING",
  "APPLIED",
  "ASSESSMENT",
  "INTERVIEW",
  "OFFER",
  "REJECTED",
  "WITHDRAWN",
] as const;
