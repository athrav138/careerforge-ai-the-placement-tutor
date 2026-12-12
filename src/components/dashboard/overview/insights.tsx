"use client";

import Link from "next/link";
import { ArrowRight, TrendingUp } from "lucide-react";
import OverviewSectionPanel from "./section";
import { formatScore } from "@/lib/format-score";
import type {
  DashboardCareerData,
  DashboardSkillData,
  OverviewSection,
} from "@/lib/dashboard-overview-types";

const GAP_STYLES: Record<string, string> = {
  CRITICAL: "border-red-500/30 bg-red-500/10 text-red-300",
  HIGH: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  MEDIUM: "border-sky-400/30 bg-sky-400/10 text-sky-200",
  LOW: "border-white/15 bg-white/5 text-slate-300",
};

export function CareerSummary({ section, onRetry }: { section: OverviewSection<DashboardCareerData>; onRetry?: () => void }) {
  return (
    <OverviewSectionPanel
      section={section}
      label="Career fit"
      title="Career analysis"
      emptyTitle="No career analysis yet"
      emptyBody="Run a career analysis to see your match score, matched skills, and missing skills for your target role."
      emptyHref="/dashboard/career"
      emptyAction="Analyze my fit"
      onRetry={onRetry}
    >
      {(data) => (
        <div className="space-y-4">
          {data.analysis ? (
            <>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-400">{data.analysis.role}</div>
                  <div className="text-3xl font-black font-mono text-white">{data.analysis.matchPercentage == null ? "—" : `${formatScore(data.analysis.matchPercentage)}%`}</div>
                </div>
                <span className="rounded-full border border-[#4dd4df]/30 bg-[#4dd4df]/10 px-3 py-1 text-xs font-semibold text-[#79d8e3]">Career-role match</span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <div className="text-xs text-slate-400">Skills with evidence</div>
                  <div className="font-bold text-emerald-300">{data.analysis.matchedSkills.length}</div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <div className="text-xs text-slate-400">Missing skills</div>
                  <div className="font-bold text-amber-300">{data.analysis.missingSkills.length}</div>
                </div>
              </div>
              {data.analysis.missingSkills.length > 0 && (
                <div>
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Top gaps</div>
                  <div className="flex flex-wrap gap-2">
                    {data.analysis.missingSkills.slice(0, 5).map((skill) => (
                      <span key={skill} className="rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-1 text-xs text-amber-200">{skill}</span>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-400">No saved analysis for your target role yet.</p>
          )}
          {data.topGaps.length > 0 && (
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Skill gaps</div>
              <div className="flex flex-wrap gap-2">
                {data.topGaps.map((gap) => (
                  <span key={gap.skill} className={`rounded-full border px-2.5 py-1 text-xs font-medium ${GAP_STYLES[gap.priority] ?? GAP_STYLES.LOW}`}>
                    {gap.skill} · {gap.gapLevel}
                  </span>
                ))}
              </div>
            </div>
          )}
          {data.roleRecommendations.length > 0 && (
            <div>
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Recommended roles</div>
              <p className="mb-2 text-xs text-slate-400">Scores use the strongest available evidence per observed skill. Coverage shows how much of each role has evidence; missing evidence stays unknown.</p>
              <ul className="space-y-2">
                {data.roleRecommendations.map((rec) => (
                  <li key={rec.roleId}>
                    <Link href={`/dashboard/career?role=${encodeURIComponent(rec.roleId)}`} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm hover:border-[#79d8e3]/40">
                      <span className="min-w-0">
                        <span className="block font-semibold text-white">{rec.role}</span>
                        {rec.explanation && <span className="mt-0.5 block text-xs text-slate-400">{rec.explanation}</span>}
                      </span>
                      <span className="shrink-0 text-right font-mono text-xs text-[#79d8e3]">{rec.evidenceMatchScore == null ? "—" : `${formatScore(rec.evidenceMatchScore)}%`}<span className="block text-[10px] text-slate-500">{rec.evidenceCoverage == null ? "coverage unavailable" : `${rec.evidenceCoverage}% covered`}</span></span>
                    </Link>
                    <details className="ml-2 mt-1 rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-400">
                      <summary className="cursor-pointer font-semibold text-slate-300">Why this role and what to do next</summary>
                      <div className="mt-2 space-y-2">
                        <p>Assessment: {rec.assessmentEvidence.length ? rec.assessmentEvidence.map((item) => `${item.skill} (${Math.round(item.score)}%)`).join(", ") : "No assessment evidence"}</p>
                        <p>Demonstrated: {rec.demonstratedSkills?.length ? rec.demonstratedSkills.join(", ") : "No project, repository, or professional evidence"}</p>
                        <p>Portfolio: {rec.portfolioEvidence.length ? rec.portfolioEvidence.join(", ") : "No portfolio evidence"}</p>
                        <p>Resume: {rec.resumeEvidence.length ? rec.resumeEvidence.join(", ") : "No resume evidence"}</p>
                        <p>Evidence sources: {rec.evidenceSources?.length ? [...new Set(rec.evidenceSources.map((item) => item.source))].map((source) => source.replaceAll("_", " ")).join(", ") : "Legacy recommendation; source details unavailable"}</p>
                        <p>Declared, unverified: {rec.declaredUnverifiedSkills.length ? rec.declaredUnverifiedSkills.join(", ") : "None"}</p>
                        <p>Missing: {rec.missingSkills.length ? rec.missingSkills.join(", ") : "None"}</p>
                        {rec.nextActions.length > 0 && <ul className="space-y-1">{rec.nextActions.map((action) => <li key={`${action.skill}:${action.action}`}><Link className="text-[#79d8e3] hover:text-white" href={action.href}>{action.action} →</Link></li>)}</ul>}
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Link href="/dashboard/career" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#79d8e3] hover:text-white">
            Open career fit <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      )}
    </OverviewSectionPanel>
  );
}

const CLASS_STYLES: Record<string, string> = {
  STRONG: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  AVERAGE: "border-sky-400/30 bg-sky-400/10 text-sky-200",
  WEAK: "border-red-500/30 bg-red-500/10 text-red-300",
  CRITICAL: "border-red-500/40 bg-red-500/15 text-red-300",
  DEVELOPING: "border-amber-400/30 bg-amber-400/10 text-amber-200",
};

export function SkillGapSummary({ section, onRetry }: { section: OverviewSection<DashboardSkillData>; onRetry?: () => void }) {
  return (
    <OverviewSectionPanel
      section={section}
      label="Skill gaps"
      title="Skill performance"
      emptyTitle="No skill assessments yet"
      emptyBody="Complete aptitude assessments to measure which skills are strong and which need work."
      emptyHref="/dashboard/aptitude"
      emptyAction="Start practicing"
      onRetry={onRetry}
    >
      {(data) => (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3 text-center">
            {[
              { label: "Strong", value: data.strongCount, cls: "text-emerald-300" },
              { label: "Average", value: data.averageCount, cls: "text-sky-300" },
              { label: "Weak", value: data.weakCount, cls: "text-red-300" },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-white/10 bg-white/5 p-3">
                <div className={`text-2xl font-black font-mono ${item.cls}`}>{item.value}</div>
                <div className="text-xs text-slate-400">{item.label}</div>
              </div>
            ))}
          </div>
          {data.performances.length > 0 && (
            <ul className="space-y-2">
              {data.performances.slice(0, 6).map((perf) => (
                <li key={perf.skill} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm">
                  <span className="truncate font-semibold text-white">{perf.skill}</span>
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-xs text-slate-300">{formatScore(perf.accuracy)}%</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${CLASS_STYLES[perf.classification] ?? CLASS_STYLES.AVERAGE}`}>
                      {perf.classification}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/dashboard/skills" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#79d8e3] hover:text-white">
            <TrendingUp size={14} aria-hidden="true" /> Review all skills
          </Link>
        </div>
      )}
    </OverviewSectionPanel>
  );
}
