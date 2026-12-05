"use client";

import Link from "next/link";
import { ArrowRight, Briefcase, Code2, FolderKanban } from "lucide-react";
import OverviewSectionPanel from "./section";
import type { DashboardIntegrationsData, DashboardProjectsData, OverviewSection } from "@/lib/dashboard-overview-types";

const PROJECT_STATUS_STYLES: Record<string, string> = {
  COMPLETED: "text-emerald-300",
  IN_PROGRESS: "text-amber-300",
  RECOMMENDED: "text-sky-300",
};

export function ProjectsWidget({ section, onRetry }: { section: OverviewSection<DashboardProjectsData>; onRetry?: () => void }) {
  return (
    <OverviewSectionPanel
      section={section}
      label="Project progress"
      title="Recommended projects"
      emptyTitle="No project recommendations"
      emptyBody="Generate project recommendations to build portfolio evidence for your target role."
      emptyHref="/dashboard/projects"
      emptyAction="View projects"
      onRetry={onRetry}
    >
      {(data) => (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3 text-center">
            {[
              { label: "Recommended", value: data.recommended },
              { label: "In progress", value: data.inProgress },
              { label: "Completed", value: data.completed },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className="font-mono text-2xl font-black text-white">{item.value}</div>
                <div className="text-xs text-slate-400">{item.label}</div>
              </div>
            ))}
          </div>
          {data.recent.length > 0 && <ul className="space-y-1.5">
            {data.recent.slice(0, 4).map((project, index) => (
              <li key={`${project.title}-${index}`} className="flex items-center justify-between gap-3 text-xs">
                <span className="truncate text-slate-200">{project.title}</span>
                <span className={`shrink-0 font-semibold ${PROJECT_STATUS_STYLES[project.status] ?? "text-slate-400"}`}>{project.status.replaceAll("_", " ")}</span>
              </li>
            ))}
          </ul>}
          <Link href="/dashboard/projects" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#79d8e3] hover:text-white">
            <FolderKanban size={14} aria-hidden="true" /> Manage projects
          </Link>
        </div>
      )}
    </OverviewSectionPanel>
  );
}

function IntegrationCard({
  icon, name, connected, detail, href, action,
}: { icon: React.ReactNode; name: string; connected: boolean; detail: string; href: string; action: string }) {
  return (
    <div className={`rounded-xl border p-4 ${connected ? "border-emerald-500/30 bg-emerald-500/[0.07]" : "border-white/10 bg-white/5"}`}>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2.5">{icon}<span className="font-bold text-white">{name}</span></div>
        <span className={`text-xs font-semibold ${connected ? "text-emerald-400" : "text-slate-500"}`}>{connected ? "Connected" : "Not connected"}</span>
      </div>
      <p className="mb-3 text-xs leading-5 text-slate-400">{detail}</p>
      <Link href={href} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#79d8e3] hover:text-white">{action}<ArrowRight size={12} aria-hidden="true" /></Link>
    </div>
  );
}

export function IntegrationsWidget({ section, onRetry }: { section: OverviewSection<DashboardIntegrationsData>; onRetry?: () => void }) {
  return (
    <OverviewSectionPanel
      section={section}
      label="Professional evidence"
      title="GitHub & LinkedIn"
      emptyTitle="No integrations connected"
      emptyBody="Connect GitHub or import your LinkedIn profile to add professional evidence to your readiness score."
      onRetry={onRetry}
      className="mb-6"
    >
      {(data) => <div className="grid gap-4 sm:grid-cols-2">
        <IntegrationCard
          icon={<Code2 size={20} className={data.github?.connected ? "text-emerald-400" : "text-slate-400"} aria-hidden="true" />}
          name="GitHub" connected={Boolean(data.github?.connected)}
          detail={data.github?.connected
            ? `@${data.github.username} · ${data.github.repositoryCount} repositories · ${data.github.skillEvidenceCount} skill signals${data.github.lastSyncedAt ? ` · synced ${new Date(data.github.lastSyncedAt).toLocaleDateString()}` : ""}`
            : "Connect GitHub to verify projects, repositories, and technical skills."}
          href="/dashboard/github" action={data.github?.connected ? "View details" : "Connect"}
        />
        <IntegrationCard
          icon={<Briefcase size={20} className={data.linkedin?.connected ? "text-emerald-400" : "text-slate-400"} aria-hidden="true" />}
          name="LinkedIn" connected={Boolean(data.linkedin?.connected)}
          detail={data.linkedin?.connected
            ? `${data.linkedin.name ?? "Profile"}${data.linkedin.headline ? ` · ${data.linkedin.headline}` : ""} · ${data.linkedin.skillCount} skills · ${data.linkedin.experienceCount} roles${data.linkedin.lastSyncedAt ? ` · synced ${new Date(data.linkedin.lastSyncedAt).toLocaleDateString()}` : ""}`
            : "Import your LinkedIn profile to validate experience, skills, and endorsements."}
          href="/dashboard/linkedin" action={data.linkedin?.connected ? "View details" : "Import"}
        />
      </div>}
    </OverviewSectionPanel>
  );
}
