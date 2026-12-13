"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import Button from "@/components/ui/button";
import { ResumeStatusBadge, formatResumeStatusLabel } from "@/components/dashboard/resume/resume-status-badge";
import ResumeAnalysisView from "@/components/dashboard/resume/resume-analysis-view";
import type {
  CareerRoleOption,
  ResumeAnalysisPayload,
  ResumeListItem,
  ResumeVersionComparison,
} from "@/components/dashboard/resume/resume-types";
import { compareResumeVersions } from "@/lib/resume-analysis";
import { formatScore } from "@/lib/format-score";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  GitCompare,
  LoaderCircle,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(date);
}

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ResumeDashboardPage() {
  const [resumes, setResumes] = useState<ResumeListItem[]>([]);
  const [activeResumeId, setActiveResumeId] = useState<string | null>(null);
  const [activePayload, setActivePayload] = useState<ResumeAnalysisPayload | null>(null);
  const [roles, setRoles] = useState<CareerRoleOption[]>([]);
  const [uploadTargetRoleId, setUploadTargetRoleId] = useState<string>("");

  const [initialLoading, setInitialLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [selectedFileMeta, setSelectedFileMeta] = useState<{ name: string; size: number } | null>(null);
  const [uploadNotice, setUploadNotice] = useState("");
  const [isDragging, setIsDragging] = useState(false);

  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [statusCheckRequest, setStatusCheckRequest] = useState(0);
  const [slowPollingKey, setSlowPollingKey] = useState<string | null>(null);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isAddingToRoadmap, setIsAddingToRoadmap] = useState(false);
  const [roadmapFeedback, setRoadmapFeedback] = useState("");
  const [error, setError] = useState("");

  // Version comparison state
  const [comparePrevId, setComparePrevId] = useState<string>("");
  const [compareCurrId, setCompareCurrId] = useState<string>("");
  const [comparison, setComparison] = useState<ResumeVersionComparison | null>(null);
  const [comparing, setComparing] = useState(false);

  const activeResume = useMemo(
    () => resumes.find((item) => item.id === activeResumeId) ?? resumes[0] ?? null,
    [resumes, activeResumeId],
  );

  const fetchActiveAnalysis = useCallback(async (id: string, signal?: AbortSignal) => {
    setDetailLoading(true);
    try {
      const response = await fetch(`/api/resume/${encodeURIComponent(id)}/analysis`, {
        cache: "no-store",
        signal,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load resume analysis.");
      if (!signal?.aborted) {
        setActivePayload(data);
      }
    } finally {
      if (!signal?.aborted) setDetailLoading(false);
    }
  }, []);

  const fetchResumes = useCallback(async (preferredId?: string, signal?: AbortSignal) => {
    const response = await fetch("/api/resume", { cache: "no-store", signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load your resumes.");
    const items: ResumeListItem[] = data.resumes ?? [];
    if (signal?.aborted) return;
    setResumes(items);
    const nextId = items.find((item) => item.id === preferredId)?.id ?? items[0]?.id ?? null;
    setActiveResumeId(nextId);
    if (nextId) {
      await fetchActiveAnalysis(nextId, signal);
    } else {
      setActivePayload(null);
    }
  }, [fetchActiveAnalysis]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve()
      .then(() =>
        Promise.all([
          fetchResumes(undefined, controller.signal),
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
          setError(loadError instanceof Error ? loadError.message : "Unable to load your resumes.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setInitialLoading(false);
      });

    return () => controller.abort();
  }, [fetchResumes]);

  // Poll only while the active resume is PENDING or PROCESSING; stop on terminal status.
  const activeStatus = activeResume?.status;
  const activePollingKey = activeResume?.id && activeStatus
    ? `${activeResume.id}:${activeStatus}`
    : null;
  const isPollingSlow = activePollingKey !== null && slowPollingKey === activePollingKey;
  useEffect(() => {
    if (!activeResume?.id || !activeStatus || !["PENDING", "PROCESSING"].includes(activeStatus)) return;

    const controller = new AbortController();
    let attempts = 0;
    const interval = setInterval(() => {
      attempts += 1;
      if (attempts > 60) {
        clearInterval(interval);
        setSlowPollingKey(`${activeResume.id}:${activeStatus}`);
        return;
      }
      void fetchResumes(activeResume.id, controller.signal).catch(() => undefined);
    }, 3_000);

    return () => {
      clearInterval(interval);
      controller.abort();
    };
  }, [activeResume?.id, activeStatus, fetchResumes, statusCheckRequest]);

  const analyzedResumes = useMemo(
    () => resumes.filter((item) => item.status === "ANALYZED" && item.analysis),
    [resumes],
  );
  const selectedCompareCurrId = compareCurrId || analyzedResumes[0]?.id || "";
  const selectedComparePrevId = comparePrevId || analyzedResumes[1]?.id || "";

  const uploadFile = async (file?: File) => {
    if (!file) return;
    setError("");
    setUploadNotice("");
    setRoadmapFeedback("");
    setSelectedFileMeta({ name: file.name, size: file.size });

    if (file.size === 0) {
      setError("The selected file is empty. Choose a valid PDF or DOCX resume.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError("This file exceeds the 5 MB limit. Compress or trim it before uploading.");
      return;
    }
    const extension = file.name.toLowerCase().split(".").pop();
    if (extension !== "pdf" && extension !== "docx") {
      setError("Unsupported file extension. Choose a PDF (.pdf) or Word (.docx) resume.");
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);
    const formData = new FormData();
    formData.append("file", file);
    if (uploadTargetRoleId) {
      formData.append("targetCareerId", uploadTargetRoleId);
    }

    try {
      const result = await new Promise<{ resumeId: string; extractionWarnings?: string[] }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/resume/upload");
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && event.total > 0) {
            setUploadProgress(Math.round((event.loaded / event.total) * 100));
          }
        };
        xhr.onload = () => {
          let parsed: { resumeId?: string; error?: string; extractionWarnings?: string[] } = {};
          try {
            parsed = JSON.parse(xhr.responseText);
          } catch {
            // Non-JSON error response
          }
          if (xhr.status >= 200 && xhr.status < 300 && parsed.resumeId) {
            resolve({ resumeId: parsed.resumeId, extractionWarnings: parsed.extractionWarnings });
          } else {
            reject(new Error(parsed.error || "Resume upload failed."));
          }
        };
        xhr.onerror = () => reject(new Error("Network error while uploading your resume."));
        xhr.send(formData);
      });

      setUploadProgress(100);
      const warningText = result.extractionWarnings?.length
        ? ` Note: ${result.extractionWarnings[0]}`
        : "";
      setUploadNotice(
        `Uploaded "${file.name}" to private storage. Select Analyze to extract the text and generate your ATS analysis.${warningText}`,
      );
      await fetchResumes(result.resumeId);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Resume upload failed.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleSelectResume = async (id: string) => {
    setError("");
    setRoadmapFeedback("");
    setSlowPollingKey(null);
    setActiveResumeId(id);
    try {
      await fetchActiveAnalysis(id);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load selected resume.");
    }
  };

  const handleAnalyzeResume = async (resume: ResumeListItem) => {
    setAnalyzingId(resume.id);
    setError("");
    setRoadmapFeedback("");
    setSlowPollingKey(null);
    try {
      const response = await fetch(`/api/resume/${encodeURIComponent(resume.id)}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          resume.targetCareerId
            ? { mode: "TARGET_ROLE", targetCareerId: resume.targetCareerId }
            : { mode: "GENERAL", targetCareerId: null },
        ),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to analyze this resume.");
      await fetchResumes(resume.id);
    } catch (analyzeError) {
      setError(analyzeError instanceof Error ? analyzeError.message : "Unable to analyze this resume.");
    } finally {
      setAnalyzingId(null);
    }
  };

  const handleCheckProcessingStatus = async () => {
    if (!activeResume) return;
    setIsCheckingStatus(true);
    setError("");
    try {
      await fetchResumes(activeResume.id);
      setSlowPollingKey(null);
      setStatusCheckRequest((request) => request + 1);
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : "Unable to check resume status.");
    } finally {
      setIsCheckingStatus(false);
    }
  };

  const handleDeleteResume = async (id: string) => {
    setDeletingId(id);
    setError("");
    try {
      const response = await fetch(`/api/resume/${encodeURIComponent(id)}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to delete this resume.");
      setDeleteConfirmId(null);
      await fetchResumes(activeResumeId === id ? undefined : activeResumeId ?? undefined);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Unable to delete this resume.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleAddMissingSkillsToRoadmap = async () => {
    if (!activeResume) return;
    setIsAddingToRoadmap(true);
    setError("");
    setRoadmapFeedback("");
    try {
      const response = await fetch("/api/roadmap/update-from-resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeId: activeResume.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update your roadmap.");
      setRoadmapFeedback(`${data.addedCount ?? 0} roadmap task${data.addedCount === 1 ? "" : "s"} added.`);
    } catch (roadmapError) {
      setError(roadmapError instanceof Error ? roadmapError.message : "Unable to update your roadmap.");
    } finally {
      setIsAddingToRoadmap(false);
    }
  };

  const handleCompareVersions = async () => {
    if (!selectedComparePrevId || !selectedCompareCurrId || selectedComparePrevId === selectedCompareCurrId) {
      setError("Choose two different analyzed resumes to compare.");
      return;
    }
    setComparing(true);
    setError("");
    try {
      const [prevRes, currRes] = await Promise.all([
        fetch(`/api/resume/${encodeURIComponent(selectedComparePrevId)}/analysis`, { cache: "no-store" }),
        fetch(`/api/resume/${encodeURIComponent(selectedCompareCurrId)}/analysis`, { cache: "no-store" }),
      ]);
      const [prevData, currData] = await Promise.all([prevRes.json(), currRes.json()]) as [
        ResumeAnalysisPayload,
        ResumeAnalysisPayload,
      ];
      if (!prevRes.ok || !currRes.ok) {
        throw new Error("Unable to load both resume analyses for comparison.");
      }
      setComparison(
        compareResumeVersions({
          previous: {
            id: prevData.resume.id,
            fileName: prevData.resume.fileName,
            targetCareerTitle: prevData.resume.targetCareer?.title ?? null,
            analysis: prevData.detailedAnalysis,
          },
          current: {
            id: currData.resume.id,
            fileName: currData.resume.fileName,
            targetCareerTitle: currData.resume.targetCareer?.title ?? null,
            analysis: currData.detailedAnalysis,
          },
        }),
      );
    } catch (compareError) {
      setError(compareError instanceof Error ? compareError.message : "Unable to compare resumes.");
    } finally {
      setComparing(false);
    }
  };

  const activeAnalysisReady = Boolean(activeResume?.status === "ANALYZED" && activeResume.analysis);
  const topStrengths = activePayload?.detailedAnalysis.dimensions
    .filter((dim) => dim.available && dim.score !== null && dim.score >= 70)
    .map((dim) => dim.label) ?? [];
  const topImprovementAreas = activePayload?.detailedAnalysis.recommendations.slice(0, 3) ?? [];

  return (
    <>
      <DashboardHeader
        title="Resume & ATS workspace"
        subtitle="Upload PDF or DOCX resumes securely, track background ATS analysis, and improve your readiness for placements."
      />

      <div className="space-y-6">
        {error && (
          <div role="alert" className="flex items-start gap-3 rounded-xl border border-rose-300/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
            <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-300" aria-hidden="true" />
            <p className="min-w-0 flex-1">{error}</p>
          </div>
        )}

        {isPollingSlow && activeResume && ["PENDING", "PROCESSING"].includes(activeResume.status) && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
            <p className="min-w-0 flex-1">Resume processing is taking longer than expected. Check its status to resume updates.</p>
            <button
              type="button"
              onClick={() => void handleCheckProcessingStatus()}
              disabled={isCheckingStatus}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-amber-200/30 bg-amber-200/10 px-3 py-1.5 font-semibold text-amber-50 transition-colors hover:bg-amber-200/20 disabled:cursor-wait disabled:opacity-60"
            >
              <RefreshCw size={14} className={isCheckingStatus ? "animate-spin" : ""} aria-hidden="true" />
              {isCheckingStatus ? "Checking…" : "Check status"}
            </button>
          </div>
        )}

        {uploadNotice && (
          <div role="status" className="flex items-start gap-3 rounded-xl border border-emerald-300/30 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-100">
            <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-300" aria-hidden="true" />
            <p className="min-w-0 flex-1">{uploadNotice}</p>
          </div>
        )}

        {/* A. Resume Dashboard Overview */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Panel className="rounded-2xl p-4 sm:p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">Uploaded resumes</p>
            <p className="mt-2 text-3xl font-black tabular-nums text-white">{resumes.length}</p>
            <p className="mt-1 truncate text-xs text-slate-300">
              {activeResume ? `Active: ${activeResume.fileName}` : "Upload your first resume below"}
            </p>
          </Panel>

          <Panel className="rounded-2xl p-4 sm:p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">Latest ATS score</p>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-3xl font-black tabular-nums text-white">
                {activeAnalysisReady ? formatScore(activeResume!.analysis!.atsScore) : "—"}
              </span>
              {activeAnalysisReady && <span className="text-xs text-slate-400">/ 100</span>}
            </div>
            <div className="mt-2">
              {activeResume ? <ResumeStatusBadge status={activeResume.status} /> : <span className="text-xs text-slate-400">No analysis yet</span>}
            </div>
          </Panel>

          <Panel className="rounded-2xl p-4 sm:p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">Section completeness</p>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-3xl font-black tabular-nums text-white">
                {activeAnalysisReady && activeResume?.analysis?.sectionScore !== null
                  ? formatScore(activeResume!.analysis!.sectionScore!)
                  : "—"}
              </span>
              {activeAnalysisReady && activeResume?.analysis?.sectionScore !== null && (
                <span className="text-xs text-slate-400">/ 100</span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Last analyzed: {activeAnalysisReady ? formatDate(activeResume!.analysis!.updatedAt) : "Not yet analyzed"}
            </p>
          </Panel>

          <Panel className="rounded-2xl p-4 sm:p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">Recommended next action</p>
            {activeResume ? (
              <>
                <p className="mt-2 text-sm font-semibold text-white">
                  {topImprovementAreas[0]?.issue
                    ?? (activeResume.status === "FAILED"
                      ? "Retry processing or upload a clean PDF/DOCX"
                      : activeResume.status === "PENDING" || activeResume.status === "PROCESSING"
                        ? "Wait for background extraction to finish"
                        : "Open full workspace to review findings")}
                </p>
                <Link
                  href={`/dashboard/resume/${encodeURIComponent(activeResume.id)}`}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-cyan hover:text-white"
                >
                  Open detailed analysis <ArrowRight size={13} aria-hidden="true" />
                </Link>
              </>
            ) : (
              <p className="mt-2 text-sm text-slate-300">Upload a PDF or DOCX resume to begin ATS review.</p>
            )}
          </Panel>
        </div>

        {/* Strengths & Improvement summary when active resume is analyzed */}
        {activeAnalysisReady && activePayload && (
          <Panel className="rounded-2xl p-4 sm:p-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-200">Identified strengths</p>
                {topStrengths.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {topStrengths.map((label) => (
                      <span key={label} className="rounded-full border border-emerald-300/25 bg-emerald-400/10 px-2.5 py-1 text-xs font-medium text-emerald-100">
                        {label}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1.5 text-xs text-slate-400">Strengthen your core sections and project bullets to build clear strengths.</p>
                )}
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-200">Important improvement areas</p>
                {topImprovementAreas.length > 0 ? (
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-200">
                    {topImprovementAreas.map((item) => (
                      <li key={item.id}>• {item.issue} ({item.section})</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-xs text-slate-400">No critical gaps detected in this analysis.</p>
                )}
              </div>
            </div>
          </Panel>
        )}

        {/* B. Upload + C. Library */}
        <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
          <div className="space-y-5">
            <Panel title="Upload a resume" className="rounded-2xl">
              <div className="space-y-4 p-4 sm:p-5">
                <div>
                  <label htmlFor="upload-target-role" className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Target role for this upload
                  </label>
                  <select
                    id="upload-target-role"
                    value={uploadTargetRoleId}
                    onChange={(event) => setUploadTargetRoleId(event.target.value)}
                    disabled={isUploading}
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#0a1422] px-3 py-2 text-sm text-white focus:border-cyan focus:outline-none focus:ring-2 focus:ring-cyan/30"
                  >
                    <option value="">Use profile target career (or General ATS if unset)</option>
                    <option value="GENERAL">General ATS analysis (role-agnostic)</option>
                    {roles.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.title} ({role.domain})
                      </option>
                    ))}
                  </select>
                </div>

                <div
                  onDragOver={(event) => {
                    event.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                      setIsDragging(false);
                    }
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    setIsDragging(false);
                    void uploadFile(event.dataTransfer.files?.[0]);
                  }}
                  className={`rounded-2xl border border-dashed p-6 text-center transition-colors ${
                    isDragging
                      ? "border-cyan bg-cyan/10"
                      : "border-white/20 bg-white/[0.025] hover:border-cyan/50 hover:bg-white/[0.04]"
                  }`}
                >
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan/20 bg-cyan/10 text-cyan">
                    {isUploading ? <LoaderCircle size={22} className="animate-spin" aria-hidden="true" /> : <Upload size={22} aria-hidden="true" />}
                  </div>
                  <h2 className="mt-3 font-bold text-white">{isDragging ? "Drop your resume here" : "Drag and drop PDF or DOCX"}</h2>
                  <p className="mx-auto mt-1.5 max-w-xs text-xs leading-5 text-slate-300">
                    Validated for file signature, archive safety, and selectable text. Max size: 5 MB.
                  </p>
                  <label
                    className={`mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-blue-400 to-cyan px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:brightness-110 focus-within:ring-2 focus-within:ring-cyan focus-within:ring-offset-2 focus-within:ring-offset-[#101c2d] ${
                      isUploading ? "pointer-events-none opacity-60" : ""
                    }`}
                  >
                    <FileText size={16} aria-hidden="true" />
                    <span>{isUploading ? "Uploading…" : "Browse files"}</span>
                    <input
                      type="file"
                      aria-label="Choose a PDF or DOCX resume file"
                      className="sr-only"
                      accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      onChange={(event) => {
                        void uploadFile(event.target.files?.[0]);
                        event.currentTarget.value = "";
                      }}
                      disabled={isUploading}
                    />
                  </label>

                  {selectedFileMeta && (
                    <p className="mt-3 truncate text-xs text-slate-300">
                      Selected: <span className="font-semibold text-white">{selectedFileMeta.name}</span> ({formatBytes(selectedFileMeta.size)})
                    </p>
                  )}

                  {isUploading && uploadProgress !== null && (
                    <div className="mx-auto mt-3 max-w-xs space-y-1">
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={uploadProgress} aria-valuemin={0} aria-valuemax={100}>
                        <div className="h-full rounded-full bg-cyan transition-[width]" style={{ width: `${uploadProgress}%` }} />
                      </div>
                      <p className="text-[11px] text-slate-400">Uploading… {uploadProgress}%</p>
                    </div>
                  )}
                </div>
              </div>
            </Panel>

            {/* C. Resume Library */}
            <Panel title={`Resume library${resumes.length ? ` (${resumes.length})` : ""}`} className="rounded-2xl">
              <div className="space-y-3 p-3 sm:p-4">
                {initialLoading ? (
                  <div className="space-y-3" aria-label="Loading resumes">
                    <div className="h-20 animate-pulse rounded-xl bg-white/5" />
                    <div className="h-20 animate-pulse rounded-xl bg-white/5" />
                  </div>
                ) : resumes.length > 0 ? (
                  <>
                    <ul className="space-y-3">
                      {resumes.map((resume) => {
                        const isSelected = activeResume?.id === resume.id;
                        const isBusy = ["PENDING", "PROCESSING"].includes(resume.status);
                        return (
                          <li
                            key={resume.id}
                            className={`rounded-xl border p-3.5 transition-colors ${
                              isSelected ? "border-cyan/45 bg-cyan/[0.07]" : "border-white/10 bg-white/[0.025]"
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="truncate text-sm font-bold text-white">{resume.fileName}</span>
                                  {isSelected && (
                                    <span className="rounded-full border border-cyan/35 bg-cyan/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-100">
                                      Active
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 text-xs text-slate-400">
                                  {resume.fileType} · {formatBytes(resume.fileSize)} · Uploaded {formatDate(resume.createdAt)}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-400">
                                  {resume.targetCareer ? `Target: ${resume.targetCareer.title}` : "General ATS"} ·{" "}
                                  {resume.analysis ? `Analyzed ${formatDate(resume.analysis.updatedAt)}` : `Status: ${formatResumeStatusLabel(resume.status)}`}
                                </p>
                              </div>
                              <div className="flex flex-col items-end gap-1.5">
                                <ResumeStatusBadge status={resume.status} />
                                {resume.status === "ANALYZED" && resume.analysis && (
                                  <span className="font-mono text-xs font-bold text-white">
                                    ATS {formatScore(resume.analysis.atsScore)}/100
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="mt-3 flex flex-wrap gap-2 border-t border-white/10 pt-2.5">
                              {!isSelected && (
                                <button
                                  type="button"
                                  onClick={() => void handleSelectResume(resume.id)}
                                  className="rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-white/[0.09]"
                                >
                                  Select active
                                </button>
                              )}
                              <Link
                                href={`/dashboard/resume/${encodeURIComponent(resume.id)}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-cyan/30 bg-cyan/10 px-2.5 py-1 text-xs font-semibold text-cyan-100 hover:bg-cyan/20"
                              >
                                <ExternalLink size={12} aria-hidden="true" />
                                View analysis
                              </Link>
                              <a
                                href={`/api/resume/${encodeURIComponent(resume.id)}/download`}
                                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-white/[0.09]"
                              >
                                <Download size={12} aria-hidden="true" />
                                Download
                              </a>
                              <button
                                type="button"
                                onClick={() => void handleAnalyzeResume(resume)}
                                disabled={analyzingId === resume.id || resume.status === "PROCESSING"}
                                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-white/[0.09] disabled:opacity-50"
                              >
                                <RefreshCw size={12} className={analyzingId === resume.id ? "animate-spin" : ""} aria-hidden="true" />
                                {analyzingId === resume.id
                                  ? "Analyzing..."
                                  : resume.status === "PROCESSING"
                                    ? "Processing..."
                                    : resume.status === "FAILED"
                                      ? "Retry analysis"
                                      : resume.status === "ANALYZED"
                                        ? "Re-analyze"
                                        : "Analyze"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmId(resume.id)}
                                disabled={deletingId === resume.id}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-300/25 px-2.5 py-1 text-xs font-semibold text-rose-100 hover:bg-rose-400/10 disabled:opacity-50"
                              >
                                <Trash2 size={12} aria-hidden="true" />
                                Delete
                              </button>
                            </div>

                            {deleteConfirmId === resume.id && (
                              <div role="alertdialog" aria-label={`Confirm deletion of ${resume.fileName}`} className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-300/30 bg-rose-400/10 p-2.5 text-xs text-rose-100">
                                <span>
                                  Confirm delete?{isBusy ? " (Processing is active; delayed completion will be ignored.)" : ""}
                                </span>
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setDeleteConfirmId(null)}
                                    className="rounded border border-white/20 px-2 py-1 text-slate-200 hover:bg-white/10"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteResume(resume.id)}
                                    disabled={deletingId === resume.id}
                                    className="rounded bg-rose-500 px-2 py-1 font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
                                  >
                                    {deletingId === resume.id ? "Deleting…" : "Confirm"}
                                  </button>
                                </div>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    <p className="text-[11px] leading-4 text-slate-400">
                      Original filenames are bound to private storage keys in the current schema; upload a new copy if you want a different filename label.
                    </p>
                  </>
                ) : (
                  <div className="rounded-xl border border-dashed border-white/15 px-4 py-8 text-center">
                    <FileText size={24} className="mx-auto text-slate-400" aria-hidden="true" />
                    <p className="mt-2 text-sm font-semibold text-slate-200">No resumes uploaded yet</p>
                    <p className="mt-1 text-xs text-slate-400">Upload a PDF or DOCX above to run your first ATS analysis.</p>
                  </div>
                )}
              </div>
            </Panel>

            {/* D. Version comparison */}
            {analyzedResumes.length >= 2 && (
              <Panel title="Compare resume versions" className="rounded-2xl">
                <div className="space-y-3 p-4 sm:p-5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="compare-prev" className="block text-xs font-semibold text-slate-300">Previous version</label>
                      <select
                        id="compare-prev"
                        value={selectedComparePrevId}
                        onChange={(event) => setComparePrevId(event.target.value)}
                        className="mt-1 w-full rounded-xl border border-white/15 bg-[#0a1422] px-3 py-2 text-xs text-white"
                      >
                        {analyzedResumes.map((item) => (
                          <option key={item.id} value={item.id}>{item.fileName}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="compare-curr" className="block text-xs font-semibold text-slate-300">Newer version</label>
                      <select
                        id="compare-curr"
                        value={selectedCompareCurrId}
                        onChange={(event) => setCompareCurrId(event.target.value)}
                        className="mt-1 w-full rounded-xl border border-white/15 bg-[#0a1422] px-3 py-2 text-xs text-white"
                      >
                        {analyzedResumes.map((item) => (
                          <option key={item.id} value={item.id}>{item.fileName}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <Button icon={false} variant="secondary" onClick={() => void handleCompareVersions()} disabled={comparing}>
                    <GitCompare size={15} aria-hidden="true" />
                    {comparing ? "Comparing…" : "Compare versions"}
                  </Button>

                  {comparison && (
                    <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.025] p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-white">
                          {comparison.previousFileName} → {comparison.currentFileName}
                        </span>
                        <span className="font-mono font-bold text-cyan">
                          {comparison.previousAtsScore ?? "—"} → {comparison.currentAtsScore ?? "—"}
                          {comparison.scoreDelta !== null
                            ? ` (${comparison.scoreDelta >= 0 ? "+" : ""}${comparison.scoreDelta})`
                            : ""}
                        </span>
                      </div>
                      {comparison.comparisonNotes.map((note) => (
                        <p key={note} className="text-amber-200">{note}</p>
                      ))}
                      <div className="grid gap-2 sm:grid-cols-2">
                        <p className="text-emerald-200">
                          Added skills: {comparison.addedSkills.length ? comparison.addedSkills.join(", ") : "None"}
                        </p>
                        <p className="text-amber-200">
                          Removed skills: {comparison.removedSkills.length ? comparison.removedSkills.join(", ") : "None"}
                        </p>
                        <p className="text-emerald-200">
                          Added sections: {comparison.addedSections.length ? comparison.addedSections.join(", ") : "None"}
                        </p>
                        <p className="text-emerald-200">
                          Resolved issues: {comparison.resolvedRecommendationIssues.length}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </Panel>
            )}
          </div>

          {/* Active Resume Detailed Workspace */}
          <div className="min-w-0 space-y-5">
            {initialLoading || detailLoading ? (
              <Panel className="rounded-2xl p-8">
                <div className="space-y-4">
                  <div className="h-12 animate-pulse rounded-xl bg-white/5" />
                  <div className="h-56 animate-pulse rounded-xl bg-white/5" />
                </div>
              </Panel>
            ) : !activeResume || !activePayload ? (
              <Panel className="rounded-2xl p-8 text-center sm:p-12">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan/25 bg-cyan/10 text-cyan">
                  <Sparkles size={26} aria-hidden="true" />
                </div>
                <h2 className="mt-4 text-xl font-bold text-white">Your resume workspace is ready</h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-300">
                  Upload a PDF or DOCX resume to receive an evidence-backed ATS breakdown, canonical skill mapping, and actionable improvements.
                </p>
              </Panel>
            ) : activeResume.status === "PENDING" || activeResume.status === "PROCESSING" ? (
              <Panel className="rounded-2xl p-6 sm:p-8">
                <div className="flex items-center gap-3">
                  <ResumeStatusBadge status={activeResume.status} />
                  <h2 className="text-lg font-bold text-white">{activeResume.fileName}</h2>
                </div>
                <p role="status" className="mt-4 text-sm leading-6 text-slate-300">
                  {activeResume.status === "PENDING"
                    ? "Your document is stored privately and ready to analyze. Start the analysis to extract its text and generate your ATS score."
                    : "Your document is being extracted and scored. Its ATS analysis will appear as soon as processing finishes."}
                </p>
                {activeResume.status === "PENDING" && (
                  <div className="mt-4">
                    <Button
                      icon={false}
                      onClick={() => void handleAnalyzeResume(activeResume)}
                      disabled={analyzingId === activeResume.id}
                    >
                      <RefreshCw size={15} className={analyzingId === activeResume.id ? "animate-spin" : ""} aria-hidden="true" />
                      {analyzingId === activeResume.id ? "Analyzing resume..." : "Analyze resume"}
                    </Button>
                  </div>
                )}
              </Panel>
            ) : activeResume.status === "FAILED" ? (
              <Panel className="rounded-2xl p-6 sm:p-8">
                <div className="flex items-center gap-3">
                  <ResumeStatusBadge status="FAILED" />
                  <h2 className="text-lg font-bold text-white">{activeResume.fileName}</h2>
                </div>
                <p role="alert" className="mt-4 text-sm leading-6 text-rose-100">
                  We could not complete processing for this resume. If it is a scanned/image-only PDF (OCR is not supported) or encrypted file, export a clean text-based PDF or DOCX and upload again.
                </p>
                <div className="mt-4">
                  <Button icon={false} onClick={() => void handleAnalyzeResume(activeResume)} disabled={analyzingId === activeResume.id}>
                    <RefreshCw size={15} className={analyzingId === activeResume.id ? "animate-spin" : ""} aria-hidden="true" />
                    Retry processing
                  </Button>
                </div>
              </Panel>
            ) : (
              <ResumeAnalysisView
                payload={activePayload}
                onAddMissingSkillsToRoadmap={() => void handleAddMissingSkillsToRoadmap()}
                isAddingToRoadmap={isAddingToRoadmap}
                roadmapFeedback={roadmapFeedback}
              />
            )}
          </div>
        </div>
      </div>
    </>
  );
}
