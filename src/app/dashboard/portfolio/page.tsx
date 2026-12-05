"use client";

import { useCallback, useEffect, useState } from "react";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import { CheckCircle2, ExternalLink, Globe, Lightbulb, RefreshCw } from "lucide-react";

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

export default function Portfolio() {
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadEvidence = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/projects/recommendations/history", { cache: "no-store", signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to load portfolio evidence.");
      if (!Array.isArray(data.history)) throw new Error("Portfolio evidence response was invalid.");
      setEvidence(data.history.filter((item: Evidence) => item.status === "COMPLETED"));
    } catch (loadError) {
      if (signal?.aborted) return;
      setError(loadError instanceof Error ? loadError.message : "Unable to load portfolio evidence.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve().then(() => loadEvidence(controller.signal));
    return () => controller.abort();
  }, [loadEvidence]);

  return (
    <>
      <DashboardHeader title="Digital career portfolio" subtitle="Completed recommended projects become evidence of your placement preparation." />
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
