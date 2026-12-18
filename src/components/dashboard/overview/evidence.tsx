"use client";

import Link from "next/link";
import { FolderKanban } from "lucide-react";
import OverviewSectionPanel from "./section";
import type { DashboardProjectsData, OverviewSection } from "@/lib/dashboard-overview-types";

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

