"use client";

import { BriefcaseBusiness, CheckCircle2, GraduationCap, Mail } from "lucide-react";
import OverviewSectionPanel from "./section";
import StatCard from "@/components/dashboard/stat-card";
import { formatScore } from "@/lib/format-score";
import type {
  DashboardProfileData,
  DashboardStats,
  OverviewSection,
} from "@/lib/dashboard-overview-types";

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
      <div className="text-xs text-slate-400">{label}</div>
      <div className="font-semibold text-white">{value || "Not set"}</div>
    </div>
  );
}

export function StudentSummary({
  section,
  name,
  email,
  onboardingComplete,
  onRetry,
}: {
  section: OverviewSection<DashboardProfileData>;
  name: string;
  email: string;
  onboardingComplete: boolean;
  onRetry?: () => void;
}) {
  return (
    <OverviewSectionPanel
      section={section}
      label="Student profile"
      title={name}
      emptyTitle="Complete your profile"
      emptyBody="Add your education, target role, and skills so career recommendations and readiness scores stay accurate."
      emptyHref="/onboarding"
      emptyAction="Finish onboarding"
      onRetry={onRetry}
    >
      {(profile) => (
        <div className="space-y-3 text-sm">
          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3">
            <Mail size={16} className="shrink-0 text-[#4dd4df]" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-xs text-slate-400">Email</div>
              <div className="truncate font-semibold text-white">{email}</div>
            </div>
          </div>
          <InfoRow label="Education" value={[profile.degree, profile.branch].filter(Boolean).join(" · ") || "Not set"} />
          <InfoRow label="Institution" value={profile.college || "Not set"} />
          <InfoRow label="Year" value={profile.year ? `Class of ${profile.year}` : "Not set"} />
          <InfoRow label="CGPA" value={profile.cgpa || "Not set"} />
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3">
            <div>
              <div className="text-xs text-slate-400">Target role</div>
              <div className="font-semibold text-white">{profile.targetRole || profile.targetCareerTitle || "Not set"}</div>
            </div>
            <BriefcaseBusiness size={16} className="text-[#4dd4df]" aria-hidden="true" />
          </div>
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3">
            <div>
              <div className="text-xs text-slate-400">Profile completion</div>
              <div className="font-semibold text-white">{profile.profileCompletion}%</div>
            </div>
            <div className="h-2 w-24 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-[#4dd4df]" style={{ width: `${Math.min(100, profile.profileCompletion)}%` }} />
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3">
            <CheckCircle2 size={16} className={onboardingComplete ? "shrink-0 text-emerald-400" : "shrink-0 text-amber-400"} aria-hidden="true" />
            <div>
              <div className="text-xs text-slate-400">Status</div>
              <div className="font-semibold text-white">{onboardingComplete ? "Profile complete" : "Onboarding incomplete"}</div>
            </div>
          </div>
          {profile.updatedAt && (
            <p className="text-xs text-slate-500">Last updated {new Date(profile.updatedAt).toLocaleDateString()}</p>
          )}
        </div>
      )}
    </OverviewSectionPanel>
  );
}

const statDefs = [
  { key: "skillsAssessed", label: "Skills assessed", icon: GraduationCap, accent: "cyan" as const, format: (v: number) => String(v) },
  { key: "skillsStrong", label: "Skills strong", icon: CheckCircle2, accent: "success" as const, format: (v: number) => String(v) },
  { key: "skillsWeak", label: "Skills to improve", icon: GraduationCap, accent: "warning" as const, format: (v: number) => String(v) },
  { key: "aptitudeAttempts", label: "Aptitude tests", icon: GraduationCap, accent: "forge" as const, format: (v: number) => String(v) },
  { key: "interviewsCompleted", label: "Mock interviews", icon: GraduationCap, accent: "cyan" as const, format: (v: number) => String(v) },
  { key: "projectsCompleted", label: "Projects done", icon: CheckCircle2, accent: "success" as const, format: (v: number) => String(v) },
] as const;

export function PreparationStats({
  section,
  onRetry,
}: {
  section: OverviewSection<DashboardStats>;
  onRetry?: () => void;
}) {
  const stats = section.data;
  const avgCards = stats
    ? [
        { label: "Aptitude average", value: stats.aptitudeAverage == null ? "Not measured" : `${formatScore(stats.aptitudeAverage)}%`, detail: stats.aptitudeAccuracy == null ? "Complete an assessment" : `Accuracy ${formatScore(stats.aptitudeAccuracy)}%` },
        { label: "Interview average", value: stats.interviewAverage == null ? "Not measured" : `${formatScore(stats.interviewAverage)}%`, detail: `${stats.interviewsCompleted} completed` },
        { label: "Resume ATS", value: stats.resumeAtsScore == null ? "Not measured" : `${formatScore(stats.resumeAtsScore)}%`, detail: "Latest analyzed resume" },
        { label: "Roadmap progress", value: stats.roadmapProgress == null ? "Not measured" : `${stats.roadmapProgress}%`, detail: `${stats.roadmapTasksCompleted}/${stats.roadmapTasksTotal} tasks` },
      ]
    : [];
  return (
    <OverviewSectionPanel
      section={section}
      label="Preparation statistics"
      title="Your activity at a glance"
      emptyTitle="No activity yet"
      emptyBody="Statistics appear as you complete assessments, interviews, projects, and applications."
      onRetry={onRetry}
      className="mb-6"
    >
      {() => (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {statDefs.map((def) => (
              <StatCard
                key={def.key}
                label={def.label}
                value={stats ? def.format(stats[def.key] as number) : "—"}
                detail=""
                icon={def.icon}
                accent={def.accent}
              />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {avgCards.map((card) => (
              <div key={card.label} className="rounded-xl border border-white/10 bg-white/5 p-4">
                <div className="text-xs font-medium text-slate-400">{card.label}</div>
                <div className="mt-1 text-2xl font-black font-mono text-white">{card.value}</div>
                <div className="mt-1 text-xs text-slate-500">{card.detail}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </OverviewSectionPanel>
  );
}

export function StudentAvatar({ name }: { name: string }) {
  const initials = name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase() || "ST";
  return (
    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#4dd4df]/30 bg-[#4dd4df]/10 text-sm font-bold text-[#4dd4df]" aria-hidden="true">
      {initials}
    </div>
  );
}

