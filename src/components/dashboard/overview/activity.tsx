"use client";

import Link from "next/link";
import { ArrowRight, Bot, CheckCircle2, Circle } from "lucide-react";
import OverviewSectionPanel from "./section";
import type {
  DashboardActionsData,
  DashboardMentorData,
  OverviewSection,
} from "@/lib/dashboard-overview-types";

const PRIORITY_STYLES: Record<string, string> = {
  CRITICAL: "border-red-500/30 bg-red-500/10 text-red-300",
  HIGH: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  MEDIUM: "border-sky-400/30 bg-sky-400/10 text-sky-200",
  LOW: "border-white/15 bg-white/5 text-slate-300",
};

export function ActionsWidget({ section, onRetry }: { section: OverviewSection<DashboardActionsData>; onRetry?: () => void }) {
  return (
    <OverviewSectionPanel
      section={section}
      label="Career Action Center"
      title="Next best actions"
      emptyTitle="You're all caught up"
      emptyBody="No pending actions right now. New actions appear as your profile, readiness, and progress change."
      onRetry={onRetry}
      className="mb-6"
    >
      {(data) => (
        <div className="space-y-3">
          {data.items.slice(0, 5).map((action) => (
            <div key={action.id} className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
              {action.completed ? (
                <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-400" aria-hidden="true" />
              ) : (
                <Circle size={18} className="mt-0.5 shrink-0 text-slate-500" aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${PRIORITY_STYLES[action.priority] ?? PRIORITY_STYLES.LOW}`}>
                    {action.priority}
                  </span>
                  <span className="text-[11px] text-slate-500">{action.category}</span>
                </div>
                <div className="mt-1 text-sm font-semibold text-white">{action.title}</div>
                <p className="mt-0.5 text-xs leading-5 text-slate-400">{action.description}</p>
                {action.actionUrl && (
                  <Link href={action.actionUrl} className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[#79d8e3] hover:text-white">
                    {action.completed ? "Review" : "Take action"} <ArrowRight size={11} aria-hidden="true" />
                  </Link>
                )}
              </div>
            </div>
          ))}
          <Link href="/dashboard/placement-preparation" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#79d8e3] hover:text-white">
            Open Preparation Center <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      )}
    </OverviewSectionPanel>
  );
}

export function MentorWidget({ section, onRetry }: { section: OverviewSection<DashboardMentorData>; onRetry?: () => void }) {
  return (
    <OverviewSectionPanel
      section={section}
      label="AI mentor"
      title="Career mentor"
      emptyTitle="Mentor available"
      emptyBody="Ask the AI mentor about your target role, interview prep, or skill gaps."
      emptyHref="/dashboard/mentor"
      emptyAction="Chat with mentor"
      onRetry={onRetry}
    >
      {(data) => (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-xl border border-[#4dd4df]/20 bg-[#4dd4df]/[0.06] p-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#4dd4df]/15">
              <Bot size={20} className="text-[#79d8e3]" aria-hidden="true" />
            </div>
            <div className="flex-1">
              <div className="text-sm font-semibold text-white">AI Career Mentor</div>
              <div className="text-xs text-slate-400">
                {data.conversationCount > 0
                  ? `${data.conversationCount} conversation${data.conversationCount === 1 ? "" : "s"}${data.lastInteractionAt ? ` · last ${new Date(data.lastInteractionAt).toLocaleDateString()}` : ""}`
                  : "Ready to help with your career questions"}
              </div>
            </div>
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">Online</span>
          </div>
          {data.suggestedTopics.length > 0 && (
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Suggested topics</div>
              <div className="flex flex-wrap gap-2">
                {data.suggestedTopics.map((topic) => (
                  <span key={topic} className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-xs text-slate-300">{topic}</span>
                ))}
              </div>
            </div>
          )}
          <Link href="/dashboard/mentor" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#79d8e3] hover:text-white">
            Start a conversation <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      )}
    </OverviewSectionPanel>
  );
}

