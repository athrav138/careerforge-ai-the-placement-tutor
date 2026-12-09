"use client";

import { formatScore } from "@/lib/format-score";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import Button from "@/components/ui/button";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock3,
  FileText,
  LoaderCircle,
  PlusCircle,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";

type ResumeAnalysis = {
  atsScore: number;
  sectionScore: number | null;
  matchedSkills: string[];
  missingSkills: string[];
  recommendations: string[];
  detectedSkills: string[];
};

type ResumeItem = {
  id: string;
  fileName: string;
  createdAt: string;
  status: string;
  targetCareer?: { title: string } | null;
  analysis?: ResumeAnalysis | null;
};

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(date);
}

function statusLabel(status: string) {
  if (status === "ANALYZED") return "Analysis ready";
  if (status === "PENDING") return "Queued";
  if (status === "PROCESSING") return "Processing";
  if (status === "FAILED") return "Needs attention";
  return "Uploaded";
}

function ScoreCard({ label, value, detail }: { label: string; value: number | null; detail: string }) {
  const measured = value !== null && Number.isFinite(value);
  const boundedValue = measured ? Math.max(0, Math.min(100, value)) : 0;
  return (
    <Panel className="rounded-2xl p-5">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-300">{label}</p>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="text-4xl font-black tabular-nums text-white">{measured ? formatScore(value) : "—"}</span>
        {measured && <span className="text-sm font-medium text-slate-400">/ 100</span>}
      </div>
      <p className="mt-2 text-sm text-slate-300">{detail}</p>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10" role={measured ? "meter" : undefined} aria-label={measured ? label : undefined} aria-valuemin={measured ? 0 : undefined} aria-valuemax={measured ? 100 : undefined} aria-valuenow={measured ? boundedValue : undefined}>
        <div className="h-full rounded-full bg-gradient-to-r from-blue-400 to-cyan transition-[width]" style={{ width: `${boundedValue}%` }} />
      </div>
    </Panel>
  );
}

export default function ResumeAnalyzerPage() {
  const [resumes, setResumes] = useState<ResumeItem[]>([]);
  const [activeResume, setActiveResume] = useState<ResumeItem | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isAddingToRoadmap, setIsAddingToRoadmap] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState("");
  const [roadmapMessage, setRoadmapMessage] = useState("");

  const fetchResumeDetails = useCallback(async (id: string, signal?: AbortSignal) => {
    const response = await fetch(`/api/resume/${id}`, { cache: "no-store", signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load this resume.");
    setActiveResume(data.resume);
  }, []);

  const fetchResumes = useCallback(async (preferredId?: string, signal?: AbortSignal) => {
    const response = await fetch("/api/resume", { cache: "no-store", signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load your resumes.");
    const items: ResumeItem[] = data.resumes ?? [];
    if (signal?.aborted) return;
    setResumes(items);
    const selected = items.find((item) => item.id === preferredId) ?? items[0];
    if (selected) await fetchResumeDetails(selected.id, signal);
    else setActiveResume(null);
  }, [fetchResumeDetails]);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => fetchResumes(undefined, controller.signal))
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) setError(loadError instanceof Error ? loadError.message : "Unable to load your resumes.");
      })
      .finally(() => { if (!controller.signal.aborted) setInitialLoading(false); });
    return () => controller.abort();
  }, [fetchResumes]);

  const activeResumeId = activeResume?.id;
  const activeResumeStatus = activeResume?.status;

  useEffect(() => {
    if (!activeResumeId || !activeResumeStatus || !["PENDING", "PROCESSING"].includes(activeResumeStatus)) return;

    const controller = new AbortController();
    let attempts = 0;
    const interval = setInterval(() => {
      attempts += 1;
      if (attempts > 100) {
        clearInterval(interval);
        setError("Resume processing is taking longer than expected. Refresh to check its status.");
        return;
      }
      void fetchResumeDetails(activeResumeId, controller.signal).catch(() => undefined);
    }, 3_000);

    return () => {
      clearInterval(interval);
      controller.abort();
    };
  }, [activeResumeId, activeResumeStatus, fetchResumeDetails]);

  const uploadFile = async (file?: File) => {
    if (!file) return;
    setError("");
    setRoadmapMessage("");
    if (file.size > MAX_UPLOAD_BYTES) {
      setError("This file is larger than 5 MB. Choose a smaller PDF or DOCX file.");
      return;
    }
    const extension = file.name.toLowerCase().split(".").pop();
    if (extension !== "pdf" && extension !== "docx") {
      setError("Choose a PDF or DOCX file.");
      return;
    }

    setIsUploading(true);
    const formData = new FormData();
    formData.append("file", file);
    try {
      const response = await fetch("/api/resume/upload", { method: "POST", body: formData });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Resume upload failed.");
      await fetchResumes(data.resumeId);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Resume upload failed.");
    } finally {
      setIsUploading(false);
    }
  };

  const analyzeResume = async () => {
    if (!activeResume) return;
    setIsAnalyzing(true);
    setError("");
    try {
      const response = await fetch(`/api/resume/${activeResume.id}/analyze`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to analyze this resume.");
      await fetchResumes(activeResume.id);
    } catch (analysisError) {
      setError(analysisError instanceof Error ? analysisError.message : "Unable to analyze this resume.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const deleteResume = async () => {
    if (!activeResume) return;
    setIsDeleting(true);
    setError("");
    try {
      const response = await fetch(`/api/resume/${activeResume.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to delete this resume.");
      await fetchResumes();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Unable to delete this resume.");
    } finally {
      setIsDeleting(false);
    }
  };

  const addMissingSkillsToRoadmap = async () => {
    if (!activeResume?.analysis?.missingSkills.length) return;
    setIsAddingToRoadmap(true);
    setError("");
    setRoadmapMessage("");
    try {
      const response = await fetch("/api/roadmap/update-from-resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ missingSkills: activeResume.analysis.missingSkills }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to add missing skills to your roadmap.");
      setRoadmapMessage(`${data.addedCount ?? 0} roadmap task${data.addedCount === 1 ? "" : "s"} added.`);
    } catch (roadmapError) {
      setError(roadmapError instanceof Error ? roadmapError.message : "Unable to update your roadmap.");
    } finally {
      setIsAddingToRoadmap(false);
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    void uploadFile(event.dataTransfer.files?.[0]);
  };

  return (
    <>
      <DashboardHeader title="Resume analyzer" subtitle="Review your resume against your target career and turn the findings into clear next steps." />

      <div className="space-y-6">
        {error && (
          <div role="alert" className="flex items-start gap-3 rounded-xl border border-rose-300/25 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
            <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-300" />
            <p>{error}</p>
          </div>
        )}
        {roadmapMessage && <p role="status" className="rounded-xl border border-emerald-300/25 bg-emerald-300/10 px-4 py-3 text-sm text-emerald-100">{roadmapMessage}</p>}

        <div className="grid gap-5 xl:grid-cols-[0.85fr_1.15fr]">
          <div className="space-y-5">
            <Panel title="Upload a resume" className="rounded-2xl">
              <div className="p-4 sm:p-5">
                <div
                  onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }}
                  onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragging(false); }}
                  onDrop={handleDrop}
                  className={`rounded-2xl border border-dashed p-6 text-center transition-colors sm:p-8 ${isDragging ? "border-cyan bg-cyan/10" : "border-white/20 bg-white/[0.025] hover:border-cyan/50 hover:bg-white/[0.04]"}`}
                >
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan/20 bg-cyan/10 text-cyan">
                    {isUploading ? <LoaderCircle size={25} className="animate-spin" /> : <Upload size={25} />}
                  </div>
                  <h2 className="mt-4 font-bold text-white">{isDragging ? "Drop your resume here" : "Add your resume"}</h2>
                  <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-slate-300">Choose a PDF or DOCX file, or drag it into this area. Maximum file size: 5 MB.</p>
                  <label className={`mt-5 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-blue-400 to-cyan px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:brightness-110 focus-within:ring-2 focus-within:ring-cyan focus-within:ring-offset-2 focus-within:ring-offset-[#101c2d] ${isUploading ? "pointer-events-none opacity-60" : ""}`}>
                    <FileText size={16} /> {isUploading ? "Uploading…" : "Choose file"}
                    <input type="file" className="sr-only" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(event) => { void uploadFile(event.target.files?.[0]); event.currentTarget.value = ""; }} disabled={isUploading} />
                  </label>
                  <p className="mt-3 text-xs text-slate-400">Your original file stays in your account until you delete it.</p>
                </div>
              </div>
            </Panel>

            <Panel title={`Your resumes${resumes.length ? ` (${resumes.length})` : ""}`} className="rounded-2xl">
              <div className="p-3 sm:p-4">
                {initialLoading ? (
                  <div className="space-y-3" aria-label="Loading resumes"><div className="h-16 animate-pulse rounded-xl bg-white/5" /><div className="h-16 animate-pulse rounded-xl bg-white/5" /></div>
                ) : resumes.length ? (
                  <ul className="space-y-2">
                    {resumes.map((resume) => {
                      const selected = activeResume?.id === resume.id;
                      return (
                        <li key={resume.id}>
                          <button type="button" onClick={() => { setError(""); void fetchResumeDetails(resume.id).catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : "Unable to load this resume.")); }} className={`flex w-full min-w-0 items-center gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan ${selected ? "border-cyan/40 bg-cyan/[0.08]" : "border-white/10 bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.05]"}`} aria-current={selected ? "true" : undefined}>
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-cyan"><FileText size={18} /></span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold text-white">{resume.fileName}</span>
                              <span className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-400"><span>{formatDate(resume.createdAt)}</span><span aria-hidden="true">·</span><span>{statusLabel(resume.status)}</span></span>
                            </span>
                            {selected && <CheckCircle2 size={17} className="shrink-0 text-cyan" aria-label="Selected" />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="rounded-xl border border-dashed border-white/15 px-4 py-6 text-center">
                    <FileText size={22} className="mx-auto text-slate-400" />
                    <p className="mt-2 text-sm font-medium text-slate-200">No resumes uploaded yet</p>
                    <p className="mt-1 text-xs text-slate-400">Your uploaded files will appear here.</p>
                  </div>
                )}
              </div>
            </Panel>
          </div>

          <div className="min-w-0 space-y-5">
            {initialLoading ? (
              <Panel className="rounded-2xl p-8"><div className="mx-auto h-40 max-w-lg animate-pulse rounded-xl bg-white/5" /></Panel>
            ) : !activeResume ? (
              <Panel className="rounded-2xl p-8 text-center sm:p-12">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-cyan/20 bg-cyan/10 text-cyan"><Sparkles size={28} /></div>
                <h2 className="mt-5 text-xl font-bold text-white">Your resume workspace is ready</h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-300">Upload a resume to see its analysis, matched skills, missing skills, and tailored improvement suggestions.</p>
              </Panel>
            ) : (
              <>
                <Panel className="rounded-2xl p-5 sm:p-6">
                  <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-cyan/20 bg-cyan/10 text-cyan"><FileText size={21} /></span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-cyan">Selected resume</p>
                        <h2 className="mt-1 break-words text-lg font-bold text-white">{activeResume.fileName}</h2>
                        <p className="mt-1 text-sm text-slate-300">Target career: {activeResume.targetCareer?.title || "Not selected in profile"}</p>
                        <span className={`mt-3 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${activeResume.analysis ? "border-emerald-300/25 bg-emerald-300/10 text-emerald-100" : "border-amber-300/25 bg-amber-300/10 text-amber-100"}`}>
                          {activeResume.analysis ? <CheckCircle2 size={13} /> : <Clock3 size={13} />}{statusLabel(activeResume.status)}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 lg:justify-end">
                      <button type="button" onClick={deleteResume} disabled={isDeleting || isAnalyzing} className="inline-flex items-center gap-2 rounded-xl border border-rose-300/25 px-3.5 py-2.5 text-sm font-semibold text-rose-100 transition hover:bg-rose-300/10 disabled:opacity-50"><Trash2 size={15} />{isDeleting ? "Deleting…" : "Delete"}</button>
                      <Button icon={false} onClick={() => void analyzeResume()} disabled={isAnalyzing || isDeleting || !activeResume.targetCareer || !["UPLOADED", "ANALYZED"].includes(activeResume.status)}>
                        {isAnalyzing ? <RefreshCw size={15} className="animate-spin" /> : <Sparkles size={15} />}{isAnalyzing ? "Analyzing…" : activeResume.analysis ? "Reanalyze resume" : "Analyze resume"}
                      </Button>
                    </div>
                  </div>
                  {!activeResume.targetCareer && <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-300/25 bg-amber-300/10 p-4 text-sm text-amber-100"><AlertCircle size={17} className="mt-0.5 shrink-0" /><div><p className="font-semibold">Choose a target career first</p><p className="mt-1 text-amber-100/80">Resume matching needs a target role from your profile.</p><Link href="/dashboard/profile" className="mt-2 inline-flex items-center gap-1 font-semibold text-amber-100 underline underline-offset-4">Update profile <ArrowRight size={13} /></Link></div></div>}
                  {!activeResume.analysis && (activeResume.status === "PENDING" || activeResume.status === "PROCESSING") && <p role="status" className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm leading-6 text-slate-300">Your resume is stored privately and is being processed. This page will update when it is ready.</p>}
                  {!activeResume.analysis && activeResume.status === "FAILED" && <p role="alert" className="mt-5 rounded-xl border border-rose-300/25 bg-rose-300/10 p-4 text-sm leading-6 text-rose-100">We couldn’t process this resume. Please try uploading it again.</p>}
                  {!activeResume.analysis && activeResume.status === "UPLOADED" && activeResume.targetCareer && <p className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm leading-6 text-slate-300">Your file is saved. Run the analysis to see career match, section completeness, skills, and suggested improvements.</p>}
                </Panel>

                {activeResume.analysis && (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <ScoreCard label="Career match" value={activeResume.analysis.atsScore} detail="Role alignment score from the resume analysis" />
                      <ScoreCard label="Section completeness" value={activeResume.analysis.sectionScore} detail={activeResume.analysis.sectionScore === null ? "Not measured under the current rubric. Reanalyze this resume to generate a current section score." : "Coverage of key resume sections"} />
                    </div>

                    <div className="grid gap-5 lg:grid-cols-2">
                      <Panel title="Career skills" className="rounded-2xl">
                        <div className="space-y-5 p-4 sm:p-5">
                          <SkillList title="Matched skills" skills={activeResume.analysis.matchedSkills} tone="emerald" empty="No matched skills were detected." />
                          <div className="border-t border-white/10" />
                          <SkillList title="Skills to strengthen" skills={activeResume.analysis.missingSkills} tone="amber" empty="No missing skills were identified for this role." />
                          {activeResume.analysis.missingSkills.length > 0 && <button type="button" onClick={() => void addMissingSkillsToRoadmap()} disabled={isAddingToRoadmap} className="inline-flex items-center gap-2 rounded-lg border border-cyan/25 px-3 py-2 text-sm font-semibold text-cyan-100 hover:bg-cyan/10 disabled:opacity-50"><PlusCircle size={15} />{isAddingToRoadmap ? "Adding to roadmap…" : "Add missing skills to roadmap"}</button>}
                        </div>
                      </Panel>

                      <Panel title="Recommended improvements" className="rounded-2xl">
                        <div className="p-4 sm:p-5">
                          {activeResume.analysis.recommendations.length ? <ol className="space-y-3">{activeResume.analysis.recommendations.map((recommendation, index) => <li key={`${index}-${recommendation}`} className="flex gap-3 rounded-xl border border-white/10 bg-white/[0.025] p-3.5"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cyan/10 text-xs font-bold text-cyan">{index + 1}</span><span className="pt-0.5 text-sm leading-6 text-slate-200">{recommendation}</span></li>)}</ol> : <p className="text-sm leading-6 text-slate-300">No additional recommendations are available for this analysis.</p>}
                        </div>
                      </Panel>
                    </div>

                    <Panel title="Detected keywords" className="rounded-2xl">
                      <div className="p-4 sm:p-5">
                        {activeResume.analysis.detectedSkills.length ? <div className="flex flex-wrap gap-2">{activeResume.analysis.detectedSkills.map((skill) => <span key={skill} className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200">{skill}</span>)}</div> : <p className="text-sm text-slate-300">No keywords were detected in this file.</p>}
                      </div>
                    </Panel>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

function SkillList({ title, skills, tone, empty }: { title: string; skills: string[]; tone: "emerald" | "amber"; empty: string }) {
  const styles = tone === "emerald"
    ? "border-emerald-300/20 bg-emerald-300/10 text-emerald-100"
    : "border-amber-300/20 bg-amber-300/10 text-amber-100";
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-white">{title}<span className="ml-2 text-xs font-medium text-slate-400">{skills.length}</span></h3>
      {skills.length ? <div className="flex flex-wrap gap-2">{skills.map((skill) => <span key={skill} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium ${styles}`}>{tone === "emerald" ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}{skill}</span>)}</div> : <p className="text-sm text-slate-400">{empty}</p>}
    </div>
  );
}
