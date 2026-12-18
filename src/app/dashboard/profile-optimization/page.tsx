"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import ScoreBar from "@/components/ui/score-bar";
import { formatScore } from "@/lib/format-score";
import type {
  ProfileOptimizerProject,
  ProfileOptimizerSkillRow,
  ProfileQualityCategory,
  ProfileQualityReport,
  ProfileQualityStatus,
} from "@/lib/profile-quality-analysis";
import {
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  FileText,
  RefreshCw,
  Save,
  Sparkles,
} from "lucide-react";

type ProjectDraft = {
  description: string;
  problemStatement: string;
  proposedSolution: string;
  outcomes: string;
  learningOutcomes: string;
};

type DraftState = {
  headline: string;
  summary: string;
  showcasedSkillIds: string[];
  projects: Record<string, ProjectDraft>;
};

type SkillSuggestion = {
  skillId: string | null;
  name: string;
  reason: string;
  action: "DECLARE" | "VERIFY" | "DEMONSTRATE";
};

type SuggestionPayload =
  | { kind: "headline" | "summary"; suggestions: string[] }
  | {
      kind: "skills";
      recommendedSkills: SkillSuggestion[];
      skillsToVerify: string[];
      demonstrationIdeas: { skillName: string; projectTitle: string | null; suggestion: string }[];
      guidance: string[];
    }
  | {
      kind: "project";
      projectId: string;
      suggestions: { field: keyof ProjectDraft; text: string; reason: string }[];
      guidance: string[];
    }
  | {
      kind: "career-alignment";
      summary: string;
      improvements: { area: string; title: string; detail: string }[];
    };

const statusStyles: Record<ProfileQualityStatus, string> = {
  STRONG: "border-emerald-300/30 bg-emerald-400/10 text-emerald-200",
  NEEDS_IMPROVEMENT: "border-amber-300/30 bg-amber-400/10 text-amber-200",
  MISSING_DATA: "border-slate-400/25 bg-slate-400/10 text-slate-300",
  NOT_APPLICABLE: "border-slate-400/20 bg-slate-400/5 text-slate-400",
};

const statusLabels: Record<ProfileQualityStatus, string> = {
  STRONG: "Strong",
  NEEDS_IMPROVEMENT: "Needs work",
  MISSING_DATA: "Missing data",
  NOT_APPLICABLE: "Not applicable",
};

const sourceLabels: Record<string, string> = {
  profile: "Profile",
  resume: "Resume",
  portfolio: "Portfolio",
  assessedSkills: "Assessed skills",
};

function projectDraft(project: ProfileOptimizerProject): ProjectDraft {
  return {
    description: project.description ?? "",
    problemStatement: project.problemStatement ?? "",
    proposedSolution: project.proposedSolution ?? "",
    outcomes: project.outcomes.join("\n"),
    learningOutcomes: project.learningOutcomes.join("\n"),
  };
}

function toDrafts(report: ProfileQualityReport): DraftState {
  return {
    headline: report.editable.headline,
    summary: report.editable.summary,
    showcasedSkillIds: [...report.editable.showcasedSkillIds],
    projects: Object.fromEntries(report.editable.projects.map((project) => [project.id, projectDraft(project)])),
  };
}

function lines(value: string) {
  return value.split("\n").map((item) => item.trim()).filter(Boolean).slice(0, 20);
}

function StatusBadge({ status }: { status: ProfileQualityStatus }) {
  return <span className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${statusStyles[status]}`}>{statusLabels[status]}</span>;
}

function Comparison({ label, current, draft }: { label: string; current: string; draft: string }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
        <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Current {label}</div>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-300">{current || "Not provided"}</p>
      </div>
      <div className="rounded-xl border border-cyan-300/20 bg-cyan-400/[0.06] p-4">
        <div className="text-[11px] font-bold uppercase tracking-widest text-cyan-200">Draft {label}</div>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-200">{draft || "Not provided"}</p>
      </div>
    </div>
  );
}

function SkillEvidenceBadge({ skill }: { skill: ProfileOptimizerSkillRow }) {
  const label = skill.evidenceState === "ASSESSED" ? "Assessed" : skill.evidenceState === "DECLARED" ? "Declared" : skill.evidenceState === "UNVERIFIED" ? "Unverified" : "Missing evidence";
  const className = skill.evidenceState === "ASSESSED"
    ? "border-emerald-300/30 bg-emerald-400/10 text-emerald-200"
    : skill.evidenceState === "DECLARED"
      ? "border-cyan-300/30 bg-cyan-400/10 text-cyan-200"
      : "border-amber-300/30 bg-amber-400/10 text-amber-200";
  return <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${className}`}>{label}</span>;
}

export default function ProfileOptimization() {
  const [report, setReport] = useState<ProfileQualityReport | null>(null);
  const [readinessScore, setReadinessScore] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<DraftState | null>(null);
  const [baseline, setBaseline] = useState<DraftState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [suggestions, setSuggestions] = useState<Record<string, SuggestionPayload | null>>({});
  const [selectedRecommendedSkills, setSelectedRecommendedSkills] = useState<Set<string>>(new Set());
  const [activeProjectId, setActiveProjectId] = useState("");

  const loadReport = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/profile-optimizer", { cache: "no-store", signal });
      const payload = (await response.json()) as ProfileQualityReport & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Unable to load profile quality.");
      setReport(payload);
      const nextDrafts = toDrafts(payload);
      setDrafts(nextDrafts);
      setBaseline(nextDrafts);
      setSuggestions({});
      setSelectedRecommendedSkills(new Set());
      setActiveProjectId(payload.editable.projects[0]?.id ?? "");
    } catch (reason) {
      if (signal?.aborted) return;
      setError(reason instanceof Error ? reason.message : "Unable to load profile quality.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadReport(controller.signal));
    return () => controller.abort();
  }, [loadReport]);

  useEffect(() => {
    let active = true;
    fetch("/api/readiness", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("Readiness unavailable")))
      .then((payload: { overallScore?: number; overallScoreAvailable?: boolean }) => {
        if (active && payload.overallScoreAvailable && typeof payload.overallScore === "number") setReadinessScore(payload.overallScore);
      })
      .catch(() => { if (active) setReadinessScore(null); });
    return () => { active = false; };
  }, []);

  const hasUnsavedChanges = useMemo(() => {
    if (!drafts || !baseline) return false;
    return JSON.stringify(drafts) !== JSON.stringify(baseline);
  }, [drafts, baseline]);

  const updateDraft = useCallback((updater: (current: DraftState) => DraftState) => {
    setDrafts((current) => (current ? updater(current) : current));
    setNotice("");
  }, []);

  const requestSuggestion = useCallback(async (kind: "headline" | "summary" | "skills" | "project" | "career-alignment", projectId?: string) => {
    const key = projectId ? `project:${projectId}` : kind;
    setBusy(key);
    setNotice("");
    try {
      const response = await fetch("/api/profile-optimizer/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, projectId }),
      });
      const payload = (await response.json()) as { suggestion?: SuggestionPayload; error?: string };
      if (!response.ok || !payload.suggestion) throw new Error(payload.error ?? "Unable to generate suggestions.");
      setSuggestions((current) => ({ ...current, [key]: payload.suggestion ?? null }));
      if (payload.suggestion.kind === "skills") {
        setSelectedRecommendedSkills(new Set(payload.suggestion.recommendedSkills.map((skill) => skill.skillId).filter((id): id is string => Boolean(id))));
      }
      setNotice("AI suggestions are ready. Review them before applying or saving.");
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Unable to generate suggestions.");
    } finally {
      setBusy("");
    }
  }, []);

  const saveIdentity = async () => {
    if (!drafts) return;
    setBusy("identity");
    setNotice("");
    try {
      const response = await fetch("/api/portfolio", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ headline: drafts.headline, summary: drafts.summary }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Unable to save headline and summary.");
      setNotice("Headline and summary saved to your career portfolio profile.");
      await loadReport();
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Unable to save headline and summary.");
    } finally {
      setBusy("");
    }
  };

  const saveShowcase = async () => {
    if (!drafts) return;
    setBusy("skills");
    setNotice("");
    try {
      const response = await fetch("/api/portfolio", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skillIds: drafts.showcasedSkillIds }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Unable to save skills showcase.");
      setNotice("Portfolio skills showcase saved.");
      await loadReport();
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Unable to save skills showcase.");
    } finally {
      setBusy("");
    }
  };

  const saveProject = async (projectId: string) => {
    const project = drafts?.projects[projectId];
    if (!project) return;
    setBusy(`project-save:${projectId}`);
    setNotice("");
    try {
      const response = await fetch(`/api/portfolio/projects/${encodeURIComponent(projectId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: project.description,
          problemStatement: project.problemStatement,
          proposedSolution: project.proposedSolution,
          outcomes: lines(project.outcomes),
          learningOutcomes: lines(project.learningOutcomes),
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Unable to save project.");
      setNotice("Project evidence saved.");
      await loadReport();
      setActiveProjectId(projectId);
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Unable to save project.");
    } finally {
      setBusy("");
    }
  };

  const addRecommendedSkills = async () => {
    const skillIds = [...selectedRecommendedSkills];
    if (!skillIds.length) return;
    setBusy("add-skills");
    setNotice("");
    try {
      const response = await fetch("/api/profile-optimizer/skills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ skillIds }),
      });
      const payload = (await response.json()) as { added?: { id: string; name: string }[]; error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Unable to add skills.");
      setNotice(payload.added?.length ? `Added ${payload.added.length} skill${payload.added.length === 1 ? "" : "s"} to your declared profile.` : "Those skills were already declared.");
      await loadReport();
    } catch (reason) {
      setNotice(reason instanceof Error ? reason.message : "Unable to add skills.");
    } finally {
      setBusy("");
    }
  };

  const applyHeadlineSuggestion = (value: string) => updateDraft((current) => ({ ...current, headline: value }));
  const applySummarySuggestion = (value: string) => updateDraft((current) => ({ ...current, summary: value }));
  const applyProjectSuggestion = (projectId: string, field: keyof ProjectDraft, value: string) => {
    updateDraft((current) => ({
      ...current,
      projects: {
        ...current.projects,
        [projectId]: { ...current.projects[projectId], [field]: value },
      },
    }));
  };

  if (loading && !report) {
    return (
      <>
        <DashboardHeader title="Profile & Placement Readiness" subtitle="Understand profile quality, placement preparation, and the next improvements to make." />
        <Panel className="rounded-2xl p-5 text-sm text-slate-300">Loading profile quality analysis…</Panel>
      </>
    );
  }

  if (error && !report) {
    return (
      <>
        <DashboardHeader title="Profile & Placement Readiness" subtitle="Understand profile quality, placement preparation, and the next improvements to make." />
        <Panel className="rounded-2xl p-5">
          <p className="text-sm text-rose-200" role="alert">{error}</p>
          <button type="button" onClick={() => void loadReport()} className="mt-4 inline-flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold text-white hover:bg-white/5"><RefreshCw size={15} /> Try again</button>
        </Panel>
      </>
    );
  }

  if (!report || !drafts || !baseline) return null;

  const activeProject = report.editable.projects.find((project) => project.id === activeProjectId) ?? report.editable.projects[0];
  const activeProjectDraft = activeProject ? drafts.projects[activeProject.id] : null;
  const headlineSuggestion = suggestions.headline;
  const summarySuggestion = suggestions.summary;
  const skillsSuggestion = suggestions.skills;
  const alignmentSuggestion = suggestions["career-alignment"];
  const projectSuggestion = activeProject ? suggestions[`project:${activeProject.id}`] : null;
  const portfolioFieldsAvailable = report.schema.portfolioFieldsAvailable;
  const portfolioProjectsAvailable = report.schema.portfolioProjectsAvailable;
  const portfolioSkillsAvailable = report.schema.portfolioSkillsAvailable;
  const identityDirty = drafts.headline !== baseline.headline || drafts.summary !== baseline.summary;
  const showcaseDirty = JSON.stringify(drafts.showcasedSkillIds) !== JSON.stringify(baseline.showcasedSkillIds);
  const projectDirty = (projectId: string) => JSON.stringify(drafts.projects[projectId]) !== JSON.stringify(baseline.projects[projectId]);

  return (
    <>
      <DashboardHeader
        title="Profile & Placement Readiness"
        subtitle="Profile completeness and placement readiness are measured separately. Review profile evidence and preparation progress here."
      />

      <div className="space-y-5">
        <div className="grid gap-5 xl:grid-cols-[0.9fr_0.9fr_1.4fr]">
          <Panel className="rounded-2xl p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs tracking-widest text-slate-400 font-mono">PROFILE QUALITY</div>
                <div className="mt-3 text-5xl font-black text-white">{formatScore(report.score)}%</div>
                <p className="mt-2 text-sm text-slate-400">{report.targetRole ? `Target: ${report.targetRole}` : "Select a target role for role-specific guidance."}</p>
              </div>
              <Sparkles className="text-cyan-300" size={24} />
            </div>
            <div className="mt-5 space-y-4">
              {report.categories.map((category) => <ScoreBar key={category.key} label={category.label} value={category.score} />)}
            </div>
            <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="text-xs font-bold uppercase tracking-widest text-slate-400">Evidence sources</div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                {Object.entries(report.sources).map(([source, available]) => (
                  <div key={source} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2">
                    <span className="text-slate-300">{sourceLabels[source] ?? source}</span>
                    <span className={available ? "text-emerald-300" : "text-slate-500"}>{available ? "Available" : "Missing"}</span>
                  </div>
                ))}
              </div>
            </div>
          </Panel>

          <Panel className="rounded-2xl p-5">
            <div className="text-xs tracking-widest text-slate-400 font-mono">PLACEMENT READINESS</div>
            <div className="mt-3 text-5xl font-black text-white">{readinessScore === null ? "—" : `${formatScore(readinessScore)}%`}</div>
            <p className="mt-2 text-sm text-slate-400">Based on current career, skills, resume, aptitude, interview, learning, and project evidence.</p>
            <Link href="/dashboard/analytics" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-cyan-200 hover:text-white">View readiness history <ArrowRight size={14} /></Link>
          </Panel>

          <Panel className="rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs tracking-widest text-slate-400 font-mono">QUALITY BREAKDOWN</div>
                <h2 className="mt-2 text-xl font-bold text-white">Category analysis</h2>
              </div>
              <button type="button" onClick={() => void loadReport()} className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm font-semibold text-white hover:bg-white/5"><RefreshCw size={15} /> Refresh</button>
            </div>
            <div className="mt-5 grid gap-3 md:grid-cols-2">
              {report.categories.map((category) => <CategoryCard key={category.key} category={category} />)}
            </div>
            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-white/10 p-4">
                <div className="text-sm font-bold text-white">Profile strengths</div>
                <ul className="mt-3 space-y-2 text-sm text-slate-300">
                  {report.strengths.length ? report.strengths.map((item) => <li key={item} className="flex gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-300" />{item}</li>) : <li className="text-slate-500">No strong areas detected yet.</li>}
                </ul>
              </div>
              <div className="rounded-xl border border-white/10 p-4">
                <div className="text-sm font-bold text-white">Missing evidence</div>
                <ul className="mt-3 space-y-2 text-sm text-slate-300">
                  {report.missingEvidence.length ? report.missingEvidence.map((item) => <li key={item} className="flex gap-2"><CircleAlert size={16} className="mt-0.5 shrink-0 text-amber-300" />{item}</li>) : <li className="text-slate-500">No major evidence gaps detected.</li>}
                </ul>
              </div>
            </div>
          </Panel>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
          <div className="text-sm text-slate-300">
            {hasUnsavedChanges ? "You have unsaved optimizer changes." : "All optimizer drafts match the saved profile."}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!hasUnsavedChanges} onClick={() => { setDrafts(baseline); setNotice("Draft changes discarded."); }} className="rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold text-slate-200 disabled:opacity-40">Discard changes</button>
            <button type="button" disabled={!identityDirty || !portfolioFieldsAvailable} onClick={() => void saveIdentity()} className="inline-flex items-center gap-2 rounded-xl bg-cyan-300 px-4 py-2 text-sm font-bold text-slate-950 disabled:opacity-40"><Save size={15} />{busy === "identity" ? "Saving…" : "Save headline & summary"}</button>
          </div>
        </div>
        {!portfolioFieldsAvailable && <p className="text-sm text-amber-200">Headline and summary saving is unavailable until the Phase 6 portfolio schema migration is applied.</p>}
        {notice && <p role="status" className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-slate-200">{notice}</p>}

        <div className="grid gap-5 xl:grid-cols-2">
          <Panel className="rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs tracking-widest text-slate-400 font-mono">AI HEADLINE</div>
                <h2 className="mt-2 text-xl font-bold text-white">Professional headline</h2>
              </div>
              <button type="button" disabled={busy === "headline"} onClick={() => void requestSuggestion("headline")} className="inline-flex items-center gap-2 rounded-xl border border-cyan-300/30 bg-cyan-400/10 px-3 py-2 text-sm font-semibold text-cyan-100 disabled:opacity-50"><Sparkles size={15} />{busy === "headline" ? "Generating…" : "Generate"}</button>
            </div>
            <label className="mt-4 block text-sm font-semibold text-slate-200">Headline draft
              <input maxLength={120} value={drafts.headline} onChange={(event) => updateDraft((current) => ({ ...current, headline: event.target.value }))} className="mt-2 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 font-normal text-white" placeholder="e.g. Final-year computer engineering student building full-stack placement projects" />
            </label>
            {headlineSuggestion?.kind === "headline" && <SuggestionList items={headlineSuggestion.suggestions} onUse={applyHeadlineSuggestion} />}
            <div className="mt-5"><Comparison label="headline" current={report.editable.headline} draft={drafts.headline} /></div>
          </Panel>

          <Panel className="rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs tracking-widest text-slate-400 font-mono">AI SUMMARY</div>
                <h2 className="mt-2 text-xl font-bold text-white">Professional summary</h2>
              </div>
              <button type="button" disabled={busy === "summary"} onClick={() => void requestSuggestion("summary")} className="inline-flex items-center gap-2 rounded-xl border border-cyan-300/30 bg-cyan-400/10 px-3 py-2 text-sm font-semibold text-cyan-100 disabled:opacity-50"><Sparkles size={15} />{busy === "summary" ? "Generating…" : "Generate"}</button>
            </div>
            <label className="mt-4 block text-sm font-semibold text-slate-200">Summary draft
              <textarea maxLength={1200} rows={8} value={drafts.summary} onChange={(event) => updateDraft((current) => ({ ...current, summary: event.target.value }))} className="mt-2 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 font-normal leading-relaxed text-white" placeholder="Summarize your target direction, skills, and evidence-backed projects." />
            </label>
            {summarySuggestion?.kind === "summary" && <SuggestionList items={summarySuggestion.suggestions} onUse={applySummarySuggestion} />}
            <div className="mt-5"><Comparison label="summary" current={report.editable.summary} draft={drafts.summary} /></div>
          </Panel>
        </div>

        <div className="grid gap-5 xl:grid-cols-[1fr_1.1fr]">
          <Panel className="rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs tracking-widest text-slate-400 font-mono">SKILL EVIDENCE</div>
                <h2 className="mt-2 text-xl font-bold text-white">Skill coverage</h2>
              </div>
              <button type="button" disabled={busy === "skills"} onClick={() => void requestSuggestion("skills")} className="inline-flex items-center gap-2 rounded-xl border border-cyan-300/30 bg-cyan-400/10 px-3 py-2 text-sm font-semibold text-cyan-100 disabled:opacity-50"><Sparkles size={15} />{busy === "skills" ? "Analyzing…" : "AI analysis"}</button>
            </div>
            <div className="mt-4 max-h-[520px] space-y-2 overflow-y-auto pr-1">
              {report.skills.length ? report.skills.map((skill) => (
                <div key={`${skill.skillId}-${skill.name}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-white">{skill.name}</div>
                    <div className="mt-0.5 text-xs text-slate-400">{skill.sources.length ? skill.sources.join(" · ") : "No external evidence"}{skill.measuredScore != null ? ` · ${formatScore(skill.measuredScore)}% assessed` : ""}</div>
                  </div>
                  <div className="flex items-center gap-2"><SkillEvidenceBadge skill={skill} />{skill.required && <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-300">Required</span>}</div>
                </div>
              )) : <p className="text-sm text-slate-400">No skill evidence is available yet.</p>}
            </div>
            <div className="mt-5 rounded-xl border border-white/10 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-white">Portfolio skills showcase</div>
                  <p className="mt-1 text-xs text-slate-400">Choose which declared skills appear prominently on your public portfolio.</p>
                </div>
                {!portfolioSkillsAvailable && <span className="rounded-full border border-amber-300/30 bg-amber-400/10 px-3 py-1 text-xs font-bold text-amber-200">Schema pending</span>}
              </div>
              {report.editable.skills.length ? (
                <div className="mt-3 grid max-h-56 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                  {report.editable.skills.map((skill) => (
                    <label key={skill.id} className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-200">
                      <input
                        type="checkbox"
                        checked={drafts.showcasedSkillIds.includes(skill.id)}
                        onChange={(event) => updateDraft((current) => ({
                          ...current,
                          showcasedSkillIds: event.target.checked
                            ? [...current.showcasedSkillIds, skill.id]
                            : current.showcasedSkillIds.filter((id) => id !== skill.id),
                        }))}
                      />
                      <span>{skill.name}</span>
                    </label>
                  ))}
                </div>
              ) : <p className="mt-3 text-sm text-slate-400">Declare skills in your profile before choosing a showcase.</p>}
              <button type="button" disabled={!showcaseDirty || !portfolioSkillsAvailable} onClick={() => void saveShowcase()} className="mt-3 inline-flex items-center gap-2 rounded-lg bg-cyan-300 px-3 py-2 text-xs font-bold text-slate-950 disabled:opacity-40"><Save size={14} />{busy === "skills" ? "Saving…" : "Save showcase"}</button>
            </div>
            {skillsSuggestion?.kind === "skills" && (
              <div className="mt-5 space-y-4 rounded-xl border border-cyan-300/20 bg-cyan-400/[0.05] p-4">
                {skillsSuggestion.recommendedSkills.length > 0 && (
                  <div>
                    <div className="text-sm font-bold text-white">Recommended declarations</div>
                    <div className="mt-2 space-y-2">
                      {skillsSuggestion.recommendedSkills.map((skill) => (
                        <label key={`${skill.skillId ?? skill.name}-${skill.name}`} className="flex items-start gap-2 text-sm text-slate-200">
                          <input type="checkbox" disabled={!skill.skillId} checked={skill.skillId ? selectedRecommendedSkills.has(skill.skillId) : false} onChange={(event) => setSelectedRecommendedSkills((current) => { const next = new Set(current); if (event.target.checked && skill.skillId) next.add(skill.skillId); else if (skill.skillId) next.delete(skill.skillId); return next; })} />
                          <span><span className="font-semibold">{skill.name}</span>{skill.skillId ? "" : " · unavailable in catalog"}<span className="block text-xs text-slate-400">{skill.reason}</span></span>
                        </label>
                      ))}
                    </div>
                    <button type="button" disabled={!selectedRecommendedSkills.size || busy === "add-skills"} onClick={() => void addRecommendedSkills()} className="mt-3 inline-flex items-center gap-2 rounded-lg bg-cyan-300 px-3 py-2 text-xs font-bold text-slate-950 disabled:opacity-40"><Save size={14} />{busy === "add-skills" ? "Adding…" : "Add selected skills"}</button>
                  </div>
                )}
                {skillsSuggestion.skillsToVerify.length > 0 && <div><div className="text-sm font-bold text-white">Verify declared-only skills</div><p className="mt-1 text-sm text-slate-300">{skillsSuggestion.skillsToVerify.join(", ")}</p></div>}
                {skillsSuggestion.demonstrationIdeas.length > 0 && <div><div className="text-sm font-bold text-white">Demonstrate through projects</div><ul className="mt-2 space-y-2 text-sm text-slate-300">{skillsSuggestion.demonstrationIdeas.map((idea, index) => <li key={`${idea.skillName}-${index}`}><span className="font-semibold text-white">{idea.skillName}</span>{idea.projectTitle ? ` in ${idea.projectTitle}` : ""}: {idea.suggestion}</li>)}</ul></div>}
                {skillsSuggestion.guidance.length > 0 && <ul className="space-y-1 text-sm text-slate-300">{skillsSuggestion.guidance.map((item) => <li key={item}>• {item}</li>)}</ul>}
              </div>
            )}
          </Panel>

          <Panel className="rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs tracking-widest text-slate-400 font-mono">PROJECT EVIDENCE</div>
                <h2 className="mt-2 text-xl font-bold text-white">Portfolio project editor</h2>
              </div>
              {!portfolioProjectsAvailable && <span className="rounded-full border border-amber-300/30 bg-amber-400/10 px-3 py-1 text-xs font-bold text-amber-200">Schema pending</span>}
            </div>
            {report.editable.projects.length ? (
              <>
                <div className="mt-4 flex flex-wrap gap-2">
                  {report.editable.projects.map((project) => <button key={project.id} type="button" onClick={() => setActiveProjectId(project.id)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${activeProject?.id === project.id ? "border-cyan-300/40 bg-cyan-400/15 text-cyan-100" : "border-white/10 text-slate-300 hover:bg-white/5"}`}>{project.title}</button>)}
                </div>
                {activeProject && activeProjectDraft && (
                  <div className="mt-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-3">
                      <div>
                        <div className="font-bold text-white">{activeProject.title}</div>
                        <div className="text-xs text-slate-400">{activeProject.status.replaceAll("_", " ")}{activeProject.featured ? " · Featured" : ""}{activeProject.isPublic ? "" : " · Private"}</div>
                      </div>
                      <button type="button" disabled={busy === `project:${activeProject.id}`} onClick={() => void requestSuggestion("project", activeProject.id)} className="inline-flex items-center gap-2 rounded-lg border border-cyan-300/30 bg-cyan-400/10 px-3 py-2 text-xs font-semibold text-cyan-100 disabled:opacity-50"><Sparkles size={14} />{busy === `project:${activeProject.id}` ? "Generating…" : "AI suggestions"}</button>
                    </div>
                    {projectSuggestion?.kind === "project" && (
                      <div className="space-y-2 rounded-xl border border-cyan-300/20 bg-cyan-400/[0.05] p-4">
                        <div className="text-sm font-bold text-white">Suggested improvements</div>
                        {projectSuggestion.suggestions.map((suggestion, index) => (
                          <div key={`${suggestion.field}-${index}`} className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                            <div className="flex items-center justify-between gap-3"><span className="text-xs font-bold uppercase tracking-widest text-cyan-200">{suggestion.field.replace(/([A-Z])/g, " $1")}</span><button type="button" onClick={() => applyProjectSuggestion(activeProject.id, suggestion.field, suggestion.text)} className="text-xs font-bold text-cyan-200 hover:text-cyan-100">Use suggestion</button></div>
                            <p className="mt-2 whitespace-pre-wrap text-sm text-slate-300">{suggestion.text}</p>
                            <p className="mt-1 text-xs text-slate-500">{suggestion.reason}</p>
                          </div>
                        ))}
                        {projectSuggestion.guidance.map((item) => <p key={item} className="text-sm text-slate-300">• {item}</p>)}
                      </div>
                    )}
                    <ProjectField label="Description" value={activeProjectDraft.description} current={activeProject.description ?? ""} onChange={(value) => applyProjectSuggestion(activeProject.id, "description", value)} />
                    <ProjectField label="Problem statement" value={activeProjectDraft.problemStatement} current={activeProject.problemStatement ?? ""} onChange={(value) => applyProjectSuggestion(activeProject.id, "problemStatement", value)} />
                    <ProjectField label="Proposed solution" value={activeProjectDraft.proposedSolution} current={activeProject.proposedSolution ?? ""} onChange={(value) => applyProjectSuggestion(activeProject.id, "proposedSolution", value)} />
                    <ProjectField label="Outcomes (one per line)" value={activeProjectDraft.outcomes} current={activeProject.outcomes.join("\n")} onChange={(value) => applyProjectSuggestion(activeProject.id, "outcomes", value)} />
                    <ProjectField label="Learning outcomes (one per line)" value={activeProjectDraft.learningOutcomes} current={activeProject.learningOutcomes.join("\n")} onChange={(value) => applyProjectSuggestion(activeProject.id, "learningOutcomes", value)} />
                    <button type="button" disabled={busy === `project-save:${activeProject.id}` || !projectDirty(activeProject.id)} onClick={() => void saveProject(activeProject.id)} className="inline-flex items-center gap-2 rounded-xl bg-cyan-300 px-4 py-2 text-sm font-bold text-slate-950 disabled:opacity-40"><Save size={15} />{busy === `project-save:${activeProject.id}` ? "Saving…" : "Save project evidence"}</button>
                  </div>
                )}
              </>
            ) : (
              <div className="mt-4 rounded-xl border border-white/10 p-5 text-sm text-slate-400">No portfolio projects are available yet. Add projects in the Career Portfolio module, then return here to optimize their evidence.</div>
            )}
          </Panel>
        </div>

        <Panel className="rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs tracking-widest text-slate-400 font-mono">CAREER ALIGNMENT</div>
              <h2 className="mt-2 text-xl font-bold text-white">Target-role recommendations</h2>
            </div>
            <button type="button" disabled={busy === "career-alignment"} onClick={() => void requestSuggestion("career-alignment")} className="inline-flex items-center gap-2 rounded-xl border border-cyan-300/30 bg-cyan-400/10 px-3 py-2 text-sm font-semibold text-cyan-100 disabled:opacity-50"><Sparkles size={15} />{busy === "career-alignment" ? "Analyzing…" : "Generate alignment plan"}</button>
          </div>
          <div className="mt-5 grid gap-5 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-white">Recommended actions</h3>
              {report.recommendations.length ? report.recommendations.slice(0, 6).map((item) => (
                <Link key={item.id} href={item.href} className="block rounded-xl border border-white/10 p-4 transition hover:border-cyan-300/40">
                  <div className="flex items-center justify-between gap-3"><span className="font-semibold text-white">{item.title}</span><span className={`text-xs font-bold ${item.severity === "HIGH" ? "text-rose-300" : item.severity === "MEDIUM" ? "text-amber-300" : "text-slate-400"}`}>{item.severity}</span></div>
                  <p className="mt-1 text-sm leading-relaxed text-slate-400">{item.detail}</p>
                </Link>
              )) : <p className="text-sm text-slate-400">No priority actions detected.</p>}
            </div>
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-white">AI alignment plan</h3>
              {alignmentSuggestion?.kind === "career-alignment" ? (
                <div className="rounded-xl border border-cyan-300/20 bg-cyan-400/[0.05] p-4">
                  <p className="text-sm leading-relaxed text-slate-200">{alignmentSuggestion.summary}</p>
                  <div className="mt-4 space-y-2">
                    {alignmentSuggestion.improvements.map((item, index) => (
                      <div key={`${item.title}-${index}`} className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                        <div className="flex items-center justify-between gap-3"><span className="text-sm font-bold text-white">{item.title}</span><span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-400">{item.area}</span></div>
                        <p className="mt-1 text-sm text-slate-300">{item.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-white/10 p-4 text-sm text-slate-400">Generate an AI alignment plan to compare your current profile with {report.targetRole ?? "your target role"}.</div>
              )}
            </div>
          </div>
        </Panel>

        <Panel className="rounded-2xl p-5">
          <div className="flex items-center gap-3"><FileText className="text-cyan-300" size={20} /><div><h2 className="text-lg font-bold text-white">Connected modules</h2><p className="text-sm text-slate-400">Use the modules below when an optimizer recommendation points to another evidence source.</p></div></div>
          <div className="mt-4 flex flex-wrap gap-2">
            {[
              ["Career Fit", "/dashboard/career"],
              ["Skill Gaps", "/dashboard/skills"],
              ["Learning Roadmap", "/dashboard/roadmap"],
              ["Resume Review", "/dashboard/resume"],
              ["Career Portfolio", "/dashboard/portfolio"],
              ["AI Mentor", "/dashboard/mentor"],
              ["Action Center", "/dashboard/placement-preparation"],
            ].map(([label, href]) => <Link key={href} href={href} className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-sm font-semibold text-slate-200 hover:border-cyan-300/40 hover:text-cyan-100">{label}<ArrowRight size={14} /></Link>)}
          </div>
        </Panel>
      </div>
    </>
  );
}

function CategoryCard({ category }: { category: ProfileQualityCategory }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-sm font-bold text-white">{category.label}</div>
          <div className="mt-1 text-xs text-slate-400">{category.summary}</div>
        </div>
        <StatusBadge status={category.status} />
      </div>
      <div className="mt-3"><ScoreBar label="Score" value={category.score} /></div>
      <div className="mt-3 flex flex-wrap gap-2">
        {category.metrics.slice(0, 3).map((metric) => <span key={metric.label} className="rounded-full border border-white/10 px-2 py-1 text-[11px] text-slate-300">{metric.label}: {metric.value}</span>)}
      </div>
      {category.issues[0] && <p className="mt-3 text-xs leading-relaxed text-slate-400">Top issue: {category.issues[0].title}</p>}
    </div>
  );
}

function SuggestionList({ items, onUse }: { items: string[]; onUse: (value: string) => void }) {
  return (
    <div className="mt-4 space-y-2">
      {items.map((item, index) => (
        <div key={`${item}-${index}`} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-200">{item}</p>
          <button type="button" onClick={() => onUse(item)} className="mt-2 text-xs font-bold text-cyan-200 hover:text-cyan-100">Use this suggestion</button>
        </div>
      ))}
    </div>
  );
}

function ProjectField({ label, value, current, onChange }: { label: string; value: string; current: string; onChange: (value: string) => void }) {
  return (
    <label className="block text-sm font-semibold text-slate-200">{label}
      <textarea rows={label.includes("line") ? 4 : 3} value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 font-normal leading-relaxed text-white" />
      {current !== value && <span className="mt-1 block text-xs font-normal text-amber-200">Unsaved draft differs from the saved value.</span>}
    </label>
  );
}
