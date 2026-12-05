"use client";

import { formatScore } from "@/lib/format-score";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  Clock3,
  FileText,
  Flame,
  GraduationCap,
  RefreshCw,
  Target,
  TrendingUp,
} from "lucide-react";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import Button from "@/components/ui/button";
import { getPreparationViewState, preparationEvidenceRows } from "@/lib/placement-preparation-logic";

type Metric = { score: number; available: boolean; explanation: string };
type PreparationItem = {
  id: string;
  title: string;
  description: string;
  reason: string;
  href: string;
  priority: "HIGH" | "MEDIUM" | "LOW";
  category: string;
  estimatedMinutes: number | null;
};
type Preparation = {
  priorityRefreshWarning?: string | null;
  targetCareer: string | null;
  careerAnalysis: { role: string; matchPercentage: number; matchedSkills: string[]; missingSkills: string[] } | null;
  skillGaps: {
    missing: string[];
    weak: { skill: string; accuracy: number; classification: string }[];
    strong: string[];
    coveragePercentage: number | null;
    requiredSkillCount: number;
    assessedRequiredSkillCount: number;
    unassessed: string[];
    priorities: { skill: string; priority: string; severity: string; measuredScore: number | null }[];
  };
  readiness: { overallScore: number; overallScoreAvailable: boolean; coverage: number; category: string; weakSkillCount: number; metrics: Record<string, Metric> };
  roadmap: { title: string; status: string; progress: number | null; totalTaskCount: number; openTaskCount: number; completedTaskCount: number; overdueTaskCount: number } | null;
  actions: { totalOpen: number; highPriority: number; completed: number; items: PreparationItem[] };
};

const moduleLinks = [
  { href: "/dashboard/career", label: "Career fit", detail: "Compare your saved skills with a target role", icon: Target },
  { href: "/dashboard/roadmap", label: "Learning roadmap", detail: "Continue planned learning tasks", icon: BookOpenCheck },
  { href: "/dashboard/resume", label: "Resume & ATS", detail: "Review your available resume feedback", icon: FileText },
  { href: "/dashboard/aptitude", label: "Aptitude practice", detail: "Build quantitative and reasoning skills", icon: TrendingUp },
  { href: "/dashboard/interview", label: "Interview practice", detail: "Prepare with technical and HR mock rounds", icon: GraduationCap },
];

const priorityStyle: Record<string, string> = {
  HIGH: "border-rose-400/30 bg-rose-400/10 text-rose-200",
  MEDIUM: "border-amber-300/30 bg-amber-300/10 text-amber-100",
  LOW: "border-white/15 bg-white/5 text-slate-300",
};

export default function PlacementPreparationPage() {
  const [data, setData] = useState<Preparation | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const fetchPreparation = useCallback(async (regenerate = false, signal?: AbortSignal) => {
    let priorityRefreshWarning: string | null = null;
    if (regenerate) {
      try {
        const generated = await fetch("/api/action-center", { method: "POST", cache: "no-store", signal });
        const generatedPayload = await generated.json();
        if (!generated.ok) throw new Error(generatedPayload.error ?? "Unable to refresh preparation priorities.");
      } catch (err) {
        if (signal?.aborted) throw err;
        priorityRefreshWarning = err instanceof Error ? err.message : "Unable to refresh preparation priorities.";
      }
    }

    const response = await fetch("/api/placement-preparation", { cache: "no-store", signal });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error ?? "Unable to load placement preparation.");
    return { ...(payload as Preparation), priorityRefreshWarning };
  }, []);

  const load = useCallback(async (refresh = false, regenerate = false) => {
    setError("");
    if (refresh) setRefreshing(true);
    else setLoading(true);

    try {
      setData(await fetchPreparation(regenerate));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load placement preparation.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [fetchPreparation]);

  useEffect(() => {
    const controller = new AbortController();
    fetchPreparation(true, controller.signal)
      .then((payload) => setData(payload))
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Unable to load placement preparation.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [fetchPreparation]);

  const viewState = getPreparationViewState({
    loading,
    hasData: data !== null,
    error: Boolean(error),
    empty: Boolean(data && !data.readiness.coverage && !data.careerAnalysis && !data.roadmap && !data.actions.items.length),
  });

  return (
    <>
      <DashboardHeader
        title="Placement Preparation"
        subtitle="One focused workspace for your target role, current evidence, and next preparation actions."
      />
      {error && data && (
        <div role="status" className="mb-5 rounded-xl border border-amber-300/25 bg-amber-300/5 px-4 py-3 text-sm text-amber-100">
          The latest refresh failed. Showing the last successfully loaded preparation data.
        </div>
      )}
      {data?.priorityRefreshWarning && (
        <div role="status" className="mb-5 rounded-xl border border-amber-300/25 bg-amber-300/5 px-4 py-3 text-sm text-amber-100">
          Priorities could not be refreshed. Showing saved actions instead. {data.priorityRefreshWarning}
        </div>
      )}

      {viewState === "loading" ? (
        <div className="space-y-5" aria-label="Loading placement preparation">
          <div className="h-36 animate-pulse rounded-2xl bg-white/5" />
          <div className="h-56 animate-pulse rounded-2xl bg-white/5" />
        </div>
      ) : viewState === "error" ? (
        <Panel className="rounded-2xl p-6">
          <div role="alert" className="text-sm text-rose-100">{error || "Unable to load placement preparation."}</div>
          <button type="button" onClick={() => void load(false, false)} className="mt-4 rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold text-white hover:bg-white/5">Try again</button>
        </Panel>
      ) : viewState === "empty" ? (
        <Panel className="rounded-2xl p-6 sm:p-8">
          <div className="mx-auto max-w-xl text-center">
            <Target size={28} className="mx-auto text-cyan" />
            <h2 className="mt-4 text-xl font-bold text-white">Start building your preparation evidence</h2>
            <p className="mt-2 text-sm leading-6 text-slate-300">Choose a target career or complete an assessment. Your readiness, roadmap progress, and next actions will appear here as evidence is recorded.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link href="/dashboard/career" className="rounded-xl bg-cyan px-4 py-2.5 text-sm font-bold text-slate-950">Explore career fit</Link>
              <Link href="/dashboard/profile" className="rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold text-white">Complete profile</Link>
            </div>
          </div>
        </Panel>
      ) : data ? (
        <>
          <section className="mb-6 rounded-2xl border border-cyan/20 bg-gradient-to-br from-cyan/10 via-white/[0.02] to-transparent p-5 md:p-8">
            <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl">
                <div className="mb-3 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-cyan">
                  <Flame size={15} /> Placement intelligence
                </div>
                <h2 className="text-2xl font-black text-white md:text-3xl">
                  {data.targetCareer ? `Your path to ${data.targetCareer}` : "Build your placement preparation plan"}
                </h2>
                <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300">
                  {data.careerAnalysis
                    ? `Your latest career analysis shows a ${formatScore(data.careerAnalysis.matchPercentage)}% match. Use the evidence below to decide what to work on next.`
                    : "Choose a target career and run a career analysis to unlock role-specific priorities. You can still use the preparation modules below."}
                </p>
              </div>
              <Button onClick={() => void load(true, true)} disabled={refreshing} icon={false}>
                <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} /> {refreshing ? "Refreshing…" : "Refresh priorities"}
              </Button>
            </div>
          </section>

          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard label="Readiness index" value={data.readiness.overallScoreAvailable ? `${formatScore(data.readiness.overallScore)}%` : "Not measured"} detail={`${data.readiness.coverage}% coverage · ${data.readiness.category}`} />
            <SummaryCard label="High-priority actions" value={String(data.actions.highPriority)} detail="Open actions ranked high by existing rules" />
            <SummaryCard label="Skill gaps" value={String(data.careerAnalysis?.missingSkills.length ?? data.readiness.weakSkillCount)} detail={data.careerAnalysis ? "Missing skills in the latest target-role analysis" : "Weak or critical assessed skills"} />
            <SummaryCard label="Roadmap progress" value={data.roadmap?.progress !== null && data.roadmap ? `${formatScore(data.roadmap.progress)}%` : "Not measured"} detail={data.roadmap ? `${data.roadmap.completedTaskCount}/${data.roadmap.totalTaskCount} tasks complete · ${data.roadmap.openTaskCount} remaining` : "Create a roadmap to track learning"} />
          </div>
          {data.readiness.category === "Early estimate" && (
            <p className="-mt-3 mb-6 text-sm leading-5 text-amber-100/80">
              This is an early estimate based on {data.readiness.coverage}% of weighted evidence. The score may change as more preparation areas are assessed.
            </p>
          )}

          <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
            <Panel title="Your next best actions" className="rounded-2xl">
              <div className="divide-y divide-line">
                {data.actions.items.length ? data.actions.items.map((item) => (
                  <div key={item.id} className="p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full border px-2 py-1 text-[11px] font-bold uppercase tracking-wider ${priorityStyle[item.priority] ?? priorityStyle.MEDIUM}`}>
                            {item.priority} priority
                          </span>
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">{item.category.replaceAll("_", " ")}</span>
                          {item.estimatedMinutes !== null && <span className="inline-flex items-center gap-1 text-xs text-muted"><Clock3 size={12} /> {item.estimatedMinutes} min</span>}
                        </div>
                        <h3 className="mt-2 font-bold text-white">{item.title}</h3>
                        <p className="mt-1 text-sm leading-6 text-slate-300">{item.description}</p>
                        <p className="mt-2 text-xs leading-5 text-slate-400"><strong className="text-slate-300">Why this matters:</strong> {item.reason}</p>
                      </div>
                      <Link href={item.href} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-cyan px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:brightness-110">
                        Continue <ArrowRight size={14} />
                      </Link>
                    </div>
                  </div>
                )) : (
                  <div className="p-6 text-center">
                    <CheckCircle2 className="mx-auto text-cyan" size={28} />
                    <h3 className="mt-3 font-bold text-white">No open priority actions</h3>
                    <p className="mt-1 text-sm text-slate-300">Refresh priorities to recalculate actions from your latest preparation records.</p>
                  </div>
                )}
              </div>
            </Panel>

            <div className="space-y-5">
              <Panel title="Preparation evidence" className="rounded-2xl">
                <div className="space-y-4 p-4">
                  {preparationEvidenceRows(data.readiness.metrics).map((metric) => (
                    <div key={metric.dimension}>
                      <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-3 gap-y-1">
                        <span className="min-w-0 flex-1 break-words text-sm font-semibold capitalize text-white">{metric.dimension}</span>
                        <span className={`min-w-0 break-words text-right text-xs font-bold ${metric.score !== null ? "text-cyan" : "text-slate-500"}`}>
                          {metric.score !== null ? `${formatScore(metric.score)}%` : "Not measured"}
                        </span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                        <div className="h-full rounded-full bg-cyan transition-all" style={{ width: `${metric.score === null ? 0 : Math.max(0, Math.min(100, metric.score))}%` }} />
                      </div>
                      <p className="mt-1 text-xs leading-5 text-slate-400">{metric.explanation}</p>
                    </div>
                  ))}
                  <p className="border-t border-white/10 pt-3 text-xs leading-5 text-slate-400">
                    Only recorded signals are labelled as measured. This index supports preparation decisions; it does not predict or guarantee placement.
                  </p>
                </div>
              </Panel>

              <Panel title="Career skill gaps" className="rounded-2xl">
                <div className="space-y-4 p-4">
                  {data.skillGaps.coveragePercentage !== null && (
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted">Assessed role skill coverage</p>
                        <p className="text-sm font-bold tabular-nums text-cyan">{data.skillGaps.coveragePercentage}%</p>
                      </div>
                      <p className="mt-1 text-xs text-slate-400">{data.skillGaps.assessedRequiredSkillCount} of {data.skillGaps.requiredSkillCount} role skills have assessment evidence.</p>
                    </div>
                  )}
                  {data.careerAnalysis?.matchedSkills.length ? (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted">Role skills with evidence</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {data.careerAnalysis.matchedSkills.slice(0, 8).map((skill) => (
                          <span key={skill} className="max-w-full break-words rounded-full border border-emerald-300/20 bg-emerald-300/5 px-2.5 py-1 text-xs text-emerald-100">{skill}</span>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  {data.skillGaps.missing.length > 0 ? (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted">Missing role evidence</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {data.skillGaps.missing.slice(0, 8).map((skill) => (
                          <span key={skill} className="max-w-full break-words rounded-full border border-amber-300/20 bg-amber-300/5 px-2.5 py-1 text-xs text-amber-100">{skill}</span>
                        ))}
                      </div>
                      <p className="mt-2 text-xs leading-5 text-slate-400">Missing evidence means the selected role analysis did not find enough recorded information for these skills.</p>
                    </div>
                  ) : <p className="text-sm text-slate-400">No missing skills are recorded for the selected role.</p>}
                  {data.skillGaps.weak.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted">Assessed skills to improve</p>
                      <ul className="mt-2 space-y-2">
                        {data.skillGaps.weak.map((item) => (
                          <li key={item.skill} className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm">
                            <span className="min-w-0 break-words text-slate-200">{item.skill}</span>
                            <span className="shrink-0 text-xs text-amber-200">{formatScore(item.accuracy)}% · {item.classification.toLowerCase()}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {data.skillGaps.unassessed.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted">Required skills not yet assessed</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {data.skillGaps.unassessed.slice(0, 8).map((skill) => (
                          <span key={skill} className="max-w-full break-words rounded-full border border-sky-300/20 bg-sky-300/5 px-2.5 py-1 text-xs text-sky-100">{skill}</span>
                        ))}
                      </div>
                      <p className="mt-2 text-xs text-slate-400">Unassessed means proficiency is unknown; it is not a zero score.</p>
                    </div>
                  )}
                  {data.skillGaps.priorities.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted">Learning priorities</p>
                      <ul className="mt-2 space-y-2">
                        {data.skillGaps.priorities.slice(0, 5).map((item) => (
                          <li key={`${item.skill}-${item.priority}`} className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm">
                            <span className="min-w-0 break-words text-slate-200">{item.skill}</span>
                            <span className="shrink-0 text-xs text-cyan">{item.priority === "ASSESSMENT_NEEDED" ? "Assessment needed" : `${item.priority.toLowerCase()} priority · ${item.severity.toLowerCase()} gap`}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {data.skillGaps.strong.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted">Strong assessed skills</p>
                      <p className="mt-2 break-words text-sm text-emerald-200">{data.skillGaps.strong.join(" · ")}</p>
                    </div>
                  )}
                  {!data.careerAnalysis?.matchedSkills.length && !data.skillGaps.missing.length && !data.skillGaps.weak.length && !data.skillGaps.strong.length && (
                    <p className="text-sm text-slate-400">Run a career analysis or skill assessment to identify evidence-based skill gaps.</p>
                  )}
                  <Link href="/dashboard/skills" className="inline-flex items-center gap-2 text-sm font-semibold text-cyan hover:underline">Review skills <ArrowRight size={14} /></Link>
                </div>
              </Panel>

              <Panel title="Role and roadmap" className="rounded-2xl">
                <div className="space-y-4 p-4">
                  {data.careerAnalysis ? (
                    <div>
                      <p className="text-xs uppercase tracking-wider text-muted">Latest role analysis</p>
                      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
                        <p className="break-words text-lg font-black text-white">{data.careerAnalysis.role}</p>
                        <p className="text-lg font-black tabular-nums text-cyan">{formatScore(data.careerAnalysis.matchPercentage)}%</p>
                      </div>
                      <p className="mt-1 text-sm text-slate-300">{data.careerAnalysis.missingSkills.length} role skills still need evidence.</p>
                    </div>
                  ) : <p className="text-sm text-slate-300">No saved career analysis yet.</p>}
                  {data.roadmap ? (
                    <div className="rounded-xl border border-white/10 p-3">
                      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2"><span className="min-w-0 break-words text-sm font-semibold text-white">{data.roadmap.title}</span><span className="text-xs text-cyan">{data.roadmap.progress === null ? "No tasks yet" : `${formatScore(data.roadmap.progress)}%`}</span></div>
                      <div className="mt-2 h-2 rounded-full bg-white/10"><div className="h-2 rounded-full bg-cyan" style={{ width: `${Math.max(0, Math.min(100, data.roadmap.progress ?? 0))}%` }} /></div>
                      <p className="mt-2 text-xs text-slate-400">{data.roadmap.completedTaskCount} of {data.roadmap.totalTaskCount} tasks completed.</p>
                      {data.roadmap.overdueTaskCount > 0 && <p className="mt-2 text-xs text-amber-200">{data.roadmap.overdueTaskCount} unfinished tasks are past their due date.</p>}
                    </div>
                  ) : <p className="text-sm text-slate-400">No learning roadmap found yet.</p>}
                  <Link href="/dashboard/career" className="inline-flex items-center gap-2 text-sm font-semibold text-cyan hover:underline">Review career fit <ArrowRight size={14} /></Link>
                </div>
              </Panel>
            </div>
          </div>

          <Panel title="Continue preparation" className="mt-6 rounded-2xl">
            <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
              {moduleLinks.map((module) => {
                const Icon = module.icon;
                return (
                  <Link key={module.href} href={module.href} className="group rounded-xl border border-white/10 bg-white/[0.02] p-4 transition hover:border-cyan/30 hover:bg-cyan/5">
                    <Icon size={20} className="text-cyan" />
                    <h3 className="mt-3 font-bold text-white group-hover:text-cyan">{module.label}</h3>
                    <p className="mt-1 text-sm leading-5 text-slate-400">{module.detail}</p>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-cyan">Open module <ArrowRight size={12} /></span>
                  </Link>
                );
              })}
            </div>
          </Panel>
        </>
      ) : null}
    </>
  );
}

function SummaryCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <Panel className="rounded-2xl p-4">
      <div className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</div>
      <div className="mt-2 text-2xl font-black text-white">{value}</div>
      <p className="mt-1 text-xs leading-5 text-muted">{detail}</p>
    </Panel>
  );
}
