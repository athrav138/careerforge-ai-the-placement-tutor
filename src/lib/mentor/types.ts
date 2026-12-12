export const MENTOR_ACTION_TYPES = [
  "ROADMAP_TASK",
  "PROJECT",
  "READINESS",
  "INTERVIEW",
  "RESUME",
  "APTITUDE",
  "SKILL_GAP",
  "PROFILE",
  "PORTFOLIO",
  "CAREER_FIT",
  "ACTION_CENTER",
] as const;

export type MentorActionType = (typeof MENTOR_ACTION_TYPES)[number];

export type MentorAction = {
  type: MentorActionType;
  id: string;
  label: string;
  href: string;
};

export type MentorSkillGapRow = {
  name: string;
  severity: string;
  priority: string;
  measuredScore: number | null;
  requiredScore: number | null;
  declared: boolean;
  assessed: boolean;
};

export type MentorSkillGapContext = {
  careerTitle: string | null;
  requiredSkillCount: number | null;
  coveragePercentage: number | null;
  highPriorityCount: number;
  topGaps: MentorSkillGapRow[];
  skillsNeedingAssessment: string[];
};

export type MentorProfileQualityContext = {
  overallScore: number;
  categories: { key: string; label: string; score: number }[];
  strengths: string[];
  topRecommendations: { title: string; detail: string; href: string }[];
  missingEvidence: string[];
};

export type MentorContext = {
  mentorTone: "SUPPORTIVE" | "DIRECT" | "DETAILED";
  career: { title: string | null; goal: string | null; matchPercentage: number | null; matchScoreBasis?: "evidence" | "declared-coverage" | null; missingSkills: string[] };
  resume: { atsScore: number | null; missingSkills: string[]; recommendations: string[] };
  aptitude: { latestScore: number | null; weakSkills: { name: string; accuracy: number; classification: string }[] };
  roadmap: {
    progress: number | null;
    totalTasks: number;
    completedTasks: number;
    priorityTasks: { title: string; priority: string; source: string }[];
  };
  projects: { recommended: string[]; completed: string[] };
  interview: { completedCount: number; averageScore: number | null; weakestDimension: string | null };
  readiness: { overallScore: number; weakSkillCount: number; recommendations: { title: string; detail: string }[] };
  skillGaps: MentorSkillGapContext | null;
  profileQuality: MentorProfileQualityContext | null;
  actionCandidates: MentorAction[];
};

export type MentorResponse = { message: string; actions: MentorAction[] };
