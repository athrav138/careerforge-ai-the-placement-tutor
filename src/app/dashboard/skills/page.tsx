"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpenCheck, ChartNoAxesCombined, RefreshCw, ShieldAlert, Target } from "lucide-react";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import { formatScore } from "@/lib/format-score";
import type { SkillAnalysisRow, SkillGapAnalysis } from "@/lib/skill-gap-analysis";
import { getSkillGapViewState } from "@/lib/skill-gap-view";

type SkillAnalysisPayload = {
  careerAnalysisId: string | null;
  careerRoleId: string | null;
  careerTitle: string | null;
  createdAt: string | null;
  result: SkillGapAnalysis;
  assessmentHistory: {
    attemptId: string;
    skillId: string;
    skillName: string;
    assessedAt: string;
    attemptedQuestions: number;
    correctAnswers: number;
    accuracy: number;
  }[];
} | null;

const priorityStyle: Record<SkillAnalysisRow["priority"], string> = {
  HIGH: "border-rose-300/25 bg-rose-300/10 text-rose-100",
  MEDIUM: "border-amber-300/25 bg-amber-300/10 text-amber-100",
  LOW: "border-emerald-300/25 bg-emerald-300/10 text-emerald-100",
  ASSESSMENT_NEEDED: "border-sky-300/25 bg-sky-300/10 text-sky-100",
};

const severityLabel: Record<SkillAnalysisRow["severity"], string> = {
  NONE: "No measured gap",
  LOW: "Low gap",
  MEDIUM: "Medium gap",
  HIGH: "High gap",
  UNVERIFIED: "Unverified",
  NOT_REQUIRED: "Not role-required",
};

export default function Skills() {
  const [analysis, setAnalysis] = useState<SkillAnalysisPayload>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const requestAnalysis = useCallback(async () => {
    const response = await fetch("/api/skills/analysis", { cache: "no-store" });
    const payload = await response.json() as { analysis?: SkillAnalysisPayload; error?: string };
    if (!response.ok) throw new Error(payload.error ?? "Unable to load your skill analysis. Please try again.");
    return payload.analysis ?? null;
  }, []);

  const loadAnalysis = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setAnalysis(await requestAnalysis());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load your skill analysis.");
    } finally {
      setLoading(false);
    }
  }, [requestAnalysis]);

  const refreshAnalysis = useCallback(async () => {
    setRefreshing(true);
    setError("");
    try {
      setAnalysis(await requestAnalysis());
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : "Unable to refresh your skill analysis.");
    } finally {
      setRefreshing(false);
    }
  }, [requestAnalysis]);

  useEffect(() => {
    let active = true;
    requestAnalysis()
      .then((payload) => { if (active) { setAnalysis(payload); setError(""); } })
      .catch((loadError: unknown) => { if (active) setError(loadError instanceof Error ? loadError.message : "Unable to load your skill analysis."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [requestAnalysis]);

  const skills = analysis?.result.skills ?? [];
  const required = skills.filter((skill) => skill.required);
  const priorities = required.filter((skill) => skill.priority !== "LOW");
  const viewState = getSkillGapViewState({ loading, error: Boolean(error) && analysis === null, hasData: analysis !== null });

  return (
    <>
      <DashboardHeader title="Skill gap analysis" subtitle="See what you have declared, what assessments demonstrate, and what your selected career requires." />

      {viewState === "loading" ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Loading skill analysis">
          {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-28 animate-pulse rounded-2xl border border-white/10 bg-white/5" />)}
          <div className="h-72 animate-pulse rounded-2xl border border-white/10 bg-white/5 sm:col-span-2 xl:col-span-4" />
        </div>
      ) : viewState === "error" ? (
        <Panel className="rounded-2xl p-6">
          <p className="font-semibold text-rose-200">{error}</p>
          <button type="button" onClick={() => { setLoading(true); void loadAnalysis(); }} className="mt-4 inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-sm text-white hover:bg-white/5">
            <RefreshCw size={15} /> Retry
          </button>
        </Panel>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard label="Target role" value={analysis?.careerTitle ?? "Not selected"} detail={analysis?.createdAt ? `Analysis from ${formatDate(analysis.createdAt)}` : "Run a career analysis to compare requirements."} icon={<Target size={18} />} />
            <SummaryCard label="Role skills" value={String(analysis?.result.requiredSkillCount ?? 0)} detail="Requirements in the current role analysis" icon={<BookOpenCheck size={18} />} />
            <SummaryCard label="Assessed coverage" value={analysis?.result.coveragePercentage == null ? "Not measured" : `${analysis.result.coveragePercentage}%`} detail={`${analysis?.result.assessedRequiredSkillCount ?? 0} of ${analysis?.result.requiredSkillCount ?? 0} role skills assessed`} icon={<ChartNoAxesCombined size={18} />} />
            <SummaryCard label="High priority" value={String(analysis?.result.highPriorityCount ?? 0)} detail={`${required.filter((skill) => !skill.assessed).length} role skills still unassessed`} icon={<ShieldAlert size={18} />} />
          </div>

          <Panel className="rounded-2xl border-sky-300/15 bg-sky-300/[0.04] p-4">
            <p className="text-sm leading-6 text-sky-50">This page calculates a fresh view from your latest profile, assessment, and role evidence; it does not confirm whether a saved row was written. When saved, SkillGap holds one current state per student, role, and skill, not history for each analysis. Assessment percentages show accuracy on attempted questions; they do not by themselves prove practical or workplace competence. A declared skill without assessment evidence stays unassessed.</p>
          </Panel>

          {viewState === "empty" || (!analysis?.careerAnalysisId && skills.length === 0) ? (
            <Panel className="rounded-2xl p-7 text-center">
              <h2 className="text-xl font-bold text-white">{analysis?.careerTitle ? `Analyze ${analysis.careerTitle} requirements` : "Start with your skills and target role"}</h2>
              <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate-300">Add skills to your profile and run a career analysis. Declaring a skill records it on your profile; an assessment is needed to measure proficiency.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <Link href="/dashboard/profile" className="rounded-xl bg-cyan px-4 py-2.5 text-sm font-semibold text-slate-950">Update profile</Link>
                <Link href="/dashboard/career" className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold text-white">Analyze a career <ArrowRight size={15} /></Link>
              </div>
            </Panel>
          ) : (
            <>
              <Panel className="rounded-2xl p-5">
                <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold tracking-[0.18em] text-cyan">SKILL EVIDENCE</p>
                    <h2 className="mt-2 text-xl font-bold text-white">Your skill matrix</h2>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => void refreshAnalysis()} disabled={refreshing} className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm text-white hover:bg-white/5 disabled:cursor-wait disabled:opacity-60" aria-label="Refresh skill analysis">
                      <RefreshCw size={14} className={refreshing ? "animate-spin" : undefined} /> {refreshing ? "Refreshing…" : "Refresh analysis"}
                    </button>
                    <Link href="/dashboard/aptitude" className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm text-white hover:bg-white/5">Take an assessment <ArrowRight size={14} /></Link>
                    <Link href="/dashboard/roadmap" className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm text-white hover:bg-white/5">Open roadmap <ArrowRight size={14} /></Link>
                  </div>
                </div>

                {error && <p role="status" className="mb-4 rounded-xl border border-rose-300/20 bg-rose-300/5 px-3 py-2 text-sm text-rose-200">{error}</p>}

                {skills.length ? (
                  <div className="grid gap-3 lg:grid-cols-2">
                    {skills.map((skill) => <SkillCard key={skill.skillId} skill={skill} history={analysis?.assessmentHistory.filter((item) => item.skillId === skill.skillId) ?? []} />)}
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed border-white/15 p-5 text-sm text-slate-300">No declared skills, assessments, or role requirements are available yet.</p>
                )}
              </Panel>

              {priorities.length > 0 && (
                <Panel className="rounded-2xl p-5">
                  <p className="text-xs font-semibold tracking-[0.18em] text-cyan">NEXT ACTIONS</p>
                  <h2 className="mt-2 text-xl font-bold text-white">Learning priorities</h2>
                  <ul className="mt-4 grid gap-3 md:grid-cols-2">
                    {priorities.map((skill) => (
                      <li key={skill.skillId} className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
                        <div className="min-w-0">
                          <p className="break-words font-semibold text-white">{skill.name}</p>
                          <p className="mt-1 text-xs text-slate-400">{skill.priority === "ASSESSMENT_NEEDED" ? "Measure proficiency before calling this a gap." : `${severityLabel[skill.severity]}${skill.gapPoints == null ? "" : ` · ${formatScore(skill.gapPoints)} points`}`}</p>
                        </div>
                        <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${priorityStyle[skill.priority]}`}>{skill.priority === "ASSESSMENT_NEEDED" ? "Assessment needed" : `${skill.priority.toLowerCase()} priority`}</span>
                      </li>
                    ))}
                  </ul>
                </Panel>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}

function SummaryCard({ label, value, detail, icon }: { label: string; value: string; detail: string; icon: React.ReactNode }) {
  return (
    <Panel className="min-w-0 rounded-2xl p-4">
      <div className="flex items-center justify-between gap-3 text-slate-300"><p className="text-xs font-semibold uppercase tracking-wider">{label}</p><span className="text-cyan">{icon}</span></div>
      <p className="mt-3 break-words text-2xl font-black text-white">{value}</p>
      <p className="mt-1 break-words text-xs leading-5 text-slate-400">{detail}</p>
    </Panel>
  );
}

function SkillCard({ skill, history }: { skill: SkillAnalysisRow; history: NonNullable<SkillAnalysisPayload>["assessmentHistory"] }) {
  const orderedHistory = [...history].sort((a, b) => new Date(a.assessedAt).getTime() - new Date(b.assessedAt).getTime());
  const trend = orderedHistory.length > 1 ? orderedHistory[orderedHistory.length - 1].accuracy - orderedHistory[0].accuracy : null;
  return (
    <article className="min-w-0 rounded-2xl border border-white/10 bg-slate-950/45 p-4">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="break-words text-base font-bold text-white">{skill.name}</h3>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {skill.declared && <EvidencePill>Declared{skill.declaredLevel ? ` · ${skill.declaredLevel.toLowerCase()}` : ""}{skill.declaredSources.length > 1 ? ` · ${skill.declaredSources.filter((source) => source !== "PROFILE").map((source) => source.replace(/_/g, " ").toLowerCase()).join(", ")}` : ""}</EvidencePill>}
            {skill.assessed && <EvidencePill>Assessed</EvidencePill>}
            {skill.demonstrated && <EvidencePill>Demonstrated · {skill.demonstrationSources.join(", ").replace(/_/g, " ").toLowerCase()}</EvidencePill>}
            {skill.required && <EvidencePill>Role required</EvidencePill>}
          </div>
        </div>
        <span className={`max-w-full rounded-full border px-2.5 py-1 text-[11px] font-semibold ${priorityStyle[skill.priority]}`}>
          {skill.priority === "ASSESSMENT_NEEDED" ? "Assessment needed" : `${skill.priority.toLowerCase()} priority`}
        </span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-white/[0.035] p-3">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Measured proficiency</p>
          {skill.assessed ? (
            <><p className="mt-1 font-bold text-white">{formatScore(skill.measuredScore ?? 0)}% · {skill.proficiency?.toLowerCase()}</p><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-cyan" style={{ width: `${Math.max(0, Math.min(100, skill.measuredScore ?? 0))}%` }} /></div><p className="mt-1 text-[11px] text-slate-400">Question accuracy · {skill.assessmentCount} distinct attempt{skill.assessmentCount === 1 ? "" : "s"}</p></>
          ) : <p className="mt-1 text-sm text-slate-300">Not assessed</p>}
        </div>
        <div className="rounded-xl bg-white/[0.035] p-3">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Career requirement</p>
          {skill.required ? (
            <><p className="mt-1 font-bold text-white">{skill.requirementVerifiedAt && (skill.requiredProficiency || skill.requiredScore != null) ? `${skill.requiredProficiency?.toLowerCase() ?? "Unspecified"}${skill.requiredScore == null ? "" : ` · ${skill.requiredScore}% minimum`}` : "Requirement level not verified."}</p><p className="mt-1 break-words text-xs text-slate-400">Source: {skill.requirementSource?.replace(/_/g, " ").toLowerCase() ?? "not recorded"} ({skill.requirementVerifiedAt ? "verified" : "unverified"})</p></>
          ) : <p className="mt-1 text-sm text-slate-300">Not required for the selected role</p>}
        </div>
      </div>

      {skill.required && <p className="mt-3 text-xs text-slate-300">Evidence status: <span className="font-semibold text-white">{skill.evidenceStatus.replace(/_/g, " ").toLowerCase()}</span> · Gap status: <span className="font-semibold text-white">{severityLabel[skill.severity]}</span>{skill.gapPoints != null && ` · ${formatScore(skill.gapPoints)} percentage points`}</p>}

      {(skill.required && skill.priority !== "LOW") && <Link href={`/dashboard/projects?skillName=${encodeURIComponent(skill.name)}`} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-cyan hover:underline">Find projects for this skill <ArrowRight size={13} /></Link>}

      {orderedHistory.length > 0 && (
        <details className="mt-3 rounded-xl border border-white/10 px-3 py-2">
          <summary className="cursor-pointer text-xs font-semibold text-slate-200">Assessment history ({orderedHistory.length}){trend !== null && <span className={`ml-2 ${trend > 0 ? "text-emerald-200" : trend < 0 ? "text-amber-200" : "text-slate-400"}`}>{trend > 0 ? "+" : ""}{trend.toFixed(2)} pp since first attempt</span>}</summary>
          <ul className="mt-3 space-y-2">
            {[...orderedHistory].reverse().slice(0, 5).map((attempt) => (
              <li key={attempt.attemptId} className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-slate-300">
                <span>{formatDate(attempt.assessedAt)} · {attempt.correctAnswers}/{attempt.attemptedQuestions} correct</span>
                <span className="font-mono text-white">{formatScore(attempt.accuracy)}%</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}

function EvidencePill({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] font-medium text-slate-300">{children}</span>;
}

function formatDate(value: string) {
  return new Date(value).toISOString().slice(0, 10);
}
