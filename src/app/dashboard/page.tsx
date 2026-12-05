"use client";

import { useCallback, useEffect, useState } from "react";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import Gauge from "@/components/ui/gauge";
import ScoreBar from "@/components/ui/score-bar";
import { getSession } from "@/lib/auth";
import { formatScore } from "@/lib/format-score";
import type { DashboardOverview, OverviewSection } from "@/lib/dashboard-overview-types";
import type { ReadinessProfile } from "@/lib/readiness";
import { StudentSummary, StudentAvatar } from "@/components/dashboard/overview/summary";
import { CareerSummary, SkillGapSummary } from "@/components/dashboard/overview/insights";
import { RoadmapWidget, ResumeWidget } from "@/components/dashboard/overview/progress";
import { AptitudeWidget, InterviewWidget } from "@/components/dashboard/overview/performance";
import { ProjectsWidget, IntegrationsWidget } from "@/components/dashboard/overview/evidence";
import { ActionsWidget, MentorWidget } from "@/components/dashboard/overview/activity";
import { SectionLabel, SectionTitle, ErrorState } from "@/components/dashboard/overview/section";

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        {[0, 1].map((i) => (
          <Panel key={i} className="animate-pulse rounded-2xl p-5">
            <div className="mb-5 h-3 w-28 rounded bg-white/10" />
            <div className="mb-2 h-6 w-40 rounded bg-white/10" />
            <div className="space-y-3">
              {[0, 1, 2, 3, 4].map((j) => (
                <div key={j} className="h-12 rounded-xl bg-white/5" />
              ))}
            </div>
          </Panel>
        ))}
      </div>
      <Panel className="animate-pulse rounded-2xl p-5">
        <div className="mb-5 h-3 w-32 rounded bg-white/10" />
        <div className="grid gap-6 md:grid-cols-[0.8fr_1.2fr]">
          <div className="h-40 rounded-xl bg-white/5" />
          <div className="space-y-3">
            {[0, 1, 2, 3].map((j) => (
              <div key={j} className="h-10 rounded-xl bg-white/5" />
            ))}
          </div>
        </div>
      </Panel>
      <div className="grid gap-6 lg:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <Panel key={i} className="animate-pulse rounded-2xl p-5">
            <div className="mb-5 h-3 w-28 rounded bg-white/10" />
            <div className="mb-2 h-6 w-44 rounded bg-white/10" />
            <div className="space-y-3">
              {[0, 1, 2].map((j) => (
                <div key={j} className="h-10 rounded-xl bg-white/5" />
              ))}
            </div>
          </Panel>
        ))}
      </div>
    </div>
  );
}

function ReadinessSection({ section, onRetry }: { section: OverviewSection<ReadinessProfile>; onRetry?: () => void }) {
  const readiness = section.data;
  const metrics = readiness?.metrics;
  return (
    <Panel className="rounded-2xl p-5">
      <div className="mb-5">
        <SectionLabel>Placement readiness</SectionLabel>
        <SectionTitle>Your current readiness</SectionTitle>
      </div>
      {section.status === "error" ? (
        <ErrorState onRetry={onRetry} />
      ) : !readiness ? (
        <p className="text-sm text-slate-400">Readiness could not be measured yet.</p>
      ) : (
        <>
          <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-2">
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-300">
              {readiness.category}
            </span>
            <span className="text-right text-xs text-slate-400">{readiness.coverage}% data coverage</span>
          </div>
          <div className="flex min-w-0 flex-col gap-6 xl:flex-row xl:items-center">
            <div className="min-w-0 flex-1">
              <Gauge value={readiness.overallScoreAvailable ? readiness.overallScore : null} />
              <p className="mt-2 text-center text-xs text-slate-400">
                {readiness.overallScoreAvailable
                  ? "Weighted score across measured preparation areas"
                  : "Not enough evidence for a score yet — complete assessments to unlock it"}
              </p>
            </div>
            <div className="grid min-w-0 w-full flex-1 grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
              {[
                ["Career", metrics?.career],
                ["Skills", metrics?.skills],
                ["Resume", metrics?.resume],
                ["Aptitude", metrics?.aptitude],
                ["Interview", metrics?.interview],
                ["Learning", metrics?.learning],
                ["Projects", metrics?.projects],
                ["GitHub", metrics?.github],
                ["LinkedIn", metrics?.linkedin],
              ].map(([label, metric]) => {
                const m = metric as { score: number; available: boolean; explanation?: string } | undefined;
                return (
                  <div key={label as string} className="min-w-0" title={m?.explanation}>
                    <ScoreBar label={label as string} value={m?.available ? m.score : null} accent="#4dd4df" />
                  </div>
                );
              })}
            </div>
          </div>
          {readiness.recommendations?.length ? (
            <ul className="mt-5 space-y-1.5 border-t border-white/10 pt-4">
              {readiness.recommendations.slice(0, 3).map((rec) => (
                <li key={rec.id} className="text-xs text-slate-400">
                  <span className="font-semibold text-slate-200">{rec.title}.</span> {rec.detail}
                </li>
              ))}
            </ul>
          ) : null}
          <p className="mt-4 text-[11px] text-slate-500">
            Readiness is a normalized weighted average of measured areas (career 12%, skills 18%, resume 12%, aptitude 12%, interview 12%, learning 12%, projects 8%, GitHub 7%, LinkedIn 7%). Areas without evidence are excluded rather than scored zero.
          </p>
        </>
      )}
    </Panel>
  );
}

export default function Dashboard() {
  const [userName, setUserName] = useState("Student");
  const [email, setEmail] = useState("");
  const [onboardingComplete, setOnboardingComplete] = useState(false);
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [fatalError, setFatalError] = useState(false);

  const fetchOverview = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard/overview", { cache: "no-store" });
      if (!res.ok) {
        setOverview(null);
        setFatalError(true);
        return;
      }
      setOverview((await res.json()) as DashboardOverview);
      setFatalError(false);
    } catch {
      setOverview(null);
      setFatalError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    getSession().then((session) => {
      if (session) {
        setUserName(session.name);
        setEmail(session.email ?? "");
        setOnboardingComplete(session.onboardingComplete ?? false);
      }
    }).catch(() => {
      console.warn("Dashboard session details are temporarily unavailable.");
    });
    void Promise.resolve().then(fetchOverview);
  }, [fetchOverview]);

  const retry = useCallback(() => {
    setLoading(true);
    setFatalError(false);
    void fetchOverview();
  }, [fetchOverview]);

  const firstName = userName.split(" ")[0] || "Student";
  const stats = overview?.stats.data;
  const headlineStats = stats
    ? [
        { label: "Readiness", value: stats.readinessScore == null ? "Not measured" : `${formatScore(stats.readinessScore)}%`, detail: `${stats.readinessCoverage}% coverage` },
        { label: "Aptitude avg", value: stats.aptitudeAverage == null ? "—" : `${formatScore(stats.aptitudeAverage)}%`, detail: `${stats.aptitudeAttempts} tests` },
        { label: "Interview avg", value: stats.interviewAverage == null ? "—" : `${formatScore(stats.interviewAverage)}%`, detail: `${stats.interviewsCompleted} completed` },
        { label: "Resume ATS", value: stats.resumeAtsScore == null ? "—" : `${formatScore(stats.resumeAtsScore)}%`, detail: "Latest analysis" },
      ]
    : [];

  return (
    <>
      <DashboardHeader
        title={`Welcome back, ${firstName}`}
        subtitle="Here's where your placement preparation stands."
      />

      {loading ? (
        <DashboardSkeleton />
      ) : fatalError || !overview ? (
        <Panel className="rounded-2xl p-6">
          <ErrorState onRetry={retry} />
        </Panel>
      ) : (
        <>
          {/* Welcome + readiness headline */}
          <div className="mb-6 grid gap-6 lg:grid-cols-[1fr_1.4fr] [&>*]:min-w-0">
            <div className="space-y-6">
              <Panel className="rounded-2xl p-5">
                <div className="flex items-center gap-3">
                  <StudentAvatar name={userName} />
                  <div className="min-w-0">
                    <div className="truncate text-lg font-bold text-white">{userName}</div>
                    <div className="truncate text-xs text-slate-400">{email}</div>
                  </div>
                </div>
              </Panel>
              <StudentSummary
                section={overview.profile}
                name={userName}
                email={email}
                onboardingComplete={onboardingComplete}
                onRetry={retry}
              />
            </div>
            <div className="space-y-6">
              <ReadinessSection section={overview.readiness} onRetry={retry} />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {headlineStats.map((s) => (
                  <div key={s.label} className="rounded-xl border border-white/10 bg-white/5 p-4">
                    <div className="text-xs text-slate-400">{s.label}</div>
                    <div className="mt-1 font-mono text-xl font-black text-white">{s.value}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">{s.detail}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Career + skill gaps */}
          <div className="mb-6 grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
            <CareerSummary section={overview.career} onRetry={retry} />
            <SkillGapSummary section={overview.skills} onRetry={retry} />
          </div>

          {/* Roadmap + resume */}
          <div className="mb-6 grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
            <RoadmapWidget section={overview.roadmap} onRetry={retry} />
            <ResumeWidget section={overview.resume} onRetry={retry} />
          </div>

          {/* Aptitude + interview */}
          <div className="mb-6 grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
            <AptitudeWidget section={overview.aptitude} onRetry={retry} />
            <InterviewWidget section={overview.interview} onRetry={retry} />
          </div>

          {/* Projects */}
          <div className="mb-6 grid gap-6 [&>*]:min-w-0">
            <ProjectsWidget section={overview.projects} onRetry={retry} />
          </div>

          {/* Integrations */}
          <IntegrationsWidget section={overview.integrations} onRetry={retry} />

          {/* Preparation actions + mentor */}
          <div className="mb-8 grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
            <ActionsWidget section={overview.actions} onRetry={retry} />
            <MentorWidget section={overview.mentor} onRetry={retry} />
          </div>

          {/* Quick navigation */}
          <Panel className="mb-8 rounded-2xl p-5">
            <SectionLabel>Explore</SectionLabel>
            <SectionTitle>All tools</SectionTitle>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {[
                ["Career fit", "/dashboard/career"],
                ["Skills", "/dashboard/skills"],
                ["Roadmap", "/dashboard/roadmap"],
                ["Resume", "/dashboard/resume"],
                ["Aptitude", "/dashboard/aptitude"],
                ["Interview", "/dashboard/interview"],
                ["Projects", "/dashboard/projects"],
                ["Career portfolio", "/dashboard/portfolio"],
                ["Mentor", "/dashboard/mentor"],
              ].map(([label, href]) => (
                <a
                  key={href}
                  href={href}
                  className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-center text-sm font-semibold text-slate-200 transition-colors hover:border-[#4dd4df]/40 hover:text-white"
                >
                  {label}
                </a>
              ))}
            </div>
          </Panel>
        </>
      )}
    </>
  );
}
