"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import Button from "@/components/ui/button";
import ResumeAnalysisView from "@/components/dashboard/resume/resume-analysis-view";
import { ResumeStatusBadge } from "@/components/dashboard/resume/resume-status-badge";
import type { CareerRoleOption, ResumeAnalysisPayload } from "@/components/dashboard/resume/resume-types";
import {
  AlertCircle,
  ArrowLeft,
  Download,
  FileText,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";

function formatFileSize(bytes: number | null): string {
  if (!bytes || bytes <= 0) return "Size unavailable";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ResumeDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const resumeId = params?.id ?? "";

  const [payload, setPayload] = useState<ResumeAnalysisPayload | null>(null);
  const [roles, setRoles] = useState<CareerRoleOption[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>("GENERAL");
  const [loading, setLoading] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isAddingToRoadmap, setIsAddingToRoadmap] = useState(false);
  const [roadmapFeedback, setRoadmapFeedback] = useState("");
  const [error, setError] = useState("");

  const loadAnalysis = useCallback(async (signal?: AbortSignal) => {
    if (!resumeId) return;
    const response = await fetch(`/api/resume/${encodeURIComponent(resumeId)}/analysis`, {
      cache: "no-store",
      signal,
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Unable to load resume analysis.");
    }
    setPayload(data);
    setSelectedRoleId(data.resume?.targetCareerId ?? "GENERAL");
  }, [resumeId]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve()
      .then(() =>
        Promise.all([
          loadAnalysis(controller.signal),
          fetch("/api/career/roles", { cache: "no-store", signal: controller.signal })
            .then((res) => (res.ok ? res.json() : { roles: [] }))
            .then((data) => {
              if (!controller.signal.aborted) setRoles(data.roles ?? []);
            })
            .catch(() => undefined),
        ]),
      )
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load resume analysis.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [loadAnalysis]);

  const status = payload?.resume.status;
  useEffect(() => {
    if (!status || !["PENDING", "PROCESSING"].includes(status)) return;

    const controller = new AbortController();
    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      if (attempts > 60) {
        clearInterval(timer);
        setError("Background processing is taking longer than expected. Refresh to check again.");
        return;
      }
      void loadAnalysis(controller.signal).catch(() => undefined);
    }, 3_000);

    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [status, loadAnalysis]);

  const handleAnalyze = async () => {
    if (!payload) return;
    setIsAnalyzing(true);
    setError("");
    setRoadmapFeedback("");
    try {
      const response = await fetch(`/api/resume/${encodeURIComponent(payload.resume.id)}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          selectedRoleId === "GENERAL"
            ? { mode: "GENERAL", targetCareerId: null }
            : { mode: "TARGET_ROLE", targetCareerId: selectedRoleId },
        ),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to analyze this resume.");
      await loadAnalysis();
    } catch (analyzeError) {
      setError(analyzeError instanceof Error ? analyzeError.message : "Unable to analyze this resume.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDelete = async () => {
    if (!payload) return;
    setIsDeleting(true);
    setError("");
    try {
      const response = await fetch(`/api/resume/${encodeURIComponent(payload.resume.id)}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to delete this resume.");
      router.push("/dashboard/resume");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Unable to delete this resume.");
      setIsDeleting(false);
    }
  };

  const handleAddMissingSkills = async () => {
    if (!payload) return;
    setIsAddingToRoadmap(true);
    setError("");
    setRoadmapFeedback("");
    try {
      const response = await fetch("/api/roadmap/update-from-resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeId: payload.resume.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update roadmap.");
      setRoadmapFeedback(`${data.addedCount ?? 0} roadmap task${data.addedCount === 1 ? "" : "s"} added.`);
    } catch (roadmapError) {
      setError(roadmapError instanceof Error ? roadmapError.message : "Unable to update roadmap.");
    } finally {
      setIsAddingToRoadmap(false);
    }
  };

  const targetChanged = Boolean(
    payload?.persistedAnalysis &&
      (payload.resume.targetCareerId ?? "GENERAL") !== selectedRoleId,
  );

  return (
    <>
      <DashboardHeader
        title="Resume ATS analysis"
        subtitle="Evidence-backed ATS breakdown, canonical skill mapping, and prioritized improvement workspace."
      />

      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/dashboard/resume"
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.03] px-3.5 py-2 text-sm font-semibold text-slate-200 transition hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Back to resume library
          </Link>
        </div>

        {error && (
          <div role="alert" className="flex items-start gap-3 rounded-xl border border-rose-300/30 bg-rose-400/10 p-4 text-sm text-rose-100">
            <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-300" aria-hidden="true" />
            <p>{error}</p>
          </div>
        )}

        {loading ? (
          <Panel className="rounded-2xl p-8">
            <div className="space-y-4">
              <div className="h-12 animate-pulse rounded-xl bg-white/5" />
              <div className="h-44 animate-pulse rounded-xl bg-white/5" />
            </div>
          </Panel>
        ) : !payload ? (
          <Panel className="rounded-2xl p-8 text-center">
            <p className="text-base font-semibold text-white">Resume not found</p>
            <p className="mt-2 text-sm text-slate-400">This resume may have been deleted or belongs to another account.</p>
          </Panel>
        ) : (
          <>
            <Panel className="rounded-2xl p-5 sm:p-6">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex min-w-0 items-start gap-3.5">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-cyan/25 bg-cyan/10 text-cyan">
                    <FileText size={22} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="break-all text-lg font-bold text-white">{payload.resume.fileName}</h2>
                      <ResumeStatusBadge status={payload.resume.status} />
                    </div>
                    <p className="text-xs text-slate-400">
                      {payload.resume.fileType} · {formatFileSize(payload.resume.fileSize)} · Uploaded{" "}
                      {new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(payload.resume.createdAt))}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href={`/api/resume/${encodeURIComponent(payload.resume.id)}/download`}
                    className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-sm font-semibold text-slate-200 transition hover:bg-white/[0.09] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan"
                  >
                    <Download size={15} aria-hidden="true" />
                    Download
                  </a>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    disabled={isDeleting || isAnalyzing}
                    className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-rose-300/25 px-3.5 py-2 text-sm font-semibold text-rose-100 transition hover:bg-rose-400/10 disabled:opacity-50"
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    Delete
                  </button>
                </div>
              </div>

              {confirmDelete && (
                <div role="alertdialog" aria-label="Confirm resume deletion" className="mt-4 flex flex-col gap-3 rounded-xl border border-rose-300/30 bg-rose-400/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs leading-5 text-rose-100">
                    Delete <span className="font-semibold">{payload.resume.fileName}</span> and its stored file permanently?
                    {["PENDING", "PROCESSING"].includes(payload.resume.status)
                      ? " Background processing is active; deletion cancels persistence safely."
                      : ""}
                  </p>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete()}
                      disabled={isDeleting}
                      className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
                    >
                      {isDeleting ? "Deleting…" : "Confirm delete"}
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-5 flex flex-col gap-3 border-t border-white/10 pt-4 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1">
                  <label htmlFor="detail-analysis-role" className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Analysis mode / target career role
                  </label>
                  <select
                    id="detail-analysis-role"
                    value={selectedRoleId}
                    onChange={(event) => setSelectedRoleId(event.target.value)}
                    disabled={isAnalyzing || ["PENDING", "PROCESSING"].includes(payload.resume.status)}
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#0a1422] px-3 py-2.5 text-sm text-white focus:border-cyan focus:outline-none focus:ring-2 focus:ring-cyan/30"
                  >
                    <option value="GENERAL">General ATS Analysis (role-agnostic)</option>
                    {roles.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.title} ({role.domain})
                      </option>
                    ))}
                  </select>
                </div>
                <Button
                  icon={false}
                  onClick={() => void handleAnalyze()}
                  disabled={isAnalyzing || isDeleting || ["PENDING", "PROCESSING"].includes(payload.resume.status)}
                >
                  {isAnalyzing ? <RefreshCw size={15} className="animate-spin" aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
                  {isAnalyzing
                    ? "Analyzing…"
                    : payload.resume.status === "FAILED"
                      ? "Retry processing"
                      : payload.persistedAnalysis
                        ? "Run analysis"
                        : "Analyze now"}
                </Button>
              </div>

              {targetChanged && (
                <p className="mt-2.5 text-xs text-amber-200/90">
                  Note: In the current schema, each resume stores one analysis snapshot. Running analysis with a new role replaces this resume’s saved snapshot; upload a second copy to keep both side by side.
                </p>
              )}

              {["PENDING", "PROCESSING"].includes(payload.resume.status) && (
                <p role="status" className="mt-4 rounded-xl border border-cyan/20 bg-cyan/5 p-3.5 text-sm text-slate-200">
                  Your resume is stored privately and queued for background text extraction and ATS analysis. This view refreshes automatically.
                </p>
              )}
              {payload.resume.status === "FAILED" && (
                <p role="alert" className="mt-4 rounded-xl border border-rose-300/25 bg-rose-400/10 p-3.5 text-sm text-rose-100">
                  Processing failed for this file (it may be scanned/image-only without OCR, encrypted, or corrupted). You can retry above or upload a fresh text-based PDF or DOCX.
                </p>
              )}
            </Panel>

            {payload.resume.status === "ANALYZED" || payload.persistedAnalysis ? (
              <ResumeAnalysisView
                payload={payload}
                onAddMissingSkillsToRoadmap={() => void handleAddMissingSkills()}
                isAddingToRoadmap={isAddingToRoadmap}
                roadmapFeedback={roadmapFeedback}
              />
            ) : null}
          </>
        )}
      </div>
    </>
  );
}
