"use client";

import Link from "next/link";
import { ArrowRight, LineChart, Mic } from "lucide-react";
import OverviewSectionPanel from "./section";
import { formatScore } from "@/lib/format-score";
import type {
  DashboardAptitudeData,
  DashboardInterviewData,
  OverviewSection,
} from "@/lib/dashboard-overview-types";

function MiniStat({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-3">
      <div className="text-xs text-slate-400">{label}</div>
      <div className="mt-0.5 text-xl font-black font-mono text-white">{value}</div>
      {detail && <div className="mt-0.5 text-[11px] text-slate-500">{detail}</div>}
    </div>
  );
}

export function AptitudeWidget({ section, onRetry }: { section: OverviewSection<DashboardAptitudeData>; onRetry?: () => void }) {
  return (
    <OverviewSectionPanel
      section={section}
      label="Aptitude performance"
      title="Assessment results"
      emptyTitle="No assessments completed"
      emptyBody="Complete aptitude assessments to track scores, accuracy, and category strengths."
      emptyHref="/dashboard/aptitude"
      emptyAction="Start practicing"
      onRetry={onRetry}
    >
      {(data) => (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MiniStat label="Tests" value={String(data.attemptsCompleted)} />
            <MiniStat label="Latest" value={data.latestScore == null ? "—" : `${formatScore(data.latestScore)}%`} />
            <MiniStat label="Average" value={data.averageScore == null ? "—" : `${formatScore(data.averageScore)}%`} />
            <MiniStat label="Accuracy" value={data.accuracy == null ? "—" : `${data.accuracy}%`} />
          </div>
          {(data.strongestCategory || data.weakestCategory) && (
            <div className="grid grid-cols-2 gap-3 text-xs">
              {data.strongestCategory && (
                <div className="rounded-lg border border-emerald-400/20 bg-emerald-400/[0.06] p-2.5">
                  <div className="text-slate-400">Strongest category</div>
                  <div className="font-bold text-emerald-300">{data.strongestCategory.replaceAll("_", " ")}</div>
                </div>
              )}
              {data.weakestCategory && data.weakestCategory !== data.strongestCategory && (
                <div className="rounded-lg border border-red-500/20 bg-red-500/[0.06] p-2.5">
                  <div className="text-slate-400">Weakest category</div>
                  <div className="font-bold text-red-300">{data.weakestCategory.replaceAll("_", " ")}</div>
                </div>
              )}
            </div>
          )}
          {data.recent.length > 0 && (
            <ul className="space-y-1.5">
              {data.recent.slice(0, 3).map((item, i) => (
                <li key={i} className="flex items-center justify-between text-xs text-slate-300">
                  <span className="truncate">{item.title}</span>
                  <span className="font-mono text-slate-400">{formatScore(item.percentage)}%</span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/dashboard/aptitude" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#79d8e3] hover:text-white">
            <LineChart size={14} aria-hidden="true" /> Practice more
          </Link>
        </div>
      )}
    </OverviewSectionPanel>
  );
}

export function InterviewWidget({ section, onRetry }: { section: OverviewSection<DashboardInterviewData>; onRetry?: () => void }) {
  return (
    <OverviewSectionPanel
      section={section}
      label="Interview performance"
      title="Mock interview results"
      emptyTitle="No interviews completed"
      emptyBody="Complete mock interviews to see evaluation scores and improvement suggestions."
      emptyHref="/dashboard/interview"
      emptyAction="Start an interview"
      onRetry={onRetry}
    >
      {(data) => (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MiniStat label="Completed" value={String(data.completedCount)} />
            <MiniStat label="Average" value={data.averageScore == null ? "—" : `${formatScore(data.averageScore)}%`} />
            <MiniStat label="Technical" value={data.averageTechnical == null ? "—" : `${formatScore(data.averageTechnical)}%`} />
            <MiniStat label="Communication" value={data.averageCommunication == null ? "—" : `${formatScore(data.averageCommunication)}%`} />
          </div>
          {data.latest && (
            <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-slate-300">
              Latest: <span className="font-semibold text-white">{data.latest.type}</span> · {formatScore(data.latest.score)}%
              {data.latest.completedAt && <span className="text-slate-500"> · {new Date(data.latest.completedAt).toLocaleDateString()}</span>}
            </div>
          )}
          {data.improvements.length > 0 && (
            <div>
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">Improvement tips</div>
              <ul className="space-y-1 text-xs text-slate-300">
                {data.improvements.map((tip, i) => (
                  <li key={i} className="flex gap-2"><span className="text-[#79d8e3]">•</span>{tip}</li>
                ))}
              </ul>
            </div>
          )}
          <Link href="/dashboard/interview" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#79d8e3] hover:text-white">
            <Mic size={14} aria-hidden="true" /> Practice interviews
          </Link>
        </div>
      )}
    </OverviewSectionPanel>
  );
}
