"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Panel from "@/components/ui/panel";
import { formatScore } from "@/lib/format-score";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Compass,
  ExternalLink,
  FileSearch,
  FolderKanban,
  Info,
  Layers,
  Map,
  PlusCircle,
  ShieldAlert,
  Sparkles,
  Target,
  UserCheck,
} from "lucide-react";
import type { ResumeAnalysisPayload } from "./resume-types";
import type { RecommendationPriority } from "@/lib/resume-analysis";

const PRIORITY_STYLES: Record<RecommendationPriority, { badge: string; label: string }> = {
  CRITICAL: { badge: "border-rose-300/35 bg-rose-400/15 text-rose-100", label: "Critical" },
  HIGH: { badge: "border-amber-300/35 bg-amber-400/15 text-amber-100", label: "High priority" },
  MEDIUM: { badge: "border-sky-300/35 bg-sky-400/15 text-sky-100", label: "Medium priority" },
  OPTIONAL: { badge: "border-white/20 bg-white/5 text-slate-200", label: "Optional" },
};

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "Not yet analyzed";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Unavailable";
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(parsed);
}

export default function ResumeAnalysisView({
  payload,
  onAddMissingSkillsToRoadmap,
  isAddingToRoadmap = false,
  roadmapFeedback = "",
}: {
  payload: ResumeAnalysisPayload;
  onAddMissingSkillsToRoadmap?: () => void;
  isAddingToRoadmap?: boolean;
  roadmapFeedback?: string;
}) {
  const { resume, detailedAnalysis, integration, workspaceTextPreview } = payload;
  const [priorityFilter, setPriorityFilter] = useState<"ALL" | RecommendationPriority>("ALL");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showOriginalText, setShowOriginalText] = useState(false);

  const storageKey = useMemo(
    () => `careerforge:resume-checklist:${resume.id}:${resume.updatedAt}`,
    [resume.id, resume.updatedAt],
  );
  const [completedByStorageKey, setCompletedByStorageKey] = useState<Record<string, string[]>>({});

  const completedIds = useMemo(() => {
    if (Object.prototype.hasOwnProperty.call(completedByStorageKey, storageKey)) {
      return completedByStorageKey[storageKey] ?? [];
    }
    if (typeof window === "undefined") return [];
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter((item): item is string => typeof item === "string");
        }
      }
    } catch {
      // Ignore storage access failures.
    }
    return [];
  }, [completedByStorageKey, storageKey]);

  const toggleCompleted = (recId: string) => {
    const next = completedIds.includes(recId)
      ? completedIds.filter((item) => item !== recId)
      : [...completedIds, recId];
    setCompletedByStorageKey((prev) => ({ ...prev, [storageKey]: next }));
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors in private browsing.
    }
  };

  const copyExample = async (recId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(recId);
      setTimeout(() => setCopiedId((current) => (current === recId ? null : current)), 2000);
    } catch {
      // Clipboard may be blocked in non-HTTPS contexts.
    }
  };

  const filteredRecommendations = detailedAnalysis.recommendations.filter(
    (rec) => priorityFilter === "ALL" || rec.priority === priorityFilter,
  );

  const completedCount = detailedAnalysis.recommendations.filter((rec) => completedIds.includes(rec.id)).length;
  const atsMeasured = detailedAnalysis.overallAtsScore !== null;

  return (
    <div className="space-y-6">
      {/* Extraction quality alerts */}
      {detailedAnalysis.extractionQuality && !detailedAnalysis.extractionQuality.reliable && (
        <div role="alert" className="flex items-start gap-3 rounded-2xl border border-amber-300/30 bg-amber-400/10 p-4 text-sm text-amber-100">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold">Extraction reliability warning</p>
            {detailedAnalysis.extractionQuality.warnings.map((warning) => (
              <p key={warning} className="text-amber-100/90">{warning}</p>
            ))}
          </div>
        </div>
      )}

      {/* 1. Overview */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="rounded-2xl p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-cyan">Overall ATS score</p>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-4xl font-black tabular-nums text-white">
              {atsMeasured ? formatScore(detailedAnalysis.overallAtsScore!) : "—"}
            </span>
            {atsMeasured && <span className="text-sm text-slate-400">/ 100</span>}
            <span className="ml-auto rounded-full border border-cyan/30 bg-cyan/10 px-2.5 py-0.5 text-xs font-semibold text-cyan-100">
              {detailedAnalysis.scoreInterpretation.label}
            </span>
          </div>
          <p className="mt-2 text-sm leading-6 text-slate-300">{detailedAnalysis.scoreInterpretation.summary}</p>
          <p className="mt-2 text-xs text-slate-400">
            Last analyzed: {formatDateTime(detailedAnalysis.analyzedAt)}
          </p>
          <div
            className="mt-3 h-2 overflow-hidden rounded-full bg-white/10"
            role={atsMeasured ? "meter" : undefined}
            aria-label={atsMeasured ? "Overall ATS score out of 100" : undefined}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={atsMeasured ? detailedAnalysis.overallAtsScore! : undefined}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-400 to-cyan transition-[width]"
              style={{ width: `${atsMeasured ? Math.max(0, Math.min(100, detailedAnalysis.overallAtsScore!)) : 0}%` }}
            />
          </div>
        </Panel>

        <Panel className="rounded-2xl p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-cyan">
            {detailedAnalysis.mode === "TARGET_ROLE" ? "Target-role ATS match" : "Analysis mode"}
          </p>
          {detailedAnalysis.roleMatch ? (
            <>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-4xl font-black tabular-nums text-white">
                  {formatScore(detailedAnalysis.roleMatch.roleMatchPercentage)}%
                </span>
                <span className="text-xs font-medium text-slate-400">role skill overlap</span>
              </div>
              <p className="mt-2 text-sm font-semibold text-white">{detailedAnalysis.roleMatch.targetRoleTitle}</p>
              <p className="mt-1 text-xs leading-5 text-slate-400">{detailedAnalysis.roleMatch.note}</p>
            </>
          ) : (
            <>
              <p className="mt-3 text-xl font-bold text-white">General ATS review</p>
              <p className="mt-2 text-sm leading-6 text-slate-300">
                Evaluated without assuming a single job role. Choose a target role above to check role-specific skill coverage.
              </p>
            </>
          )}
        </Panel>

        <Panel className="rounded-2xl p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-cyan">Top 3 improvements</p>
          {detailedAnalysis.recommendations.length > 0 ? (
            <ol className="mt-3 space-y-2 text-sm text-slate-200">
              {detailedAnalysis.recommendations.slice(0, 3).map((rec, index) => (
                <li key={rec.id} className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-cyan/15 text-xs font-bold text-cyan">
                    {index + 1}
                  </span>
                  <span className="min-w-0 leading-5">{rec.issue}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-3 text-sm text-slate-300">No urgent improvements identified.</p>
          )}
        </Panel>
      </div>

      {/* Methodology & Limitations */}
      <Panel className="rounded-2xl p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <Info size={18} className="mt-0.5 shrink-0 text-cyan" aria-hidden="true" />
          <div className="space-y-1.5 text-xs leading-5 text-slate-300">
            <p className="font-semibold text-white">How this ATS score is calculated</p>
            <p>{detailedAnalysis.scoreInterpretation.methodologyNote}</p>
            <ul className="list-disc space-y-0.5 pl-4 text-slate-400">
              {detailedAnalysis.scoreInterpretation.limitations.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </Panel>

      {/* 2. Score Breakdown (6 dimensions) */}
      <Panel title="Score breakdown" className="rounded-2xl">
        <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3">
          {detailedAnalysis.dimensions.map((dim) => (
            <div key={dim.key} className="flex flex-col justify-between rounded-xl border border-white/10 bg-white/[0.025] p-4">
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-bold text-white">{dim.label}</h3>
                  <span className="font-mono text-sm font-bold text-cyan">
                    {dim.available && dim.score !== null ? `${formatScore(dim.score)} / ${dim.maxScore}` : "Unavailable"}
                  </span>
                </div>
                <div
                  className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"
                  role={dim.available && dim.score !== null ? "meter" : undefined}
                  aria-label={`${dim.label} score`}
                  aria-valuemin={0}
                  aria-valuemax={dim.maxScore}
                  aria-valuenow={dim.available && dim.score !== null ? dim.score : undefined}
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-400 to-cyan"
                    style={{ width: `${dim.available && dim.score !== null ? Math.max(0, Math.min(100, dim.score)) : 0}%` }}
                  />
                </div>
                <p className="mt-2.5 text-xs leading-5 text-slate-300">{dim.explanation}</p>
                {dim.evidence.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {dim.evidence.slice(0, 4).map((item) => (
                      <span key={item} className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-slate-300">
                        {item}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {dim.suggestions.length > 0 && (
                <p className="mt-3 border-t border-white/10 pt-2.5 text-xs leading-5 text-amber-200/90">
                  Next fix: {dim.suggestions[0]}
                </p>
              )}
            </div>
          ))}
        </div>
      </Panel>

      {/* 3. Contact Information & 4. Skills Analysis */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Contact and profile information" className="rounded-2xl">
          <div className="space-y-4 p-4 sm:p-5">
            {detailedAnalysis.contactInfo ? (
              <>
                <dl className="grid gap-2.5 text-sm sm:grid-cols-2">
                  {[
                    ["Full name", detailedAnalysis.contactInfo.fullName],
                    ["Email", detailedAnalysis.contactInfo.email],
                    ["Phone", detailedAnalysis.contactInfo.phone],
                    ["Location", detailedAnalysis.contactInfo.location],
                    ["LinkedIn", detailedAnalysis.contactInfo.linkedinUrl],
                    ["GitHub", detailedAnalysis.contactInfo.githubUrl],
                    ["Portfolio", detailedAnalysis.contactInfo.portfolioUrl],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-xl border border-white/10 bg-white/[0.025] p-3">
                      <dt className="text-xs font-medium text-slate-400">{label}</dt>
                      <dd className={`mt-1 break-all text-xs font-semibold ${value ? "text-white" : "text-amber-200/80"}`}>
                        {value ?? "Not detected"}
                      </dd>
                    </div>
                  ))}
                </dl>
                {detailedAnalysis.contactInfo.warnings.length > 0 && (
                  <div className="space-y-1.5 rounded-xl border border-amber-300/25 bg-amber-400/10 p-3 text-xs text-amber-100">
                    {detailedAnalysis.contactInfo.warnings.map((warning) => (
                      <p key={warning} className="flex items-start gap-2">
                        <AlertCircle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                        <span>{warning}</span>
                      </p>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-slate-400">
                Contact fields cannot be inspected because extracted text is unavailable for this record.
              </p>
            )}
          </div>
        </Panel>

        <Panel title="Skills analysis" className="rounded-2xl">
          <div className="space-y-4 p-4 sm:p-5">
            <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs leading-5 text-slate-300">
              <UserCheck size={14} className="mr-1.5 inline text-cyan" aria-hidden="true" />
              {detailedAnalysis.skillsAnalysis.evidenceNotice}
            </p>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                Detected canonical skills ({detailedAnalysis.skillsAnalysis.detectedSkills.length})
              </h3>
              {detailedAnalysis.skillsAnalysis.detectedSkills.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {detailedAnalysis.skillsAnalysis.detectedSkills.map((skill) => (
                    <span
                      key={skill.name}
                      title={skill.excerpt ?? undefined}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                        skill.matchType === "UNCERTAIN"
                          ? "border-amber-300/30 bg-amber-400/10 text-amber-100"
                          : "border-emerald-300/25 bg-emerald-400/10 text-emerald-100"
                      }`}
                    >
                      <span>{skill.name}</span>
                      {skill.matchType === "UNCERTAIN" && <span className="text-[10px] opacity-80">(verify)</span>}
                      {skill.assessedInCareerForge && (
                        <span className="rounded bg-white/10 px-1 text-[10px] text-cyan-100">
                          {skill.assessmentClassification ?? "Assessed"}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-400">No catalog technical skills were detected in this resume.</p>
              )}
            </div>

            {detailedAnalysis.roleMatch && (
              <>
                <div className="border-t border-white/10 pt-3">
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-amber-200">
                    Missing skills for {detailedAnalysis.roleMatch.targetRoleTitle} ({detailedAnalysis.skillsAnalysis.missingRoleSkills.length})
                  </h3>
                  {detailedAnalysis.skillsAnalysis.missingRoleSkills.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {detailedAnalysis.skillsAnalysis.missingRoleSkills.map((skill) => (
                        <span key={skill} className="inline-flex items-center gap-1 rounded-full border border-amber-300/25 bg-amber-400/10 px-2.5 py-1 text-xs text-amber-100">
                          <AlertCircle size={12} aria-hidden="true" />
                          {skill}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-emerald-200">All required role skills were found in your resume.</p>
                  )}
                </div>

                {detailedAnalysis.skillsAnalysis.missingRoleSkills.length > 0 && onAddMissingSkillsToRoadmap && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={onAddMissingSkillsToRoadmap}
                      disabled={isAddingToRoadmap}
                      className="inline-flex items-center gap-2 rounded-xl border border-cyan/30 px-3.5 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan/10 disabled:opacity-50"
                    >
                      <PlusCircle size={14} aria-hidden="true" />
                      {isAddingToRoadmap ? "Updating roadmap…" : "Add missing role skills to learning roadmap"}
                    </button>
                    {roadmapFeedback && (
                      <p role="status" className="mt-2 text-xs text-emerald-200">{roadmapFeedback}</p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </Panel>
      </div>

      {/* 5. Section Analysis & 6. Keyword Analysis */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Resume section analysis" className="rounded-2xl">
          <div className="space-y-2.5 p-4 sm:p-5">
            {detailedAnalysis.sections.length > 0 ? (
              detailedAnalysis.sections.map((section) => (
                <div key={section.key} className="rounded-xl border border-white/10 bg-white/[0.025] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{section.name}</span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                        section.quality === "STRONG"
                          ? "border-emerald-300/30 bg-emerald-400/10 text-emerald-100"
                          : section.quality === "NEEDS_DETAIL"
                            ? "border-amber-300/30 bg-amber-400/10 text-amber-100"
                            : "border-white/15 bg-white/5 text-slate-300"
                      }`}
                    >
                      {section.quality === "STRONG" && <CheckCircle2 size={11} aria-hidden="true" />}
                      {section.quality === "NEEDS_DETAIL" && <AlertTriangle size={11} aria-hidden="true" />}
                      {section.quality === "STRONG" ? "Present" : section.quality === "NEEDS_DETAIL" ? "Needs detail" : "Missing"}
                    </span>
                  </div>
                  {section.evidence && (
                    <p className="mt-1.5 truncate text-xs text-slate-400">Evidence: {section.evidence}</p>
                  )}
                  {section.suggestions.length > 0 && (
                    <p className="mt-1.5 text-xs leading-5 text-slate-300">{section.suggestions[0]}</p>
                  )}
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-400">Section-level inspection requires saved resume text.</p>
            )}
          </div>
        </Panel>

        <Panel title="Keyword analysis" className="rounded-2xl">
          <div className="space-y-4 p-4 sm:p-5">
            {detailedAnalysis.keywordAnalysis.repeatedWarnings.length > 0 && (
              <div className="space-y-2 rounded-xl border border-amber-300/30 bg-amber-400/10 p-3 text-xs text-amber-100">
                <p className="font-semibold">Repeated keyword warnings</p>
                {detailedAnalysis.keywordAnalysis.repeatedWarnings.map((warning) => (
                  <p key={warning.keyword}>{warning.warning}</p>
                ))}
              </div>
            )}

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                Detected keywords ({detailedAnalysis.keywordAnalysis.detectedKeywords.length})
              </h3>
              {detailedAnalysis.keywordAnalysis.detectedKeywords.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {detailedAnalysis.keywordAnalysis.detectedKeywords.map((kw) => (
                    <span key={kw.keyword} className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-slate-200">
                      {kw.keyword} <span className="text-slate-400">×{kw.count}</span>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-400">No technical keywords detected.</p>
              )}
            </div>

            {detailedAnalysis.keywordAnalysis.missingKeywords.length > 0 && (
              <div className="border-t border-white/10 pt-3">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Missing role keywords & placement
                </h3>
                <ul className="space-y-2">
                  {detailedAnalysis.keywordAnalysis.missingKeywords.slice(0, 6).map((item) => (
                    <li key={item.keyword} className="rounded-xl border border-white/10 bg-white/[0.025] p-3 text-xs">
                      <span className="font-semibold text-white">{item.keyword}</span>
                      <span className="text-slate-400"> — {item.relevance}. </span>
                      <span className="text-cyan-100">Suggested placement: {item.suggestedPlacement}.</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Panel>
      </div>

      {/* 7. Improvement Plan & Workspace */}
      <Panel title="Improvement workspace & prioritized recommendations" className="rounded-2xl">
        <div className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.025] p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs leading-5 text-slate-300">
              <span className="font-semibold text-white">
                {completedCount} of {detailedAnalysis.recommendations.length} recommendations checked off.
              </span>{" "}
              CareerForge does not directly modify your PDF/DOCX file—apply truthful edits locally and upload the updated file to run a fresh analysis.
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter recommendations by priority">
              {(["ALL", "CRITICAL", "HIGH", "MEDIUM", "OPTIONAL"] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setPriorityFilter(level)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    priorityFilter === level
                      ? "border-cyan/40 bg-cyan/15 text-cyan-100"
                      : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]"
                  }`}
                >
                  {level === "ALL" ? "All" : PRIORITY_STYLES[level].label}
                </button>
              ))}
            </div>
          </div>

          {filteredRecommendations.length > 0 ? (
            <div className="space-y-3">
              {filteredRecommendations.map((rec) => {
                const isDone = completedIds.includes(rec.id);
                const priorityMeta = PRIORITY_STYLES[rec.priority];
                return (
                  <div
                    key={rec.id}
                    className={`rounded-2xl border p-4 transition-colors ${
                      isDone
                        ? "border-emerald-300/25 bg-emerald-400/[0.05]"
                        : "border-white/10 bg-white/[0.025]"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${priorityMeta.badge}`}>
                            {priorityMeta.label}
                          </span>
                          <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-slate-300">
                            {rec.section}
                          </span>
                        </div>
                        <h3 className={`text-sm font-bold ${isDone ? "text-emerald-100 line-through" : "text-white"}`}>
                          {rec.issue}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleCompleted(rec.id)}
                        aria-pressed={isDone}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                          isDone
                            ? "border-emerald-300/35 bg-emerald-400/15 text-emerald-100"
                            : "border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/[0.08]"
                        }`}
                      >
                        <Check size={13} aria-hidden="true" />
                        {isDone ? "Completed" : "Mark done"}
                      </button>
                    </div>

                    <div className="mt-3 grid gap-3 text-xs leading-5 text-slate-300 md:grid-cols-2">
                      <div>
                        <p className="font-semibold text-slate-200">Why it matters</p>
                        <p className="mt-0.5">{rec.whyItMatters}</p>
                        <p className="mt-2 font-semibold text-slate-200">Resume evidence</p>
                        <p className="mt-0.5 text-slate-400">{rec.existingEvidence}</p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-200">Recommended correction</p>
                        <p className="mt-0.5">{rec.recommendedCorrection}</p>
                        <p className="mt-2 font-semibold text-slate-200">Expected benefit</p>
                        <p className="mt-0.5 text-slate-400">{rec.expectedBenefit}</p>
                      </div>
                    </div>

                    <div className="mt-3 rounded-xl border border-cyan/20 bg-[#0b1524]/80 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan">
                          Placeholder template (fill in truthful details)
                        </span>
                        <button
                          type="button"
                          onClick={() => void copyExample(rec.id, rec.exampleImprovement)}
                          className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/10"
                        >
                          <ClipboardCopy size={12} aria-hidden="true" />
                          {copiedId === rec.id ? "Copied" : "Copy"}
                        </button>
                      </div>
                      <p className="mt-1.5 font-mono text-xs leading-5 text-slate-100">{rec.exampleImprovement}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-slate-400">No recommendations match this priority filter.</p>
          )}

          {workspaceTextPreview && (
            <div className="border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={() => setShowOriginalText((open) => !open)}
                aria-expanded={showOriginalText}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.08]"
              >
                <FileSearch size={14} aria-hidden="true" />
                {showOriginalText ? "Hide extracted resume text" : "View extracted resume text"}
              </button>
              {showOriginalText && (
                <div className="mt-3 rounded-xl border border-white/10 bg-[#08111f] p-4">
                  <p className="mb-2 text-xs text-slate-400">{workspaceTextPreview.note}</p>
                  <pre className="max-h-80 overflow-y-auto whitespace-pre-wrap break-words font-mono text-xs leading-5 text-slate-200">
                    {workspaceTextPreview.text}
                  </pre>
                  {workspaceTextPreview.truncated && (
                    <p className="mt-2 text-xs text-amber-200">Preview truncated to 12,000 characters.</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </Panel>

      {/* 8. CareerForge Integration */}
      <Panel title="CareerForge placement integration" className="rounded-2xl">
        <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
          <div className="rounded-xl border border-white/10 bg-white/[0.025] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan">
              <Sparkles size={14} aria-hidden="true" />
              <span>Placement readiness ({integration.readiness.resumeDimensionWeight}% weight)</span>
            </div>
            <p className="mt-2 text-sm font-semibold text-white">
              {integration.readiness.resumeMetric.available
                ? `Resume dimension: ${formatScore(integration.readiness.resumeMetric.score)}%`
                : "Resume readiness not measured yet"}
            </p>
            <p className="mt-1 text-xs leading-5 text-slate-300">{integration.readiness.resumeMetric.explanation}</p>
            <p className="mt-2 text-xs text-slate-400">
              {integration.readiness.overallScoreAvailable
                ? `Overall CareerForge readiness: ${formatScore(integration.readiness.overallScore)}%. A strong ATS score contributes 12% and does not alone establish placement readiness.`
                : "Complete other modules to compute overall placement readiness."}
            </p>
            <Link href="/dashboard/analytics" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-cyan hover:text-white">
              Open readiness analytics <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.025] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan">
              <Target size={14} aria-hidden="true" />
              <span>CareerFit & Skill Gap</span>
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-300">{integration.careerFit.careerAnalysisNote}</p>
            {integration.skillGap.unassessedResumeSkills.length > 0 && (
              <p className="mt-2 text-xs leading-5 text-slate-400">
                Resume mentions needing assessment verification:{" "}
                <span className="text-slate-200">{integration.skillGap.unassessedResumeSkills.slice(0, 5).join(", ")}</span>
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-3">
              <Link href="/dashboard/career" className="inline-flex items-center gap-1 text-xs font-semibold text-cyan hover:text-white">
                <Compass size={13} aria-hidden="true" /> CareerFit
              </Link>
              <Link href={integration.skillGap.href} className="inline-flex items-center gap-1 text-xs font-semibold text-cyan hover:text-white">
                <Layers size={13} aria-hidden="true" /> Skill Gap
              </Link>
              <Link href={integration.roadmap.href} className="inline-flex items-center gap-1 text-xs font-semibold text-cyan hover:text-white">
                <Map size={13} aria-hidden="true" /> Learning Roadmap
              </Link>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.025] p-4 sm:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan">
                <FolderKanban size={14} aria-hidden="true" />
                <span>Recommended projects to close resume gaps</span>
              </div>
              <Link href={integration.projects.href} className="inline-flex items-center gap-1 text-xs font-semibold text-cyan hover:text-white">
                Browse all projects <ArrowRight size={13} aria-hidden="true" />
              </Link>
            </div>
            {integration.projects.recommendedProjects.length > 0 ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {integration.projects.recommendedProjects.map((project) => (
                  <div key={project.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <p className="text-sm font-semibold text-white">{project.title}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {project.domain} · {project.difficulty}
                    </p>
                    {project.matchedMissingSkills.length > 0 && (
                      <p className="mt-2 text-xs text-cyan-100">
                        Addresses: {project.matchedMissingSkills.join(", ")}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-400">
                No additional catalog projects matched your remaining gaps. Visit Projects to explore recommendations.
              </p>
            )}

            {integration.roadmap.learningResources.length > 0 && (
              <div className="mt-4 border-t border-white/10 pt-3">
                <p className="mb-2 text-xs font-semibold text-slate-200">Catalog learning resources for missing skills</p>
                <div className="flex flex-wrap gap-2">
                  {integration.roadmap.learningResources.map((res) => (
                    <a
                      key={res.url}
                      href={res.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-2.5 py-1.5 text-xs text-cyan-100 hover:bg-white/[0.08]"
                    >
                      <span>{res.title}</span>
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </Panel>

      <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3 text-xs text-slate-400">
        <ShieldAlert size={14} className="shrink-0 text-slate-300" aria-hidden="true" />
        <span>Your resume text and contact details remain private to your authenticated CareerForge account.</span>
      </div>
    </div>
  );
}
