"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import { Check, CheckCircle2, Copy, ExternalLink, Globe, Lightbulb, RefreshCw } from "lucide-react";

type Evidence = {
  id: string;
  status: string;
  repositoryUrl: string | null;
  demoUrl: string | null;
  summary: string | null;
  skillsDemonstrated: string[];
  completedAt: string | null;
  project: { title: string };
};

type Publication = { available: boolean; enabled: boolean; path: string | null };

export default function Portfolio() {
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [publication, setPublication] = useState<Publication | null>(null);
  const [copied, setCopied] = useState(false);

  const loadEvidence = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const [response, publicationResponse] = await Promise.all([
        fetch("/api/projects/recommendations/history", { cache: "no-store", signal }),
        fetch("/api/portfolio/share", { cache: "no-store", signal }),
      ]);
      const [data, publicationData] = await Promise.all([response.json(), publicationResponse.json()]);
      if (!response.ok) throw new Error(data.error ?? "Unable to load portfolio evidence.");
      if (!publicationResponse.ok) throw new Error(publicationData.error ?? "Unable to load portfolio sharing settings.");
      if (!Array.isArray(data.history)) throw new Error("Portfolio evidence response was invalid.");
      if (typeof publicationData.available !== "boolean" || typeof publicationData.enabled !== "boolean") {
        throw new Error("Portfolio sharing response was invalid.");
      }
      setEvidence(data.history.filter((item: Evidence) => item.status === "COMPLETED"));
      setPublication(publicationData as Publication);
    } catch (loadError) {
      if (signal?.aborted) return;
      setError(loadError instanceof Error ? loadError.message : "Unable to load portfolio evidence.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  const publicUrl = publication?.path
    ? typeof window === "undefined" ? publication.path : new URL(publication.path, window.location.origin).toString()
    : "";

  const copyPublicLink = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy the link. Select and copy it from the field instead.");
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadEvidence(controller.signal));
    return () => controller.abort();
  }, [loadEvidence]);

  return (
    <>
      <DashboardHeader title="Digital career portfolio" subtitle="Completed recommended projects become evidence of your placement preparation." />
      <Panel className="mb-5 rounded-xl p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="font-bold text-ink">Public portfolio link</h2>
            {!publication ? (
              <p className="mt-1 text-sm text-muted">Loading sharing settings.</p>
            ) : !publication.available ? (
              <p className="mt-1 text-sm text-amber-700">Public sharing is unavailable until account settings can be saved.</p>
            ) : publication.enabled && publicUrl ? (
              <>
                <p className="mt-1 text-sm text-muted">Anyone with this link can view your public portfolio.</p>
                <input aria-label="Public portfolio link" readOnly value={publicUrl} className="mt-3 w-full rounded-lg border border-line bg-slate-50 px-3 py-2 text-sm text-ink sm:min-w-[24rem]" onFocus={(event) => event.currentTarget.select()} />
              </>
            ) : (
              <p className="mt-1 text-sm text-muted">Set portfolio visibility to Public in Settings to create a shareable link.</p>
            )}
          </div>
          {publication?.enabled && publicUrl ? (
            <div className="flex shrink-0 gap-2">
              <button type="button" onClick={() => void copyPublicLink()} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line px-3 text-sm font-semibold text-ink hover:bg-slate-50">
                {copied ? <Check size={15} /> : <Copy size={15} />}{copied ? "Copied" : "Copy link"}
              </button>
              <a href={publication.path ?? undefined} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-cyan-400 px-3 text-sm font-semibold text-slate-950 hover:opacity-90">
                Preview <ExternalLink size={14} />
              </a>
            </div>
          ) : publication?.available && (
            <Link href="/dashboard/settings" className="inline-flex min-h-10 shrink-0 items-center rounded-lg border border-line px-3 text-sm font-semibold text-ink hover:bg-slate-50">
              Open Settings
            </Link>
          )}
        </div>
      </Panel>
      {error && <Panel className="mb-5 rounded-xl border-rose-200 p-5"><div role="alert"><p className="text-sm text-rose-700">{error}</p><button type="button" onClick={() => void loadEvidence()} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-semibold text-ink hover:bg-slate-50"><RefreshCw size={15} /> Try again</button></div></Panel>}
      {loading ? <Panel className="rounded-xl p-5 text-sm text-muted">Loading portfolio evidence.</Panel> : error ? null : evidence.length ? (
        <div className="grid gap-5 md:grid-cols-2">
          {evidence.map((item) => <Panel key={item.id} className="rounded-xl p-4">
            <div className="mb-4 flex items-start justify-between gap-4"><div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-lg border border-success/20 bg-success/10 text-success"><Lightbulb size={18} /></div><div><div className="text-xs font-mono tracking-widest text-muted">PROJECT EVIDENCE</div><h2 className="mt-1 font-bold text-ink">{item.project.title}</h2></div></div><CheckCircle2 className="text-success" size={18} /></div>
            <p className="text-sm leading-relaxed text-muted">{item.summary || "Completed as part of a targeted placement preparation plan."}</p>
            <div className="mt-4"><div className="text-xs font-semibold text-muted">SKILLS DEMONSTRATED</div><p className="mt-1 text-sm capitalize text-ink">{item.skillsDemonstrated.join(", ") || "Project skills"}</p></div>
            {(item.repositoryUrl || item.demoUrl) && <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold text-cyan">{item.repositoryUrl && <a className="inline-flex items-center gap-1" href={item.repositoryUrl} target="_blank" rel="noreferrer">Repository <ExternalLink size={14} /></a>}{item.demoUrl && <a className="inline-flex items-center gap-1" href={item.demoUrl} target="_blank" rel="noreferrer">Live demo <ExternalLink size={14} /></a>}</div>}
          </Panel>)}
        </div>
      ) : <Panel className="rounded-xl p-5"><Globe className="mb-3 text-cyan" size={21} /><h2 className="font-bold text-ink">No completed project evidence yet</h2><p className="mt-2 text-sm text-muted">Complete a recommended project from the Projects page to add its demonstrated skills here.</p></Panel>}
    </>
  );
}
