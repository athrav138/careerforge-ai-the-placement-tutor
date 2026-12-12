"use client";

import { formatScore } from "@/lib/format-score";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import Button from "@/components/ui/button";
import { AlertCircle, BrainCircuit, CheckCircle2, Circle, Loader2, RefreshCw, Route } from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

type TaskSource = "CAREER_GAP" | "APTITUDE_WEAK" | "RESUME_GAP";
type TaskPriority = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

type Task = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  status: string;
  source: TaskSource;
  priority: TaskPriority;
  verificationState?: string | null;
  completionCriteria?: string | null;
};

type LearningPriority = {
  skillId: string;
  skillName: string;
  priority: "HIGH" | "MEDIUM" | "LOW";
  reason: string;
  evidenceState: string;
  evidenceStale: boolean;
};

type LearningPlan = {
  careerRoleTitle: string | null;
  priorities: LearningPriority[];
};

type Roadmap = {
  id: string;
  title: string;
  description: string | null;
  progress: number;
  status: string;
  careerRole: { title: string };
  tasks: Task[];
};

type SkillImprovementTrend = {
  skillName: string;
  previousState: string;
  currentState: string;
  delta: number;
  direction: "IMPROVING" | "DECLINING" | "STABLE";
  measurementCount: number;
  firstMeasuredAt: string;
  lastMeasuredAt: string;
};

type LearningAnalytics = {
  totalActivities: number;
  activitiesStarted: number;
  activitiesCompleted: number;
  activitiesVerified: number;
  needsRevalidation: number;
  skillImprovementHistoryAvailable: boolean;
  skillImprovementTrends?: SkillImprovementTrend[];
  assessmentAttempts: number;
  demonstratedSkills: string[];
  outstandingSkillGaps: string[];
  assessmentResults: { id: string; score: number | null; percentage: number | null; completedAt: string | null }[];
  recentRoadmapActivity: { id: string; title: string; status: string; verificationState: string | null; source: string; updatedAt: string }[];
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

const SOURCE_META: Record<TaskSource, { label: string; className: string }> = {
  APTITUDE_WEAK: {
    label: "Aptitude gap",
    className: "border-rose-300/25 bg-rose-400/10 text-rose-200",
  },
  CAREER_GAP: {
    label: "Career gap",
    className: "border-sky-300/25 bg-sky-400/10 text-sky-100",
  },
  RESUME_GAP: {
    label: "Resume gap",
    className: "border-amber-300/25 bg-amber-300/10 text-amber-100",
  },
};

const PRIORITY_DOT: Record<TaskPriority, string> = {
  CRITICAL: "bg-red-500",
  HIGH: "bg-orange-500",
  MEDIUM: "bg-yellow-400",
  LOW: "bg-slate-300",
};

function SourceBadge({ source }: { source: TaskSource }) {
  // Handle tasks created before Phase 4.4 that may lack a valid source
  const meta = SOURCE_META[source] ?? SOURCE_META["CAREER_GAP"];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold tracking-wide ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function Roadmap() {
  const [roadmap, setRoadmap] = useState<Roadmap | null>(null);
  const [learningPlan, setLearningPlan] = useState<LearningPlan | null>(null);
  const [learningAnalytics, setLearningAnalytics] = useState<LearningAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadRoadmap = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/roadmap", { cache: "no-store", signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load roadmap.");
      setRoadmap(data.roadmap ?? null);
      setLearningPlan(data.learningPlan ?? null);
      setLearningAnalytics(data.learningAnalytics ?? null);
    } catch (loadError) {
      if (signal?.aborted) return;
      setError(loadError instanceof Error ? loadError.message : "Unable to load roadmap.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadRoadmap(controller.signal));
    return () => controller.abort();
  }, [loadRoadmap]);

  // Group tasks by category, preserve priority ordering within each group
  const groupedTasks = useMemo(
    () =>
      roadmap?.tasks.reduce<Record<string, Task[]>>((groups, task) => {
        (groups[task.category] ??= []).push(task);
        return groups;
      }, {}) ?? {},
    [roadmap],
  );

  const generate = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/roadmap", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to generate roadmap.");
      setRoadmap(data.roadmap);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to generate roadmap.");
    } finally {
      setBusy(false);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    setError("");
    try {
      const res = await fetch("/api/roadmap/refresh", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to refresh roadmap.");
      setRoadmap(data.roadmap);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to refresh roadmap.");
    } finally {
      setRefreshing(false);
    }
  };

  const updateTask = async (task: Task) => {
    const status = task.status === "COMPLETED" ? "IN_PROGRESS" : "COMPLETED";
    try {
      const res = await fetch(`/api/roadmap/tasks/${task.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to update task.");
      setRoadmap((current) => current ? {
        ...current,
        progress: data.progress,
        status: data.status,
        tasks: current.tasks.map((t) => (t.id === task.id ? { ...t, status } : t)),
      } : current);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to update task.");
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      <DashboardHeader
        title="Personalised learning roadmap"
        subtitle="A unified plan built from your career analysis, aptitude performance, and resume gaps."
      />

      {/* Hero panel */}
      <Panel className="rounded-2xl p-5 mb-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex-1">
            <div className="mb-2 text-xs font-semibold tracking-[0.16em] text-cyan">PERSONALISED PLAN</div>
            <h2 className="text-2xl font-black leading-tight text-white sm:text-3xl">
              {roadmap?.title ?? "Turn your skill gaps into a plan"}
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">
              {roadmap?.description ??
                "Run a career analysis to generate a roadmap from your missing skills."}
            </p>
            {roadmap && (
              <p className="mt-3 inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-cyan/20 bg-cyan/5 px-3 py-2 text-sm font-semibold text-cyan">
                Target career: {roadmap.careerRole.title} · {formatScore(roadmap.progress)}% complete
              </p>
            )}

            {/* Source legend */}
            {roadmap && (
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="mr-1 text-xs font-medium text-slate-300">Task sources:</span>
                {(["CAREER_GAP", "APTITUDE_WEAK", "RESUME_GAP"] as TaskSource[]).map((s) => (
                  <SourceBadge key={s} source={s} />
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            {/* Refresh button — only shown when a roadmap exists */}
            {roadmap && (
              <button
                type="button"
                onClick={refresh}
                disabled={refreshing}
                title="Pull in new gaps from your latest assessment and resume"
                className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-semibold text-ink hover:border-cyan/40 hover:bg-slate-50 disabled:opacity-50 transition-colors"
              >
                <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
                {refreshing ? "Refreshing…" : "Refresh from gaps"}
              </button>
            )}
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-cyan/20 bg-cyan/10 text-cyan">
              <Route size={26} />
            </div>
          </div>
        </div>

        {/* Progress bar */}
        {roadmap && (
          <div className="mt-5">
            <div className="flex justify-between text-xs text-muted mb-1.5">
              <span>Overall progress</span>
              <span className="font-mono font-bold">{formatScore(roadmap.progress)}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-cyan transition-all duration-500"
                style={{ width: `${roadmap.progress}%` }}
              />
            </div>
          </div>
        )}
      </Panel>

      {/* Adaptive priorities — why these skills come first */}
      {learningPlan && learningPlan.priorities.length > 0 && (
        <Panel className="mb-6 rounded-2xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-black text-white">Why these skills come first</h3>
            {learningPlan.careerRoleTitle && (
              <span className="text-xs font-mono text-muted">for {learningPlan.careerRoleTitle}</span>
            )}
          </div>
          <ul className="space-y-2">
            {learningPlan.priorities.slice(0, 5).map((priority) => (
              <li key={priority.skillId} className="flex items-start gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
                <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${PRIORITY_DOT[priority.priority] ?? PRIORITY_DOT["MEDIUM"]}`} />
                <div className="min-w-0 flex-1">
                  <span className="text-sm font-semibold text-white">{priority.skillName}</span>
                  <p className="text-xs leading-5 text-slate-300">{priority.reason}</p>
                </div>
                {priority.evidenceStale && (
                  <span className="shrink-0 rounded-full border border-amber-300/25 bg-amber-300/10 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                    Evidence stale
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {learningAnalytics && (
        <Panel className="mb-6 rounded-2xl p-5" aria-labelledby="learning-analytics-title">
          <h3 id="learning-analytics-title" className="font-black text-white">Learning activity</h3>
          <p className="mt-1 text-xs text-slate-400">Learning progress tracks activities. Verified means current assessment or demonstration evidence supports the skill; completion alone is not mastery.</p>
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ["Activities", learningAnalytics.totalActivities],
              ["Started", learningAnalytics.activitiesStarted],
              ["Completed", learningAnalytics.activitiesCompleted],
              ["Verified", learningAnalytics.activitiesVerified],
              ["Revalidation", learningAnalytics.needsRevalidation],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <dt className="text-xs text-slate-400">{label}</dt>
                <dd className="mt-1 text-xl font-bold text-white">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-slate-400">
            Assessment attempts: {learningAnalytics.assessmentAttempts}. Skill improvement over time: {learningAnalytics.skillImprovementHistoryAvailable ? `${learningAnalytics.skillImprovementTrends?.length ?? 0} tracked skill${(learningAnalytics.skillImprovementTrends?.length ?? 0) === 1 ? "" : "s"} across multiple analyses.` : "unavailable until at least two comparable career analyses are recorded."}
          </p>
          {learningAnalytics.skillImprovementHistoryAvailable && (learningAnalytics.skillImprovementTrends?.length ?? 0) > 0 && (
            <div className="mt-4">
              <h4 className="text-sm font-semibold text-white">Skill improvement over time</h4>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2" aria-label="Historical skill improvement trends">
                {learningAnalytics.skillImprovementTrends!.slice(0, 6).map((trend) => {
                  const badgeClass =
                    trend.direction === "IMPROVING"
                      ? "border-emerald-300/25 bg-emerald-400/10 text-emerald-200"
                      : trend.direction === "DECLINING"
                        ? "border-rose-300/25 bg-rose-400/10 text-rose-200"
                        : "border-slate-300/20 bg-white/5 text-slate-300";
                  return (
                    <li key={trend.skillName} className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-white">{trend.skillName}</span>
                        <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeClass}`}>
                          {trend.direction.toLowerCase()}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-300">
                        {trend.previousState.toLowerCase().replaceAll("_", " ")} → {trend.currentState.toLowerCase().replaceAll("_", " ")}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {new Date(trend.firstMeasuredAt).toLocaleDateString()} – {new Date(trend.lastMeasuredAt).toLocaleDateString()} ({trend.measurementCount} snapshots)
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <p className="text-sm text-slate-300"><span className="font-semibold text-white">Demonstrated skills:</span> {learningAnalytics.demonstratedSkills.length ? learningAnalytics.demonstratedSkills.join(", ") : "No demonstrated skills recorded in the latest career analysis."}</p>
            <p className="text-sm text-slate-300"><span className="font-semibold text-white">Outstanding gaps:</span> {learningAnalytics.outstandingSkillGaps.length ? learningAnalytics.outstandingSkillGaps.join(", ") : "No missing skills recorded in the latest career analysis."}</p>
          </div>
          {learningAnalytics.assessmentResults.length > 0 && (
            <div className="mt-4">
              <h4 className="text-sm font-semibold text-white">Recent assessment results</h4>
              <ul className="mt-2 space-y-1 text-sm text-slate-300">
                {learningAnalytics.assessmentResults.slice(0, 5).map((result) => (
                  <li key={result.id} className="flex justify-between gap-3">
                    <span>{result.completedAt ? new Date(result.completedAt).toLocaleDateString() : "Completed"}</span>
                    <span>{result.percentage == null ? "Score unavailable" : `${formatScore(result.percentage)}%`}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {learningAnalytics.recentRoadmapActivity.length > 0 && (
            <div className="mt-4">
              <h4 className="text-sm font-semibold text-white">Recent roadmap changes</h4>
              <ul className="mt-2 space-y-2">
                {learningAnalytics.recentRoadmapActivity.slice(0, 5).map((activity) => (
                  <li key={activity.id} className="text-sm text-slate-300">
                    <span className="font-medium text-white">{activity.title}</span> · {activity.status.toLowerCase().replaceAll("_", " ")} · {activity.source.toLowerCase().replaceAll("_", " ")}
                    {activity.verificationState === "NEEDS_REVIEW" && <span className="block text-xs text-amber-200">Linked evidence is stale and needs revalidation.</span>}
                    {activity.verificationState === "VERIFIED" && <span className="block text-xs text-emerald-200">Current evidence supports verification.</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      )}

      <Panel className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-cyan/20 p-4">
        <div><h2 className="font-bold text-ink">Practice with a guided project</h2><p className="mt-1 text-sm text-muted">Browse project guides linked to career roles and skills in your roadmap.</p></div>
        <Link href="/dashboard/projects" className="rounded-xl bg-cyan px-4 py-2.5 text-sm font-semibold text-slate-950 hover:opacity-90">Browse project guides</Link>
      </Panel>

      {error && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
          <button type="button" onClick={() => void loadRoadmap()} className="ml-auto font-semibold underline">Retry</button>
        </div>
      )}

      {loading ? (
        <Panel className="rounded-2xl p-6 text-center text-muted">
          <Loader2 className="mx-auto animate-spin" />
        </Panel>
      ) : roadmap ? (
        <div className="space-y-4">
          {/* Priority spotlight: critical tasks */}
          {(() => {
            const criticalTasks = roadmap.tasks.filter(
              (t) => t.priority === "CRITICAL" && t.status !== "COMPLETED",
            );
            if (criticalTasks.length === 0) return null;
            return (
              <Panel className="rounded-2xl border-rose-400/25 bg-rose-400/[0.06] p-5">
                <div className="mb-4 flex items-center gap-2">
                  <AlertCircle size={16} className="text-rose-300" />
                  <h3 className="font-black text-rose-100">Critical priorities</h3>
                  <span className="text-xs font-mono text-rose-200">
                    {criticalTasks.length} task{criticalTasks.length !== 1 ? "s" : ""}
                  </span>
                </div>
                <div className="space-y-3">
                  {criticalTasks.map((task) => (
                    <TaskRow key={task.id} task={task} onToggle={updateTask} />
                  ))}
                </div>
              </Panel>
            );
          })()}

          {/* Tasks grouped by category */}
          {Object.entries(groupedTasks).map(([category, tasks]) => (
            <Panel key={category} className="rounded-2xl p-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-black capitalize text-white">{category.replaceAll("_", " ").toLowerCase()}</h3>
                <span className="text-xs font-mono text-muted">
                  {tasks.filter((t) => t.status === "COMPLETED").length}/{tasks.length} complete
                </span>
              </div>
              <div className="space-y-3">
                {tasks.map((task) => (
                  <TaskRow key={task.id} task={task} onToggle={updateTask} />
                ))}
              </div>
            </Panel>
          ))}
        </div>
      ) : (
        <Panel className="rounded-2xl p-6 text-center">
          <BrainCircuit className="mx-auto mb-4 text-cyan" size={28} />
          <h3 className="font-bold text-ink">No personalised roadmap yet</h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            Complete your profile and run career analysis first. If you have already done aptitude
            assessments your weak skills will automatically be included.
          </p>
          <Button icon={false} className="mt-5" onClick={generate} disabled={busy}>
            {busy ? "Generating…" : "Generate my roadmap"}
          </Button>
        </Panel>
      )}
    </>
  );
}

// ─── Task row component ────────────────────────────────────────────────────────

function TaskRow({
  task,
  onToggle,
}: {
  task: Task;
  onToggle: (task: Task) => void;
}) {
  const priorityDot = PRIORITY_DOT[task.priority] ?? PRIORITY_DOT["MEDIUM"];

  return (
    <button
      type="button"
      onClick={() => onToggle(task)}
      className="group flex w-full items-start gap-4 rounded-xl border border-white/10 bg-[#142238] p-4 text-left transition-colors hover:border-cyan/40 hover:bg-[#192b44] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan/70"
      aria-label={`${task.status === "COMPLETED" ? "Reopen" : "Complete"} task: ${task.title}`}
      aria-pressed={task.status === "COMPLETED"}
    >
      {task.status === "COMPLETED" ? (
        <CheckCircle2 size={19} className="mt-0.5 shrink-0 text-success" />
      ) : (
        <Circle size={19} className="mt-0.5 shrink-0 text-slate-400 transition-colors group-hover:text-cyan" />
      )}

      <span className="flex-1 min-w-0">
        <span
          className={`block text-sm font-semibold ${
            task.status === "COMPLETED" ? "text-slate-300 line-through" : "text-white"
          }`}
        >
          {/* Priority dot */}
          <span
            className={`mr-2 inline-block h-2 w-2 rounded-full align-middle ${priorityDot}`}
          />
          {task.title}
        </span>

        {task.description && (
          <span className="mt-1.5 block text-sm leading-6 text-slate-300">{task.description}</span>
        )}

        {task.completionCriteria && (
          <span className="mt-1.5 block text-xs leading-5 text-slate-400">
            Done when: {task.completionCriteria}
          </span>
        )}

        {/* Source + verification badges */}
        <span className="mt-2 flex flex-wrap items-center gap-2">
          {task.status !== "COMPLETED" && <SourceBadge source={task.source ?? "CAREER_GAP"} />}
          {task.verificationState === "VERIFIED" && (
            <span className="inline-flex items-center rounded-full border border-emerald-300/25 bg-emerald-300/10 px-2 py-0.5 text-[11px] font-bold text-emerald-200">
              Verified
            </span>
          )}
          {task.verificationState === "NEEDS_REVIEW" && (
            <span className="inline-flex items-center rounded-full border border-amber-300/25 bg-amber-300/10 px-2 py-0.5 text-[11px] font-bold text-amber-200">
              Evidence needs review
            </span>
          )}
        </span>
      </span>
      <span className={`mt-0.5 shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${task.status === "COMPLETED" ? "border-emerald-300/25 bg-emerald-300/10 text-emerald-200" : "border-white/10 bg-white/[0.04] text-slate-300 group-hover:border-cyan/30 group-hover:text-cyan-100"}`}>
        {task.status === "COMPLETED" ? "Completed" : "Mark complete"}
      </span>
    </button>
  );
}
