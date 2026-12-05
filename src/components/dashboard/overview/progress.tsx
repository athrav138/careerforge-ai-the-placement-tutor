"use client";

import Link from "next/link";
import { ArrowRight, FileText, Map } from "lucide-react";
import OverviewSectionPanel from "./section";
import ScoreBar from "@/components/ui/score-bar";
import { formatScore } from "@/lib/format-score";
import type {
  DashboardResumeData,
  DashboardRoadmapData,
  OverviewSection,
} from "@/lib/dashboard-overview-types";

const STATUS_STYLES: Record<string, string> = {
  COMPLETED: "text-emerald-300",
  IN_PROGRESS: "text-amber-300",
  NOT_STARTED: "text-slate-400",
};

export function RoadmapWidget({ section, onRetry }: { section: OverviewSection<DashboardRoadmapData>; onRetry?: () => void }) {
  return (
    <OverviewSectionPanel
      section={section}
      label="Learning roadmap"
      title="Roadmap progress"
      emptyTitle="No roadmap yet"
      emptyBody="Generate a learning roadmap after running a career analysis to track tasks toward your target role."
      emptyHref="/dashboard/roadmap"
      emptyAction="Open roadmap"
      onRetry={onRetry}
    >
      {(data) => (
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-white">{data.title}</div>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
                <span>{data.totalTasks} tasks</span>
                <span className="text-emerald-300">{data.completedTasks} done</span>
                <span className="text-amber-300">{data.inProgressTasks} in progress</span>
                <span>{data.notStartedTasks} pending</span>
              </div>
            </div>
            <span className={`text-sm font-bold ${STATUS_STYLES[data.status] ?? "text-slate-300"}`}>{data.status.replaceAll("_", " ")}</span>
          </div>
          <ScoreBar label="Completion" value={data.progress} accent="#4dd4df" />
          {data.phases.length > 0 && (
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Phases</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {data.phases.map((phase) => (
                  <div key={phase.category} className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-center">
                    <div className="text-sm font-bold text-white">{phase.category}</div>
                    <div className="text-[11px] text-slate-400">{phase.completed}/{phase.total} done</div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {data.nextTask && (
            <div className="rounded-xl border border-[#4dd4df]/20 bg-[#4dd4df]/[0.06] p-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-[#79d8e3]">Next task</div>
              <div className="mt-1 text-sm font-semibold text-white">{data.nextTask.title}</div>
              <div className="mt-0.5 text-xs text-slate-400">
                {data.nextTask.priority} priority{data.nextTask.estimatedMinutes ? ` · ~${data.nextTask.estimatedMinutes} min` : ""}
              </div>
            </div>
          )}
          {data.targetDate && <p className="text-xs text-slate-500">Target completion {new Date(data.targetDate).toLocaleDateString()}</p>}
          <Link href="/dashboard/roadmap" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#79d8e3] hover:text-white">
            <Map size={14} aria-hidden="true" /> Open roadmap
          </Link>
        </div>
      )}
    </OverviewSectionPanel>
  );
}

export function ResumeWidget({ section, onRetry }: { section: OverviewSection<DashboardResumeData>; onRetry?: () => void }) {
  return (
    <OverviewSectionPanel
      section={section}
      label="Resume health"
      title="Resume analysis"
      emptyTitle="No resume uploaded"
      emptyBody="Upload a PDF or DOCX resume to get an ATS score, keyword coverage, and improvement suggestions."
      emptyHref="/dashboard/resume"
      emptyAction="Upload resume"
      onRetry={onRetry}
    >
      {(data) => (
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <FileText size={15} className="shrink-0 text-[#79d8e3]" aria-hidden="true" />
                <span className="truncate">{data.fileName}</span>
              </div>
              <div className="mt-1 text-xs text-slate-400">Uploaded {new Date(data.uploadedAt).toLocaleDateString()} · status {data.status}</div>
            </div>
            {data.analysis && (
              <div className="text-right">
                <div className="text-2xl font-black font-mono text-white">{formatScore(data.analysis.atsScore)}%</div>
                <div className="text-[11px] text-slate-400">ATS score</div>
              </div>
            )}
          </div>
          {data.analysis ? (
            <div className="space-y-3">
              <ScoreBar label="Section coverage" value={data.analysis.sectionScore} accent="#3b82f6" />
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
                  <div className="text-slate-400">Matched skills</div>
                  <div className="font-bold text-emerald-300">{data.analysis.matchedSkills.length}</div>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/5 p-2.5">
                  <div className="text-slate-400">Missing skills</div>
                  <div className="font-bold text-amber-300">{data.analysis.missingSkills.length}</div>
                </div>
              </div>
              {data.analysis.missingSkills.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {data.analysis.missingSkills.slice(0, 4).map((skill) => (
                    <span key={skill} className="rounded-full border border-amber-400/25 bg-amber-400/10 px-2 py-0.5 text-[11px] text-amber-200">{skill}</span>
                  ))}
                </div>
              )}
              {data.analysis.recommendations.length > 0 && (
                <ul className="space-y-1 text-xs text-slate-300">
                  {data.analysis.recommendations.slice(0, 3).map((rec) => (
                    <li key={rec} className="flex gap-2"><span className="text-[#79d8e3]">•</span>{rec}</li>
                  ))}
                </ul>
              )}
              <p className="text-[11px] text-slate-500">Analyzed {new Date(data.analysis.analyzedAt).toLocaleDateString()}</p>
            </div>
          ) : (
            <p className="text-sm text-slate-400">This resume has not been analyzed yet.</p>
          )}
          <Link href="/dashboard/resume" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#79d8e3] hover:text-white">
            Open resume tools <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      )}
    </OverviewSectionPanel>
  );
}
