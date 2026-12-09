import type {
  DetailedResumeAnalysis,
  ResumeAnalysisMode,
  ResumeVersionComparison,
} from "@/lib/resume-analysis";

export type ResumePersistedAnalysis = {
  id: string;
  resumeId: string;
  atsScore: number;
  sectionScore: number | null;
  matchedSkills: string[];
  missingSkills: string[];
  detectedSkills: string[];
  keywords: string[];
  recommendations: string[];
  educationSummary: string | null;
  experienceSummary: string | null;
  projectSummary: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ResumeListItem = {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number | null;
  targetCareerId: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  hasExtractedText?: boolean;
  targetCareer?: {
    id: string;
    title: string;
    domain?: string | null;
  } | null;
  analysis?: ResumePersistedAnalysis | null;
};

export type CareerRoleOption = {
  id: string;
  title: string;
  domain: string;
};

export type CareerForgeResumeIntegrationData = {
  readiness: {
    overallScore: number;
    overallScoreAvailable: boolean;
    resumeDimensionWeight: number;
    resumeMetric: {
      score: number;
      available: boolean;
      explanation: string;
    };
  };
  careerFit: {
    profileTargetRoleId: string | null;
    profileTargetRoleTitle: string | null;
    latestCareerAnalysisMatch: number | null;
    careerAnalysisNote: string;
  };
  skillGap: {
    unassessedResumeSkills: string[];
    missingRoleSkills: string[];
    href: string;
  };
  roadmap: {
    hasRoadmapForTarget: boolean;
    roadmapTitle: string | null;
    canSyncMissingSkills: boolean;
    learningResources: Array<{ title: string; provider: string | null; url: string; type: string }>;
    href: string;
  };
  projects: {
    recommendedProjects: Array<{
      id: string;
      title: string;
      difficulty: string;
      domain: string;
      matchedMissingSkills: string[];
    }>;
    href: string;
  };
};

export type ResumeAnalysisPayload = {
  resume: ResumeListItem;
  persistedAnalysis: ResumePersistedAnalysis | null;
  detailedAnalysis: DetailedResumeAnalysis;
  integration: CareerForgeResumeIntegrationData;
  workspaceTextPreview: {
    text: string;
    truncated: boolean;
    note: string;
  } | null;
};

export type { DetailedResumeAnalysis, ResumeAnalysisMode, ResumeVersionComparison };
