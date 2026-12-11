"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import { Check, CheckCircle2, Copy, ExternalLink, Globe, Lightbulb, RefreshCw, Plus, Save } from "lucide-react";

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
type PortfolioData = { profile: { name: string; headline: string | null; summary: string | null; education: { institution: string | null; degree: string | null; department: string | null; graduationYear: number | null; cgpa: number | null }; targetRole: string | null; skillSources: { id: string; name: string; category: string; declaredProficiency: string | null; assessed: boolean }[]; skills: { id: string; name: string; category: string; position: number }[]; projects: { id: string; title: string; description: string | null; technologies: string[]; skillsDemonstrated: string[]; repositoryUrl: string | null; demoUrl: string | null; featured: boolean; isPublic: boolean; status: string; position: number }[]; completedProjectEvidence: Evidence[]; github: { username: string; publicRepositoryCount: number } | null; linkedin: { headline: string | null; imported: boolean } | null; resumeAvailable: boolean }; completion: { percent: number; categories: { key: string; label: string; weight: number; done: boolean; scored: boolean }[] } };

export default function Portfolio() {
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [publication, setPublication] = useState<Publication | null>(null);
  const [copied, setCopied] = useState(false);
  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null);
  const [headline, setHeadline] = useState("");
  const [summary, setSummary] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [projectTitle, setProjectTitle] = useState("");
  const [generating, setGenerating] = useState(false);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);

  const loadEvidence = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const [response, publicationResponse] = await Promise.all([
        fetch("/api/portfolio", { cache: "no-store", signal }),
        fetch("/api/portfolio/share", { cache: "no-store", signal }),
      ]);
      const [data, publicationData] = await Promise.all([response.json(), publicationResponse.json()]);
      if (!response.ok) throw new Error(data.error ?? "Unable to load portfolio evidence.");
      if (!publicationResponse.ok) throw new Error(publicationData.error ?? "Unable to load portfolio sharing settings.");
      if (!data.profile || !data.completion) throw new Error("Portfolio response was invalid.");
      if (typeof publicationData.available !== "boolean" || typeof publicationData.enabled !== "boolean") {
        throw new Error("Portfolio sharing response was invalid.");
      }
      setPortfolio(data as PortfolioData);
      setHeadline(data.profile.headline ?? "");
      setSummary(data.profile.summary ?? "");
      setSelectedSkills(data.profile.skills.map((skill: {id: string}) => skill.id));
      setEvidence(data.profile.completedProjectEvidence ?? []);
      setPublication(publicationData as Publication);
    } catch (loadError) {
      if (signal?.aborted) return;
      setError(loadError instanceof Error ? loadError.message : "Unable to load portfolio evidence.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  const saveProfile = async () => {
    setSaving(true); setNotice("");
    try {
      const res = await fetch("/api/portfolio", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ headline, summary }) });
      const data = await res.json(); if (!res.ok) throw new Error(data.error ?? "Unable to save profile.");
      setNotice("Portfolio profile saved."); void loadEvidence();
    } catch (e) { setNotice(e instanceof Error ? e.message : "Unable to save profile."); }
    finally { setSaving(false); }
  };

  const createProject = async () => {
    if (!projectTitle.trim()) return;
    const res = await fetch("/api/portfolio/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: projectTitle, status: "IN_PROGRESS" }) });
    const data = await res.json(); if (!res.ok) { setNotice(data.error ?? "Unable to add project."); return; }
    setProjectTitle(""); setNotice("Project added."); void loadEvidence();
  };

  const suggestSummary = async (style: "concise" | "detailed") => {
    setGenerating(true); setNotice("");
    try {
      const res = await fetch("/api/portfolio/summary-suggestion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ style }) });
      const data = await res.json(); if (!res.ok) throw new Error(data.error ?? "Unable to generate summary.");
      setSummary(data.suggestion);
      setNotice("Suggestion added to the editor. Review it, then save when ready.");
    } catch (e) { setNotice(e instanceof Error ? e.message : "Unable to generate summary."); }
    finally { setGenerating(false); }
  };

  const saveSkills = async () => {
    const res = await fetch("/api/portfolio", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ skillIds: selectedSkills }) });
    const data = await res.json(); setNotice(res.ok ? "Skills showcase saved." : data.error ?? "Unable to save skills.");
    if (res.ok) void loadEvidence();
  };
  const toggleProjectVisibility = async (id: string, isPublic: boolean) => {
    const res = await fetch(`/api/portfolio/projects/${encodeURIComponent(id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isPublic }) });
    const data = await res.json(); if (!res.ok) setNotice(data.error ?? "Unable to update project visibility."); else void loadEvidence();
  };
  const removeProject = async (id: string) => {
    if (!window.confirm("Remove this portfolio entry? This does not remove your CareerForge project recommendation.")) return;
    const res = await fetch(`/api/portfolio/projects/${encodeURIComponent(id)}`, { method: "DELETE" });
    const data = await res.json(); if (!res.ok) setNotice(data.error ?? "Unable to remove project."); else void loadEvidence();
  };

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
      {portfolio && <>
        <Panel className="mb-5 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-widest text-muted">Portfolio completeness</p><p className="mt-1 text-3xl font-bold text-ink">{portfolio.completion.percent}%</p></div><div className="h-3 min-w-40 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-cyan-400" style={{ width: `${portfolio.completion.percent}%` }} /></div></div>
          <div className="mt-4 flex flex-wrap gap-2">{portfolio.completion.categories.filter((item) => item.scored && !item.done).map((item) => <span key={item.key} className="rounded-full bg-amber-50 px-3 py-1 text-xs text-amber-800">{item.label} incomplete</span>)}</div>
        </Panel>
        <div className="mb-5 grid gap-5 lg:grid-cols-2">
          <Panel className="rounded-xl p-5"><h2 className="font-bold text-ink">Professional identity</h2><p className="mt-1 text-sm text-muted">Use information you can support with your profile and work.</p>
            <label className="mt-4 block text-sm font-semibold text-ink">Headline<input maxLength={120} value={headline} onChange={(e) => setHeadline(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-3 py-2 font-normal" placeholder={portfolio.profile.targetRole ?? "Your professional headline"} /></label>
            <label className="mt-3 block text-sm font-semibold text-ink">Summary<textarea maxLength={1200} rows={5} value={summary} onChange={(e) => setSummary(e.target.value)} className="mt-1 w-full rounded-lg border border-line px-3 py-2 font-normal" placeholder="Describe your focus, skills, and work in your own words." /></label>
            <div className="mt-2 flex flex-wrap gap-2"><button type="button" disabled={generating} onClick={() => void suggestSummary("concise")} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink disabled:opacity-50">{generating ? "Generating…" : "Suggest concise summary"}</button><button type="button" disabled={generating} onClick={() => void suggestSummary("detailed")} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink disabled:opacity-50">Suggest detailed summary</button></div>
            <button type="button" onClick={() => void saveProfile()} disabled={saving} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg bg-cyan-400 px-4 text-sm font-semibold text-slate-950 disabled:opacity-50"><Save size={15} />{saving ? "Saving…" : "Save profile"}</button>
            {notice && <p role="status" className="mt-2 text-sm text-muted">{notice}</p>}
          </Panel>
          <Panel className="rounded-xl p-5"><h2 className="font-bold text-ink">Profile evidence</h2><p className="mt-2 text-sm text-muted">{portfolio.profile.name}{portfolio.profile.targetRole ? ` · ${portfolio.profile.targetRole}` : ""}</p><p className="mt-1 text-sm text-muted">{[portfolio.profile.education.degree, portfolio.profile.education.department, portfolio.profile.education.institution, portfolio.profile.education.graduationYear].filter(Boolean).join(" · ") || "Add education in your profile."}</p>
            <div className="mt-4"><h3 className="text-sm font-semibold text-ink">Skills showcase</h3><div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">{portfolio.profile.skillSources.map((skill) => <label key={skill.id} className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={selectedSkills.includes(skill.id)} onChange={(event) => setSelectedSkills((current) => event.target.checked ? [...current, skill.id] : current.filter((id) => id !== skill.id))} />{skill.name}{skill.declaredProficiency ? <span className="text-xs text-muted">({skill.declaredProficiency}, self declared)</span> : null}</label>)}</div><button type="button" onClick={() => void saveSkills()} className="mt-3 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink">Save skills selection</button></div>
            <p className="mt-4 text-sm text-muted">{portfolio.profile.github ? `GitHub connected: ${portfolio.profile.github.username} · ${portfolio.profile.github.publicRepositoryCount} public repositories` : "GitHub not connected"}</p><p className="mt-1 text-sm text-muted">{portfolio.profile.linkedin ? `LinkedIn profile imported${portfolio.profile.linkedin.headline ? ` · ${portfolio.profile.linkedin.headline}` : ""}` : "LinkedIn profile not imported"} · Resume {portfolio.profile.resumeAvailable ? "available" : "not uploaded"}</p>
          </Panel>
        </div>
        <Panel className="mb-5 rounded-xl p-5"><h2 className="font-bold text-ink">Your projects</h2><div className="mt-3 flex gap-2"><input aria-label="Project title" value={projectTitle} onChange={(e) => setProjectTitle(e.target.value)} maxLength={120} className="min-h-10 flex-1 rounded-lg border border-line px-3 text-sm" placeholder="Add a project title" /><button type="button" onClick={() => void createProject()} className="inline-flex items-center gap-2 rounded-lg bg-cyan-400 px-3 text-sm font-semibold text-slate-950"><Plus size={15} />Add project</button></div><div className="mt-4 grid gap-3 sm:grid-cols-2">{portfolio.profile.projects.map((project) => <article key={project.id} className="rounded-lg border border-line p-4"><h3 className="font-semibold text-ink">{project.title}</h3><p className="mt-1 text-xs text-muted">{project.status.replaceAll("_", " ")}{project.featured ? " · Featured" : ""}{!project.isPublic ? " · Private" : ""}</p><div className="mt-3 flex gap-3 text-xs font-semibold"><button type="button" onClick={() => void toggleProjectVisibility(project.id, !project.isPublic)} className="text-cyan">{project.isPublic ? "Make private" : "Make public"}</button><button type="button" onClick={() => void removeProject(project.id)} className="text-rose-700">Remove</button></div></article>)}</div></Panel>
      </>}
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
