"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  Briefcase,
  ChevronRight,
  ClipboardList,
  FileText,
  LineChart as LineChartIcon,
  MessagesSquare,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import Panel from "@/components/ui/panel";
import { formatScore } from "@/lib/format-score";
import type { PlacementAnalyticsPayload } from "@/lib/placement-analytics";
import type { AnalyticsRecommendation } from "@/lib/placement-analytics-logic";

const AnalyticsTrendChart = dynamic(() => import("@/components/dashboard/analytics-trend-chart"), {
  loading: () => <div className="h-44 w-full animate-pulse rounded-xl bg-white/5" aria-label="Loading chart" aria-busy="true" />,
});

const severityStyles: Record<AnalyticsRecommendation["severity"], string> = {
  HIGH: "border-rose-300/30 bg-rose-300/10 text-rose-100",
  MEDIUM: "border-amber-300/30 bg-amber-300/10 text-amber-100",
  LOW: "border-cyan-300/30 bg-cyan-300/10 text-cyan-100",
};

function TrendBadge({ trend }: { trend: { delta: number | null; improving: boolean | null; latest: number | null } }) {
  if (trend.delta === null || trend.latest === null) {
    return <span className="text-xs text-slate-500">Not enough history for a trend</span>;
  }
  if (trend.improving === null) return <span className="text-xs text-slate-400">Stable ({formatScore(trend.latest)}%)</span>;
  const Icon = trend.improving ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold ${trend.improving ? "text-emerald-300" : "text-amber-300"}`}>
      <Icon size={13} aria-hidden="true" />
      {trend.improving ? "Improving" : "Declining"} {trend.delta > 0 ? "+" : ""}
      {formatScore(trend.delta)} pts
    </span>
  );
}

function Meter({ label, value, max = 100, suffix = "%" }: { label: string; value: number; max?: number; suffix?: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="text-slate-300">{label}</span>
        <span className="font-mono text-slate-400">{formatScore(value)}{suffix}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-white/10" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
        <div className="h-full rounded-full bg-cyan-400" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function EmptyNote({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-white/15 px-4 py-6 text-center text-sm text-slate-400">{children}</p>;
}

export default function PlacementAnalyticsView({ data }: { data: PlacementAnalyticsPayload }) {
  return (
    <div className="space-y-6">
      <Panel className="rounded-2xl p-4 sm:p-6">
        <div className="mb-4 flex items-center gap-2">
          <Sparkles size={16} className="text-cyan" aria-hidden="true" />
          <p className="font-mono text-xs tracking-widest text-cyan-200">EVIDENCE-BASED NEXT STEPS</p>
        </div>
        {data.recommendations.length === 0 ? (
          <EmptyNote>No urgent recommendations — your recorded evidence is covering the main readiness areas.</EmptyNote>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {data.recommendations.map((recommendation) => (
              <li key={recommendation.id}>
                <Link
                  href={recommendation.href}
                  className="flex h-full items-start gap-3 rounded-xl border border-white/10 bg-white/[0.025] p-4 transition hover:border-cyan/30 hover:bg-cyan/[0.05]"
                >
                  <span className={`mt-0.5 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide ${severityStyles[recommendation.severity]}`}>
                    {recommendation.severity}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-white">{recommendation.title}</span>
                    <span className="mt-1 block text-xs leading-5 text-slate-400">{recommendation.detail}</span>
                  </span>
                  <ChevronRight size={15} className="mt-1 shrink-0 text-slate-500" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel className="rounded-2xl p-4 sm:p-6">
          <SectionHeading icon={Target} title="Career alignment" subtitle="How your evidence matches the selected role." />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs text-slate-400">Target role</p>
              <p className="mt-1 text-lg font-bold text-white">{data.career.targetRole ?? "Not selected"}</p>
              <p className="mt-1 text-sm text-slate-400">
                {data.career.matchPercentage !== null ? `Career-role evidence match ${formatScore(data.career.matchPercentage)}%` : "Add role skill evidence to calculate a career match."}
              </p>
            </div>
            <div className="space-y-3">
              <Meter label="Evidence coverage" value={data.career.evidenceCoveragePercentage ?? 0} />
              <p className="text-xs text-slate-500">
                {data.career.evidenceCoveragePercentage === null
                  ? "Evidence coverage is unavailable until the target role and its evidence sources can be loaded."
                  : data.career.assessedRequiredSkillCount !== null && data.career.requiredSkillCount !== null
                  ? `${data.career.assessedRequiredSkillCount} of ${data.career.requiredSkillCount} role skills are assessed. Coverage includes available profile evidence; it is not a proficiency score.`
                  : "Required-skill coverage is unavailable until role requirements are analysed."}
              </p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: "Declared", value: data.career.evidenceCounts.declared },
              { label: "Assessed", value: data.career.evidenceCounts.assessed },
              { label: "Portfolio-selected", value: data.career.evidenceCounts.portfolioSelected },
              { label: "Completed project", value: data.career.evidenceCounts.portfolioBacked },
              { label: "Resume-backed", value: data.career.evidenceCounts.resumeBacked },
              { label: "GitHub", value: data.career.githubBackedCount },
              { label: "LinkedIn", value: data.career.linkedinBackedCount },
              { label: "Professional evidence", value: data.career.professionalEvidenceCount },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
                <p className="text-lg font-bold text-white">{item.value}</p>
                <p className="text-[11px] text-slate-500">{item.label} skills</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-400">
            Job requirement coverage: {data.career.jobRequirementCoveragePercentage === null
              ? "unavailable (no active listings with skill requirements)"
              : `${data.career.jobRequirementCoveragePercentage}% across ${data.career.matchedJobListingCount} active listings`}
          </p>
          {data.career.topMissingSkills.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-semibold text-slate-400">Missing role skills</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {data.career.topMissingSkills.map((skill) => (
                  <span key={skill} className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-slate-300">{skill}</span>
                ))}
              </div>
            </div>
          )}
          {data.career.criticalSkillGaps.length > 0 && <p className="mt-3 text-xs text-rose-200/90">Critical proficiency gaps: {data.career.criticalSkillGaps.join(", ")}</p>}
          {data.career.projectEvidenceNeeded.length > 0 && <p className="mt-3 text-xs text-cyan-200/90">Project evidence to add: {data.career.projectEvidenceNeeded.join(", ")}</p>}
          {data.career.skillsNeedingAssessment.length > 0 && (
            <p className="mt-3 text-xs text-amber-200/90">
              Needs assessment: {data.career.skillsNeedingAssessment.join(", ")}
            </p>
          )}
        </Panel>

        <Panel className="rounded-2xl p-4 sm:p-6">
          <SectionHeading icon={ClipboardList} title="Learning progress" subtitle="Roadmap completion and skill movement." />
          {data.learning.totalTasks === 0 ? (
            <EmptyNote>No roadmap tasks yet. Generate a roadmap from your skill gaps to track learning here.</EmptyNote>
          ) : (
            <>
              <div className="mb-4">
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="text-slate-300">{data.learning.roadmapTitle ?? "Learning roadmap"}</span>
                  <span className="font-mono text-slate-400">{data.learning.completedTasks}/{data.learning.totalTasks} tasks</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-white/10" role="meter" aria-label="Roadmap completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={data.learning.progress ?? 0}>
                  <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-sky-400" style={{ width: `${data.learning.progress ?? 0}%` }} />
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  {data.learning.inProgressTasks} in progress{data.learning.overdueTasks > 0 ? ` · ${data.learning.overdueTasks} overdue` : ""}
                </p>
              </div>
              {data.learning.nextTasks.length > 0 && (
                <div className="mb-4">
                  <p className="text-xs font-semibold text-slate-400">Next up</p>
                  <ul className="mt-2 space-y-1.5">
                    {data.learning.nextTasks.map((task) => (
                      <li key={task.title} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2 text-sm">
                        <span className="truncate text-slate-200">{task.title}</span>
                        <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-slate-500">{task.priority}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {data.learning.skillTrends.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-slate-400">Skill accuracy movement</p>
                  <ul className="mt-2 space-y-1.5">
                    {data.learning.skillTrends.slice(0, 4).map((skill) => (
                      <li key={skill.skillId} className="flex items-center justify-between gap-3 text-sm">
                        <span className="truncate text-slate-300">{skill.name}</span>
                        <span className={`flex items-center gap-1 font-mono text-xs ${skill.delta >= 0 ? "text-emerald-300" : "text-amber-300"}`}>
                          {skill.delta >= 0 ? <ArrowUpRight size={13} aria-hidden="true" /> : <ArrowDownRight size={13} aria-hidden="true" />}
                          {skill.delta >= 0 ? "+" : ""}{formatScore(skill.delta)} pts over {skill.assessments} assessments
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </Panel>

        <Panel className="rounded-2xl p-4 sm:p-6">
          <SectionHeading icon={LineChartIcon} title="Aptitude analytics" subtitle="Accuracy across recorded attempts." />
          {data.aptitude.attemptCount === 0 ? (
            <EmptyNote>No aptitude attempts yet. Your first completed test will populate category and trend analytics.</EmptyNote>
          ) : (
            <>
              <div className="mb-4 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <p className="text-lg font-bold text-white">{formatScore(data.aptitude.averageAccuracy ?? 0)}%</p>
                  <p className="text-[11px] text-slate-500">Average accuracy</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <p className="text-lg font-bold text-white">{data.aptitude.attemptCount}</p>
                  <p className="text-[11px] text-slate-500">Attempts</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <p className="text-lg font-bold text-white">{data.aptitude.latestAccuracy !== null ? `${formatScore(data.aptitude.latestAccuracy)}%` : "—"}</p>
                  <p className="text-[11px] text-slate-500">Latest</p>
                </div>
              </div>
              <div className="mb-3 flex items-center justify-between">
                <TrendBadge trend={data.aptitude.trend} />
                <span className="text-xs text-slate-500">{data.aptitude.attemptCount < 3 ? "Early trend — more attempts will make it reliable" : "Across all recorded attempts"}</span>
              </div>
              {data.aptitude.trend.points.length >= 2 && (
                <AnalyticsTrendChart points={data.aptitude.trend.points} seriesLabel="Aptitude accuracy" />
              )}
              <div className="mt-4 space-y-2.5">
                {data.aptitude.byCategory.map((category) => (
                  <Meter key={category.category} label={`${category.label} · ${category.attempts} attempt${category.attempts === 1 ? "" : "s"}`} value={category.averageAccuracy} />
                ))}
              </div>
            </>
          )}
        </Panel>

        <Panel className="rounded-2xl p-4 sm:p-6">
          <SectionHeading icon={MessagesSquare} title="Mock interview analytics" subtitle="Evaluated answer dimensions, not audio." />
          {data.interview.sessionCount === 0 ? (
            <EmptyNote>No completed mock interviews yet. Session scores and answer-dimension feedback will appear here.</EmptyNote>
          ) : (
            <>
              <div className="mb-4 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <p className="text-lg font-bold text-white">{formatScore(data.interview.averageScore ?? 0)}%</p>
                  <p className="text-[11px] text-slate-500">Average score</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <p className="text-lg font-bold text-white">{data.interview.sessionCount}</p>
                  <p className="text-[11px] text-slate-500">Sessions</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <p className="text-lg font-bold text-white">{data.interview.latestScore !== null ? formatScore(data.interview.latestScore) : "—"}</p>
                  <p className="text-[11px] text-slate-500">Latest</p>
                </div>
              </div>
              <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                <TrendBadge trend={data.interview.trend} />
                {data.interview.weakestDimension && <span className="text-xs text-slate-400">Weakest: <span className="text-amber-200">{data.interview.weakestDimension}</span></span>}
                {data.interview.strongestDimension && <span className="text-xs text-slate-400">Strongest: <span className="text-emerald-200">{data.interview.strongestDimension}</span></span>}
              </div>
              {data.interview.dimensions.length > 0 && (
                <div className="mb-4 space-y-2.5">
                  {data.interview.dimensions.map((dimension) => (
                    <Meter key={dimension.key} label={dimension.label} value={dimension.average} max={10} suffix="/10" />
                  ))}
                </div>
              )}
              {data.interview.recentSessions.length > 1 && (
                <AnalyticsTrendChart
                  points={data.interview.recentSessions.map((session) => ({ label: session.date.slice(0, 10), value: session.score }))}
                  seriesLabel="Interview score"
                  heightClass="h-36"
                />
              )}
              {data.interview.recentSessions.length > 0 && (
                <details className="mt-3 rounded-lg border border-white/10 p-3">
                  <summary className="cursor-pointer text-sm font-semibold text-slate-200">Recent sessions</summary>
                  <ul className="mt-3 space-y-1.5">
                    {data.interview.recentSessions.map((session, index) => (
                      <li key={`${session.date}-${index}`} className="flex items-center justify-between text-sm">
                        <span className="text-slate-400">{new Date(session.date).toLocaleDateString()}{session.type ? ` · ${session.type.toLowerCase().replace(/_/g, " ")}` : ""}</span>
                        <span className="font-mono text-cyan-200">{formatScore(session.score)}%</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
        </Panel>

        <Panel className="rounded-2xl p-4 sm:p-6">
          <SectionHeading icon={FileText} title="Resume & profile analytics" subtitle="Presentation evidence, separate from measured skill." />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold text-slate-400">Resume ATS</p>
              {data.resume.analyzed ? (
                <>
                  <p className="mt-1 text-2xl font-bold text-white">{formatScore(data.resume.atsScore ?? 0)}%</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {data.resume.missingSkillCount} missing skill{data.resume.missingSkillCount === 1 ? "" : "s"} flagged
                    {data.resume.analyzedAt ? ` · analysed ${new Date(data.resume.analyzedAt).toLocaleDateString()}` : ""}
                  </p>
                  {data.resume.topRecommendations.length > 0 && (
                    <ul className="mt-3 space-y-1">
                      {data.resume.topRecommendations.map((item) => (
                        <li key={item} className="flex gap-2 text-xs leading-5 text-slate-400"><span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-cyan" />{item}</li>
                      ))}
                    </ul>
                  )}
                </>
              ) : (
                <p className="mt-2 text-sm text-slate-400">No analysed resume yet. Upload one to get ATS findings.</p>
              )}
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-400">Profile quality</p>
              {data.profileQuality ? (
                <>
                  <p className="mt-1 text-2xl font-bold text-white">{formatScore(data.profileQuality.overallScore)}%</p>
                  <div className="mt-3 space-y-2">
                    {data.profileQuality.categories.slice(0, 4).map((category) => (
                      <Meter key={category.key} label={category.label} value={category.score} />
                    ))}
                  </div>
                  {data.profileQuality.missingEvidence.length > 0 && (
                    <p className="mt-3 text-xs text-slate-500">Missing evidence: {data.profileQuality.missingEvidence.join(", ")}</p>
                  )}
                </>
              ) : (
                <p className="mt-2 text-sm text-slate-400">Profile quality is unavailable until profile evidence can be loaded.</p>
              )}
            </div>
          </div>
          <p className="mt-4 flex items-center gap-2 text-xs text-slate-500">
            <Briefcase size={13} aria-hidden="true" />
            Career actions: {data.actions.open} open · {data.actions.completed} completed
          </p>
        </Panel>
      </div>
    </div>
  );
}

function SectionHeading({ icon: Icon, title, subtitle }: { icon: typeof Target; title: string; subtitle: string }) {
  return (
    <div className="mb-4">
      <div className="flex items-center gap-2">
        <Icon size={15} className="text-cyan" aria-hidden="true" />
        <h3 className="text-sm font-bold text-white">{title}</h3>
      </div>
      <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
    </div>
  );
}
