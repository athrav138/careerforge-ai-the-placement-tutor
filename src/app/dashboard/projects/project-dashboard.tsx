"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock3, FolderKanban, Lightbulb, Search, Star } from "lucide-react";
import Panel from "@/components/ui/panel";
import Button from "@/components/ui/button";
import { filterProjectCatalog, PROJECT_DIFFICULTIES, type ProjectCatalogFilters } from "@/lib/project-catalog-filters";
import type { ProjectSummary } from "@/lib/project-guide-service";

type Recommendation = {
  id: string;
  projectKey: string | null;
  relevanceScore: number;
  reason: string | null;
  status: "RECOMMENDED" | "IN_PROGRESS" | "COMPLETED";
  project: { title: string };
};

const statusLabel = { RECOMMENDED: "Recommended", IN_PROGRESS: "In progress", COMPLETED: "Completed" };
const fieldClass = "mt-1 block w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink outline-none focus:border-cyan";

export default function ProjectDashboard({
  projects,
  initialFilters,
  initialFilterErrors,
}: {
  projects: ProjectSummary[];
  initialFilters: ProjectCatalogFilters;
  initialFilterErrors: string[];
}) {
  const [filters, setFilters] = useState(initialFilters);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [recommendationError, setRecommendationError] = useState("");
  const [loadingRecommendations, setLoadingRecommendations] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [recommendationSchemaLegacy, setRecommendationSchemaLegacy] = useState(false);
  const [visibleCount, setVisibleCount] = useState(24);

  useEffect(() => {
    let active = true;
    void fetch("/api/projects/recommendations", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Unable to load personalized project suggestions.");
        if (!active) return;
        setRecommendations((data.recommendations ?? []).map((item: Recommendation & { project?: { canonicalKey?: string | null; title: string } }) => ({
          ...item,
          projectKey: item.project?.canonicalKey ?? item.projectKey ?? null,
        })));
        setRecommendationSchemaLegacy(data.schemaCompatibility === "legacy-read-only");
      })
      .catch((error: unknown) => { if (active) setRecommendationError(error instanceof Error ? error.message : "Unable to load personalized project suggestions."); })
      .finally(() => { if (active) setLoadingRecommendations(false); });
    return () => { active = false; };
  }, []);

  const recommendationByKey = useMemo(
    () => new Map(recommendations.filter((item) => item.projectKey).map((item) => [item.projectKey!, item])),
    [recommendations],
  );
  const filteredProjects = useMemo(() => {
    const results = filterProjectCatalog(projects, filters);
    return [...results].sort((a, b) => Number(recommendationByKey.has(b.key)) - Number(recommendationByKey.has(a.key)) || a.title.localeCompare(b.title));
  }, [filters, projects, recommendationByKey]);
  const roleOptions = useMemo(() => [...new Map(projects.flatMap((project) => project.roles.map((role) => [role.key, role.title] as const))).entries()].sort((a, b) => a[1].localeCompare(b[1])), [projects]);
  const technologyOptions = useMemo(() => [...new Set(projects.flatMap((project) => project.technologies))].sort((a, b) => a.localeCompare(b)), [projects]);
  const skillOptions = useMemo(() => [...new Set(projects.flatMap((project) => project.skills.map((skill) => skill.name)))].sort((a, b) => a.localeCompare(b)), [projects]);

  const refreshRecommendations = async () => {
    setRefreshing(true);
    setRecommendationError("");
    try {
      const response = await fetch("/api/projects/recommendations/refresh", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to refresh project recommendations.");
      const refreshed = await fetch("/api/projects/recommendations", { cache: "no-store" });
      const latest = await refreshed.json();
      if (!refreshed.ok) throw new Error(latest.error ?? "Unable to reload project recommendations.");
      setRecommendations((latest.recommendations ?? []).map((item: Recommendation & { project?: { canonicalKey?: string | null; title: string } }) => ({
        ...item,
        projectKey: item.project?.canonicalKey ?? item.projectKey ?? null,
      })));
      setRecommendationSchemaLegacy(latest.schemaCompatibility === "legacy-read-only");
    } catch (error) {
      setRecommendationError(error instanceof Error ? error.message : "Unable to refresh project recommendations.");
    } finally {
      setRefreshing(false);
    }
  };

  const updateStatus = async (recommendationId: string, status: Recommendation["status"]) => {
    setUpdatingId(recommendationId);
    setRecommendationError("");
    try {
      const response = await fetch(`/api/projects/recommendations/${recommendationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Unable to update project status.");
      setRecommendations((current) => current.map((item) => item.id === recommendationId ? { ...data.recommendation, projectKey: item.projectKey } : item));
    } catch (error) {
      setRecommendationError(error instanceof Error ? error.message : "Unable to update project status.");
    } finally {
      setUpdatingId(null);
    }
  };

  const clearFilters = () => {
    setFilters({ search: "", role: "", difficulty: "", technology: "", skillName: "" });
    setVisibleCount(24);
  };

  const detailsHref = (key: string) => {
    const params = new URLSearchParams();
    if (filters.search) params.set("q", filters.search);
    if (filters.role) params.set("role", filters.role);
    if (filters.difficulty) params.set("difficulty", filters.difficulty);
    if (filters.technology) params.set("technology", filters.technology);
    if (filters.skillName) params.set("skillName", filters.skillName);
    const from = params.toString();
    return `/dashboard/projects/${encodeURIComponent(key)}${from ? `?from=${encodeURIComponent(from)}` : ""}`;
  };


  return (
    <div className="space-y-6">
      <section aria-labelledby="project-recommendation-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="project-recommendation-heading" className="text-xl font-bold text-ink">Recommended for you</h2>
            <p className="mt-1 text-sm text-muted">Existing recommendations use your target role and skill evidence. Opening a guide does not change proficiency.</p>
          </div>
          <Button type="button" onClick={() => void refreshRecommendations()} disabled={refreshing || recommendationSchemaLegacy} variant="secondary" icon={false}>
            {refreshing ? "Refreshing…" : "Refresh recommendations"}
          </Button>
        </div>
        {recommendationSchemaLegacy && <p role="status" className="rounded-xl border border-amber-300/25 bg-amber-50 px-4 py-3 text-sm text-amber-900">Saved recommendations are read-only until the project progress schema is available.</p>}
        {recommendationError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{recommendationError}</p>}
        {loadingRecommendations ? <Panel className="rounded-xl p-4 text-sm text-muted">Loading recommendations…</Panel> : recommendations.length === 0 ? (
          <Panel className="rounded-xl p-4 text-sm text-muted">No personalized recommendations are saved yet. Browse the catalog below or choose a career and run an analysis to create recommendations.</Panel>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {recommendations.slice(0, 6).map((item) => {
              const project = projects.find((candidate) => candidate.key === item.projectKey);
              return (
                <Panel key={item.id} className="rounded-xl p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div><p className="text-[11px] font-semibold uppercase tracking-wider text-cyan">{project ? `${project.difficulty} · ${project.roles[0]?.title ?? "Career project"}` : "Saved recommendation"}</p><h3 className="mt-1 font-bold text-ink">{item.project.title}</h3></div>
                    <span className="shrink-0 rounded-full bg-cyan/10 px-2.5 py-1 text-xs font-bold text-cyan">{item.relevanceScore}% match</span>
                  </div>
                  <p className="mt-3 text-sm leading-5 text-muted">{item.reason || project?.description || "This saved recommendation remains available, but its project has no exact link to the local guide catalog."}</p>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                    <span className="text-xs text-muted">{statusLabel[item.status]}</span>
                    <div className="flex gap-2">
                      {project ? <Link href={detailsHref(project.key)} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink hover:border-cyan">Details</Link> : <span className="self-center text-xs text-muted">No exact guide key</span>}
                      {!recommendationSchemaLegacy && item.status === "RECOMMENDED" && <Button icon={false} disabled={updatingId === item.id} onClick={() => void updateStatus(item.id, "IN_PROGRESS")}>Start</Button>}
                      {!recommendationSchemaLegacy && item.status === "IN_PROGRESS" && <Button icon={false} disabled={updatingId === item.id} onClick={() => void updateStatus(item.id, "COMPLETED")}><CheckCircle2 size={14} /> Complete</Button>}
                    </div>
                  </div>
                </Panel>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="catalog-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h2 id="catalog-heading" className="text-xl font-bold text-ink">Project catalog</h2><p className="mt-1 text-sm text-muted">{filteredProjects.length} of {projects.length} projects · guide content is read from the versioned local catalog.</p></div>
          <span className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-muted"><FolderKanban size={14} />{projects.filter((project) => project.guideAvailable).length} guides available</span>
        </div>

        {initialFilterErrors.map((message) => <p key={message} role="status" className="rounded-xl border border-amber-300/25 bg-amber-50 px-4 py-3 text-sm text-amber-900">{message}</p>)}

        <Panel className="rounded-2xl p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <label className="text-xs font-semibold text-muted">Search projects
              <span className="relative mt-1 block"><Search size={15} aria-hidden="true" className="absolute left-3 top-3 text-slate-400" /><input value={filters.search} maxLength={100} onChange={(event) => { setFilters((value) => ({ ...value, search: event.target.value })); setVisibleCount(24); }} placeholder="Title, skill, role…" className={`${fieldClass} pl-9`} /></span>
            </label>
            <label className="text-xs font-semibold text-muted">Career role
              <select value={filters.role} onChange={(event) => { setFilters((value) => ({ ...value, role: event.target.value })); setVisibleCount(24); }} className={fieldClass}><option value="">All roles</option>{roleOptions.map(([key, title]) => <option key={key} value={key}>{title}</option>)}</select>
            </label>
            <label className="text-xs font-semibold text-muted">Difficulty
              <select value={filters.difficulty} onChange={(event) => { setFilters((value) => ({ ...value, difficulty: event.target.value })); setVisibleCount(24); }} className={fieldClass}><option value="">All levels</option>{PROJECT_DIFFICULTIES.map((level) => <option key={level} value={level}>{level.charAt(0) + level.slice(1).toLowerCase()}</option>)}</select>
            </label>
            <label className="text-xs font-semibold text-muted">Technology / stack
              <select value={filters.technology} onChange={(event) => { setFilters((value) => ({ ...value, technology: event.target.value })); setVisibleCount(24); }} className={fieldClass}><option value="">All technologies</option>{technologyOptions.map((technology) => <option key={technology} value={technology}>{technology}</option>)}</select>
            </label>
            <label className="text-xs font-semibold text-muted">Canonical skill
              <select value={filters.skillName} onChange={(event) => { setFilters((value) => ({ ...value, skillName: event.target.value })); setVisibleCount(24); }} className={fieldClass}><option value="">All skills</option>{skillOptions.map((skill) => <option key={skill} value={skill}>{skill}</option>)}</select>
            </label>
          </div>
          {(filters.search || filters.role || filters.difficulty || filters.technology || filters.skillName) && <button type="button" onClick={clearFilters} className="mt-3 text-sm font-semibold text-cyan hover:underline">Clear filters</button>}
        </Panel>

        {filteredProjects.length ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filteredProjects.slice(0, visibleCount).map((project) => {
              const recommendation = recommendationByKey.get(project.key);
              return <ProjectCard key={project.key} project={project} recommendation={recommendation} href={detailsHref(project.key)} />;
            })}
          </div>
        ) : (
          <Panel className="rounded-2xl p-8 text-center"><Star className="mx-auto mb-3 text-warning" size={20} /><h3 className="font-bold text-ink">No projects match these filters</h3><p className="mt-2 text-sm text-muted">Change or clear a filter to browse the full catalog.</p><button type="button" onClick={clearFilters} className="mt-4 rounded-lg border border-line px-3 py-2 text-sm font-semibold text-ink">Clear filters</button></Panel>
        )}
        {visibleCount < filteredProjects.length && <div className="text-center"><Button type="button" variant="secondary" onClick={() => setVisibleCount((count) => count + 24)}>Load more projects</Button></div>}
      </section>
    </div>
  );
}

function ProjectCard({ project, recommendation, href }: { project: ProjectSummary; recommendation?: Recommendation; href: string }) {
  return (
    <Panel className="flex min-w-0 flex-col rounded-2xl p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><div className="text-[11px] font-semibold uppercase tracking-wider text-cyan">{project.difficulty} · {project.roles.find((role) => role.isPrimary)?.title ?? project.roles[0]?.title ?? "Career project"}</div><h3 className="mt-1 break-words text-base font-bold text-ink">{project.title}</h3></div>
        {recommendation && <span className="shrink-0 rounded-full bg-cyan/10 px-2.5 py-1 text-[11px] font-bold text-cyan">{recommendation.relevanceScore}% match</span>}
      </div>
      <p className="mt-3 line-clamp-3 text-sm leading-5 text-muted">{project.description}</p>
      {recommendation?.reason && <p className="mt-3 rounded-lg border-l-2 border-cyan bg-cyan/5 px-3 py-2 text-xs leading-5 text-ink">{recommendation.reason}</p>}
      <dl className="mt-4 grid grid-cols-2 gap-3 text-xs"><div><dt className="font-semibold uppercase tracking-wide text-muted">Duration</dt><dd className="mt-1 flex items-center gap-1.5 text-ink"><Clock3 size={13} />{project.estimatedHours} hours</dd></div><div><dt className="font-semibold uppercase tracking-wide text-muted">Role links</dt><dd className="mt-1 text-ink">{project.roles.length} career role{project.roles.length === 1 ? "" : "s"}</dd></div></dl>
      <div className="mt-4"><p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Suggested stack</p><p className="mt-1 line-clamp-2 text-xs text-ink">{project.technologies.slice(0, 4).join(", ") || "Choose tools that match the role and project brief."}</p></div>
      <div className="mt-3"><p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Required skills</p><ul className="mt-1 flex flex-wrap gap-1.5">{project.skills.slice(0, 5).map((skill) => <li key={skill.key} className="rounded-full border border-line px-2 py-1 text-[11px] text-ink">{skill.name}</li>)}{project.skills.length > 5 && <li className="px-1 py-1 text-[11px] text-muted">+{project.skills.length - 5}</li>}</ul></div>
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-4 mt-4"><span className="text-xs text-muted">{project.guideAvailable ? "Learning guide" : "Guide unavailable"}</span><Link href={href} className="rounded-lg bg-cyan px-3 py-2 text-xs font-semibold text-slate-950 hover:opacity-90">Project details</Link></div>
    </Panel>
  );
}
