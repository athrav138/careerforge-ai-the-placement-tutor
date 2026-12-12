"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import type {
  DashboardAptitudeData,
  DashboardCareerData,
  DashboardInterviewData,
  DashboardMentorData,
  DashboardOverview,
  DashboardProfileData,
  DashboardProjectsData,
  DashboardResumeData,
  DashboardRoadmapData,
  DashboardSkillData,
  OverviewSection,
} from "@/lib/dashboard-overview-types";
import type { ReadinessProfile } from "@/lib/readiness";
import { StudentSummary, StudentAvatar, PreparationStats } from "@/components/dashboard/overview/summary";
import { CareerSummary, SkillGapSummary } from "@/components/dashboard/overview/insights";
import { RoadmapWidget, ResumeWidget } from "@/components/dashboard/overview/progress";
import { AptitudeWidget, InterviewWidget } from "@/components/dashboard/overview/performance";
import { ProjectsWidget, IntegrationsWidget } from "@/components/dashboard/overview/evidence";
import { ActionsWidget, MentorWidget } from "@/components/dashboard/overview/activity";
import { SectionLabel, SectionTitle } from "@/components/dashboard/overview/section";
import Panel from "@/components/ui/panel";

/**
 * UI FIXTURE — renders dashboard widgets with synthetic data for responsive
 * and component-level UI testing only. This is NOT authenticated end-to-end
 * verification and contains no real student records.
 */
const ready = <T,>(data: T): OverviewSection<T> => ({ status: "ready", data });
const empty = <T,>(): OverviewSection<T> => ({ status: "empty", data: null });

const profile: DashboardProfileData = {
  college: "Demo Institute of Technology",
  degree: "B.Tech",
  branch: "Computer Science",
  year: "2026",
  cgpa: "8.4",
  targetRole: "Software Engineer",
  targetCareerTitle: "Software Engineer",
  profileCompletion: 82,
  updatedAt: "2026-09-10T10:00:00.000Z",
};

const readiness: ReadinessProfile = {
  overallScore: 61,
  overallScoreAvailable: true,
  coverage: 64,
  category: "Developing",
  weakSkillCount: 3,
  weakSkillCountAvailable: true,
  computedAt: "2026-09-15T12:00:00.000Z",
  metrics: {
    career: { score: 78, available: true, explanation: "Saved career analysis." },
    skills: { score: 55, available: true, explanation: "3 skills assessed." },
    resume: { score: 70, available: true, explanation: "Latest resume analysis." },
    aptitude: { score: 62, available: true, explanation: "2 assessments completed." },
    interview: { score: 48, available: true, explanation: "1 interview completed." },
    learning: { score: 40, available: true, explanation: "Roadmap in progress." },
    projects: { score: 35, available: true, explanation: "1 project completed." },
    github: { score: 0, available: false, explanation: "GitHub not connected." },
    linkedin: { score: 0, available: false, explanation: "LinkedIn not imported." },
  },
  recommendations: [
    { id: "r1", title: "Practice mock interviews", detail: "Complete one more interview to raise confidence scores.", href: "/dashboard/interview" },
    { id: "r2", title: "Connect GitHub", detail: "GitHub evidence is missing from your readiness score.", href: "/dashboard/github" },
  ],
} as ReadinessProfile;

const career: DashboardCareerData = {
  analysis: {
    role: "Software Engineer",
    matchPercentage: 74,
    matchedSkills: ["JavaScript", "React", "SQL", "Git"],
    missingSkills: ["Docker", "Kubernetes", "AWS", "System Design"],
    recommendations: ["Add a deployed project", "Practice system design basics"],
    analyzedAt: "2026-09-01T09:00:00.000Z",
  },
  topGaps: [
    { skill: "Docker", gapLevel: "CRITICAL", priority: "CRITICAL" },
    { skill: "System Design", gapLevel: "HIGH", priority: "HIGH" },
    { skill: "AWS", gapLevel: "MEDIUM", priority: "MEDIUM" },
  ],
  roleRecommendations: [
    { roleId: "fixture-frontend-engineer", role: "Frontend Engineer", matchScore: 81, explanation: "Strong UI skills match.", supportedSkills: ["React"], declaredUnverifiedSkills: ["CSS"], missingSkills: ["TypeScript"], assessmentEvidence: [], portfolioEvidence: ["React"], resumeEvidence: [], nextActions: [{ skill: "TypeScript", action: "Learn TypeScript", href: "/dashboard/roadmap" }] },
    { roleId: "fixture-backend-engineer", role: "Backend Engineer", matchScore: 63, explanation: "Needs more server-side evidence.", supportedSkills: [], declaredUnverifiedSkills: ["Node.js"], missingSkills: ["PostgreSQL"], assessmentEvidence: [], portfolioEvidence: [], resumeEvidence: [], nextActions: [{ skill: "PostgreSQL", action: "Learn PostgreSQL", href: "/dashboard/roadmap" }] },
  ],
};

const skills: DashboardSkillData = {
  performances: [
    { skill: "JavaScript", accuracy: 88, classification: "STRONG", priority: "LOW", lastAssessedAt: "2026-09-12T10:00:00.000Z" },
    { skill: "SQL", accuracy: 74, classification: "AVERAGE", priority: "MEDIUM", lastAssessedAt: "2026-09-12T10:00:00.000Z" },
    { skill: "Docker", accuracy: 31, classification: "CRITICAL", priority: "CRITICAL", lastAssessedAt: "2026-09-12T10:00:00.000Z" },
    { skill: "System Design", accuracy: 42, classification: "WEAK", priority: "HIGH", lastAssessedAt: "2026-09-11T10:00:00.000Z" },
    { skill: "AWS", accuracy: 55, classification: "DEVELOPING", priority: "MEDIUM", lastAssessedAt: "2026-09-11T10:00:00.000Z" },
  ],
  strongCount: 2,
  averageCount: 1,
  weakCount: 2,
};

const roadmap: DashboardRoadmapData = {
  title: "Software Engineer — 12 week plan",
  status: "IN_PROGRESS",
  progress: 38,
  targetDate: "2026-12-01T00:00:00.000Z",
  totalTasks: 13,
  completedTasks: 5,
  inProgressTasks: 2,
  notStartedTasks: 6,
  phases: [
    { category: "FOUNDATION", total: 4, completed: 3 },
    { category: "PRACTICE", total: 5, completed: 2 },
    { category: "PROJECTS", total: 4, completed: 0 },
  ],
  nextTask: { title: "Build a REST API with authentication", status: "IN_PROGRESS", priority: "HIGH", estimatedMinutes: 90 },
};

const resume: DashboardResumeData = {
  fileName: " Atharva_Resume_Final_v2.pdf ",
  status: "ANALYZED",
  uploadedAt: "2026-09-05T11:00:00.000Z",
  analysis: {
    atsScore: 71,
    sectionScore: 64,
    matchedSkills: ["JavaScript", "React", "SQL", "Git", "Node.js"],
    missingSkills: ["Docker", "AWS", "Testing"],
    recommendations: ["Add a projects section with links", "Quantify impact bullets"],
    analyzedAt: "2026-09-05T11:05:00.000Z",
  },
};

const aptitude: DashboardAptitudeData = {
  attemptsCompleted: 4,
  latestScore: 68,
  latestAt: "2026-09-14T15:00:00.000Z",
  averageScore: 61,
  accuracy: 72,
  strongestCategory: "QUANTITATIVE",
  weakestCategory: "VERBAL",
  recent: [
    { title: "Logical Reasoning Sprint", percentage: 68, completedAt: "2026-09-14T15:00:00.000Z" },
    { title: "Quantitative Basics", percentage: 74, completedAt: "2026-09-10T15:00:00.000Z" },
  ],
};

const interview: DashboardInterviewData = {
  completedCount: 2,
  averageScore: 58,
  averageTechnical: 62,
  averageCommunication: 51,
  latest: { type: "TECHNICAL", score: 64, completedAt: "2026-09-13T16:00:00.000Z" },
  improvements: ["Structure answers with STAR format", "Ask clarifying questions before coding"],
};

const projects: DashboardProjectsData = {
  recommended: 3,
  inProgress: 1,
  completed: 2,
  recent: [
    { title: "E-commerce REST API", status: "COMPLETED", relevanceScore: 91, completedAt: "2026-08-28T00:00:00.000Z" },
    { title: "Portfolio website with blog", status: "IN_PROGRESS", relevanceScore: 84, completedAt: null },
    { title: "Task tracker with auth", status: "RECOMMENDED", relevanceScore: 77, completedAt: null },
  ],
};

const actionsData = {
  items: [
    { id: "a1", title: "Upload your resume", description: "A resume unlocks ATS scoring and keyword analysis.", category: "RESUME", priority: "HIGH", actionUrl: "/dashboard/resume", estimatedMinutes: 10, completed: false },
    { id: "a2", title: "Practice one mock interview", description: "Raise your interview readiness dimension.", category: "INTERVIEW", priority: "MEDIUM", actionUrl: "/dashboard/interview", estimatedMinutes: 20, completed: false },
    { id: "a3", title: "Finish roadmap task: REST API", description: "Complete the in-progress roadmap task.", category: "LEARNING", priority: "HIGH", actionUrl: "/dashboard/roadmap", estimatedMinutes: 90, completed: false },
    { id: "a4", title: "Connect GitHub", description: "Add repository evidence to your profile.", category: "INTEGRATION", priority: "LOW", actionUrl: "/dashboard/github", estimatedMinutes: 5, completed: true },
  ],
  pendingCount: 3,
  completedCount: 1,
};

const mentor: DashboardMentorData = {
  conversationCount: 2,
  lastInteractionAt: "2026-09-11T18:30:00.000Z",
  suggestedTopics: ["System design basics", "STAR interview answers", "Docker for beginners"],
};

const integrations = {
  github: {
    connected: true,
    username: "demo-student",
    isActive: true,
    repositoryCount: 8,
    skillEvidenceCount: 12,
    lastSyncedAt: "2026-09-14T08:00:00.000Z",
  },
  linkedin: null,
};

const overview: DashboardOverview = {
  generatedAt: "2026-09-15T12:00:00.000Z",
  student: { name: "Demo Student", email: "demo@example.com", onboardingComplete: true },
  profile: ready(profile),
  readiness: ready(readiness),
  stats: ready({
    skillsAssessed: 5, skillsStrong: 2, skillsAverage: 1, skillsWeak: 2,
    aptitudeAttempts: 4, aptitudeAverage: 61, aptitudeAccuracy: 72,
    interviewsCompleted: 2, interviewAverage: 58,
    projectsRecommended: 3, projectsInProgress: 1, projectsCompleted: 2,
    resumeAtsScore: 71, roadmapProgress: 38, roadmapTasksTotal: 13, roadmapTasksCompleted: 5,
    readinessScore: 61, readinessCoverage: 64, readinessCategory: "Developing",
  }),
  career: ready(career),
  skills: ready(skills),
  roadmap: ready(roadmap),
  resume: ready(resume),
  aptitude: ready(aptitude),
  interview: ready(interview),
  projects: ready(projects),
  actions: ready(actionsData),
  mentor: ready(mentor),
  integrations: ready(integrations),
};

/** Second fixture exercising empty + error section states. */
const emptyOverview: DashboardOverview = {
  ...overview,
  profile: empty(),
  career: empty(),
  skills: empty(),
  roadmap: empty(),
  resume: empty(),
  aptitude: empty(),
  interview: empty(),
  projects: empty(),
  actions: empty(),
  mentor: empty(),
  integrations: { status: "ready", data: { github: null, linkedin: null } },
  readiness: ready({ ...readiness, overallScoreAvailable: false, overallScore: 0, coverage: 12, category: "Not measured" }),
  stats: empty(),
};

function FixtureBody() {
  const params = useSearchParams();
  const mode = params.get("state") === "empty" ? "empty" : "full";
  const data = mode === "empty" ? emptyOverview : overview;
  const noop = () => {};

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8">
      <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm font-semibold text-amber-200">
        UI FIXTURE — synthetic demo data for responsive/component testing only. Not a real student, not authenticated verification.
      </div>
      <header>
        <SectionLabel>Dashboard fixture</SectionLabel>
        <SectionTitle>Module 1 overview — {mode} state</SectionTitle>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr] [&>*]:min-w-0">
        <div className="space-y-6">
          <Panel className="rounded-2xl p-5">
            <div className="flex items-center gap-3">
              <StudentAvatar name="Demo Student" />
              <div>
                <div className="text-lg font-bold text-white">Demo Student</div>
                <div className="text-xs text-slate-400">demo@example.com</div>
              </div>
            </div>
          </Panel>
          <StudentSummary section={data.profile} name="Demo Student" email="demo@example.com" onboardingComplete onRetry={noop} />
          <PreparationStats section={data.stats} onRetry={noop} />
        </div>
        <ReadinessFixture section={data.readiness} onRetry={noop} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <CareerSummary section={data.career} onRetry={noop} />
        <SkillGapSummary section={data.skills} onRetry={noop} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <RoadmapWidget section={data.roadmap} onRetry={noop} />
        <ResumeWidget section={data.resume} onRetry={noop} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <AptitudeWidget section={data.aptitude} onRetry={noop} />
        <InterviewWidget section={data.interview} onRetry={noop} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <ProjectsWidget section={data.projects} onRetry={noop} />
      </div>
      <IntegrationsWidget section={data.integrations} onRetry={noop} />
      <div className="grid gap-6 lg:grid-cols-3 [&>*]:min-w-0">
        <ActionsWidget section={data.actions} onRetry={noop} />
        <MentorWidget section={data.mentor} onRetry={noop} />
      </div>
    </main>
  );
}

export default function DashboardFixturePage() {
  return (
    <Suspense fallback={<main className="p-8 text-slate-300">Loading fixture…</main>}>
      <FixtureBody />
    </Suspense>
  );
}

function ReadinessFixture({ section, onRetry }: { section: OverviewSection<ReadinessProfile>; onRetry: () => void }) {
  const r = section.data;
  return (
    <Panel className="rounded-2xl p-5">
      <SectionLabel>Placement readiness</SectionLabel>
      <SectionTitle>Fixture readiness</SectionTitle>
      {r ? (
        <p className="text-sm text-slate-300">
          Score {r.overallScoreAvailable ? `${r.overallScore}%` : "not measured"} · coverage {r.coverage}% · {r.category}
        </p>
      ) : (
        <p className="text-sm text-slate-400">No readiness data.</p>
      )}
      <button type="button" onClick={onRetry} className="mt-3 text-xs text-[#79d8e3]">Retry (fixture noop)</button>
    </Panel>
  );
}

