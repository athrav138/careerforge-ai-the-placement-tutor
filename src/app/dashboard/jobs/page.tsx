"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Briefcase, ExternalLink, RefreshCw, Search, Trash2 } from "lucide-react";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import {
  JOB_STAGES,
  type ApplicationListItemView,
  type ApplicationListResponse,
  type OpportunityListItemView,
  type OpportunityListResponse,
} from "@/lib/job-types";

type Tab = "opportunities" | "applications";

const STAGE_LABELS: Record<string, string> = {
  SAVED: "Saved",
  INTERESTED: "Interested",
  PREPARING: "Preparing",
  APPLIED: "Applied",
  ASSESSMENT: "Assessment",
  INTERVIEW: "Interview",
  OFFER: "Offer",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
};

function stageBadgeClass(stage: string): string {
  if (stage === "OFFER") return "border-emerald-300/30 bg-emerald-400/10 text-emerald-200";
  if (stage === "REJECTED" || stage === "WITHDRAWN") return "border-rose-300/30 bg-rose-400/10 text-rose-200";
  if (stage === "APPLIED" || stage === "ASSESSMENT" || stage === "INTERVIEW") {
    return "border-cyan-300/30 bg-cyan-400/10 text-cyan-200";
  }
  return "border-white/15 bg-white/[0.04] text-slate-300";
}

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

function MatchBadge({ value }: { value: number | null }) {
  if (value === null) {
    return (
      <span className="inline-flex items-center rounded-full border border-white/15 bg-white/[0.04] px-2.5 py-0.5 text-xs font-semibold text-slate-400">
        unscored
      </span>
    );
  }
  const color =
    value >= 70
      ? "border-emerald-300/30 bg-emerald-400/10 text-emerald-200"
      : value >= 40
        ? "border-amber-300/30 bg-amber-400/10 text-amber-200"
        : "border-white/15 bg-white/[0.04] text-slate-300";
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${color}`}>
      {value}% match
    </span>
  );
}

export default function JobsPage() {
  const [tab, setTab] = useState<Tab>("opportunities");
  const [items, setItems] = useState<OpportunityListItemView[]>([]);
  const [schemaReady, setSchemaReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [workMode, setWorkMode] = useState("");
  const [employmentType, setEmploymentType] = useState("");
  const [sort, setSort] = useState("match");
  const [savedOnly, setSavedOnly] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [applications, setApplications] = useState<ApplicationListItemView[]>([]);
  const [appsSchemaReady, setAppsSchemaReady] = useState(true);
  const [appsLoading, setAppsLoading] = useState(false);

  const fetchOpportunities = useCallback(async (): Promise<OpportunityListResponse | null> => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (workMode) params.set("workMode", workMode);
    if (employmentType) params.set("employmentType", employmentType);
    params.set("sort", sort);
    if (savedOnly) params.set("saved", "1");
    try {
      const response = await fetch(`/api/jobs?${params.toString()}`, { cache: "no-store" });
      if (!response.ok) return null;
      return (await response.json()) as OpportunityListResponse;
    } catch {
      return null;
    }
  }, [q, workMode, employmentType, sort, savedOnly]);

  const applyOpportunities = useCallback((data: OpportunityListResponse | null) => {
    if (!data) {
      setError("Unable to load opportunities right now.");
      return;
    }
    setSchemaReady(data.schemaReady);
    setItems(data.items);
    setError(null);
  }, []);

  const fetchApplications = useCallback(async (): Promise<ApplicationListResponse | null> => {
    try {
      const response = await fetch("/api/jobs/applications", { cache: "no-store" });
      if (!response.ok) return null;
      return (await response.json()) as ApplicationListResponse;
    } catch {
      return null;
    }
  }, []);

  const applyApplications = useCallback((data: ApplicationListResponse | null) => {
    if (!data) {
      setApplications([]);
      return;
    }
    setAppsSchemaReady(data.schemaReady);
    setApplications(data.items);
  }, []);

  useEffect(() => {
    let active = true;
    fetchOpportunities()
      .then((data) => { if (active) applyOpportunities(data); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchOpportunities, applyOpportunities]);

  useEffect(() => {
    if (tab !== "applications") return;
    let active = true;
    fetchApplications()
      .then((data) => { if (active) applyApplications(data); })
      .finally(() => { if (active) setAppsLoading(false); });
    return () => { active = false; };
  }, [tab, fetchApplications, applyApplications]);

  const handleSync = async () => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const response = await fetch("/api/jobs/sync", { method: "POST" });
      const data = await response.json();
      if (!response.ok) {
        setSyncMessage(data.error ?? "Sync failed.");
      } else {
        const fetched = (data.providers ?? []).reduce((sum: number, p: { fetched: number }) => sum + p.fetched, 0);
        setSyncMessage(`Synced ${fetched} listings from ${data.providers?.length ?? 0} providers.`);
        applyOpportunities(await fetchOpportunities());
      }
    } catch {
      setSyncMessage("Sync failed — check your connection and try again.");
    } finally {
      setSyncing(false);
    }
  };

  const updateStage = async (id: string, stage: string) => {
    const response = await fetch(`/api/jobs/applications/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stage }),
    });
    if (response.ok) applyApplications(await fetchApplications());
  };

  const removeApplication = async (id: string) => {
    const response = await fetch(`/api/jobs/applications/${id}`, { method: "DELETE" });
    if (response.ok) applyApplications(await fetchApplications());
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      <DashboardHeader
        title="Job matches"
        subtitle="Discover opportunities matched to your skills, track applications, and prepare with existing CareerForge modules. Match scores reflect skill overlap only — they are not hiring predictions."
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {(["opportunities", "applications"] as Tab[]).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setTab(value);
              if (value === "applications") setAppsLoading(true);
            }}
            className={`rounded-xl border px-4 py-2 text-sm font-semibold transition-colors ${
              tab === value
                ? "border-cyan-300/40 bg-cyan-400/10 text-cyan-100"
                : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.06]"
            }`}
          >
            {value === "opportunities" ? "Opportunities" : "My applications"}
          </button>
        ))}
        {tab === "opportunities" && (
          <button
            type="button"
            onClick={() => void handleSync()}
            disabled={syncing}
            className="ml-auto inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm font-semibold text-slate-200 transition-colors hover:border-[#79d8e3]/50 hover:bg-white/5 disabled:opacity-60"
          >
            <RefreshCw size={15} className={syncing ? "animate-spin" : ""} aria-hidden="true" />
            {syncing ? "Syncing…" : "Refresh listings"}
          </button>
        )}
      </div>

      {syncMessage && (
        <p className="mb-4 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-sm text-slate-300">
          {syncMessage}
        </p>
      )}

      {tab === "opportunities" && (
        <>
          <Panel className="mb-5 p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <label className="relative lg:col-span-2">
                <span className="sr-only">Search opportunities</span>
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                <input
                  type="search"
                  value={q}
                  onChange={(event) => setQ(event.target.value)}
                  placeholder="Search title or company…"
                  className="min-h-10 w-full rounded-xl border border-white/10 bg-white/[0.04] pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-300/50 focus:outline-none"
                />
              </label>
              <select
                value={workMode}
                onChange={(event) => setWorkMode(event.target.value)}
                className="min-h-10 rounded-xl border border-white/10 bg-[#0d1826] px-3 text-sm text-slate-200 focus:border-cyan-300/50 focus:outline-none"
                aria-label="Work mode"
              >
                <option value="">All work modes</option>
                <option value="REMOTE">Remote</option>
                <option value="HYBRID">Hybrid</option>
                <option value="ONSITE">Onsite</option>
              </select>
              <select
                value={employmentType}
                onChange={(event) => setEmploymentType(event.target.value)}
                className="min-h-10 rounded-xl border border-white/10 bg-[#0d1826] px-3 text-sm text-slate-200 focus:border-cyan-300/50 focus:outline-none"
                aria-label="Employment type"
              >
                <option value="">All types</option>
                <option value="INTERNSHIP">Internship</option>
                <option value="FULL_TIME">Full-time</option>
                <option value="PART_TIME">Part-time</option>
                <option value="CONTRACT">Contract</option>
              </select>
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                className="min-h-10 rounded-xl border border-white/10 bg-[#0d1826] px-3 text-sm text-slate-200 focus:border-cyan-300/50 focus:outline-none"
                aria-label="Sort by"
              >
                <option value="match">Best match</option>
                <option value="recent">Most recent</option>
                <option value="company">Company</option>
              </select>
            </div>
            <label className="mt-3 flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={savedOnly}
                onChange={(event) => setSavedOnly(event.target.checked)}
                className="h-4 w-4 rounded border-white/20 bg-white/5"
              />
              Show only saved / tracked opportunities
            </label>
          </Panel>

          {!schemaReady ? (
            <Panel className="p-6 text-center">
              <Briefcase className="mx-auto mb-3 text-slate-500" size={28} aria-hidden="true" />
              <h2 className="text-base font-semibold text-white">Job matching needs a database update</h2>
              <p className="mx-auto mt-2 max-w-lg text-sm text-slate-400">
                The job listings and application tracker tables are part of a pending migration. Your other
                CareerForge modules are unaffected. The feature activates automatically once the migration is applied.
              </p>
            </Panel>
          ) : loading ? (
            <div className="grid gap-4 sm:grid-cols-2" aria-busy="true" aria-label="Loading opportunities">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-44 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
              ))}
            </div>
          ) : error ? (
            <Panel className="p-6 text-center text-sm text-rose-200">{error}</Panel>
          ) : items.length === 0 ? (
            <Panel className="p-8 text-center">
              <Briefcase className="mx-auto mb-3 text-slate-500" size={28} aria-hidden="true" />
              <h2 className="text-base font-semibold text-white">No opportunities found</h2>
              <p className="mx-auto mt-2 max-w-lg text-sm text-slate-400">
                Try refreshing listings from the connected job providers, or adjust your filters.
              </p>
              <button
                type="button"
                onClick={() => void handleSync()}
                disabled={syncing}
                className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-white/5 disabled:opacity-60"
              >
                <RefreshCw size={15} className={syncing ? "animate-spin" : ""} aria-hidden="true" />
                Refresh listings
              </button>
            </Panel>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {items.map((item) => (
                <Link
                  key={item.id}
                  href={`/dashboard/jobs/${item.id}`}
                  className="group rounded-2xl border border-white/10 bg-[#101c2d]/90 p-5 transition-colors hover:border-cyan-300/30 hover:bg-[#13233a]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold text-white group-hover:text-cyan-100">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 truncate text-sm text-slate-400">{item.company}</p>
                    </div>
                    <MatchBadge value={item.matchPercentage} />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                    {item.location && <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5">{item.location}</span>}
                    {item.workMode && <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5">{item.workMode.toLowerCase()}</span>}
                    {item.employmentType && <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5">{item.employmentType.toLowerCase().replace("_", " ")}</span>}
                    {item.applicationStage && (
                      <span className={`rounded-full border px-2 py-0.5 font-medium ${stageBadgeClass(item.applicationStage)}`}>
                        {STAGE_LABELS[item.applicationStage] ?? item.applicationStage}
                      </span>
                    )}
                    {item.isExpired && (
                      <span className="rounded-full border border-amber-300/30 bg-amber-400/10 px-2 py-0.5 text-amber-200">expired</span>
                    )}
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                    <span>via {item.source.toLowerCase()}</span>
                    <span>Posted {formatDate(item.publishedAt)}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </>
      )}

      {tab === "applications" && (
        <Panel className="p-4 sm:p-6" title="Application tracker">
          {!appsSchemaReady ? (
            <p className="text-sm text-slate-400">The application tracker requires the pending job-matching migration.</p>
          ) : appsLoading ? (
            <p className="text-sm text-slate-400">Loading…</p>
          ) : applications.length === 0 ? (
            <p className="text-sm text-slate-400">
              No tracked applications yet. Save an opportunity from the Opportunities tab to start tracking it.
            </p>
          ) : (
            <ul className="divide-y divide-white/10">
              {applications.map((app) => (
                <li key={app.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <Link
                      href={`/dashboard/jobs/${app.listing.id}`}
                      className="text-sm font-semibold text-white hover:text-cyan-100"
                    >
                      {app.listing.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {app.listing.company}
                      {app.listing.location ? ` · ${app.listing.location}` : ""}
                      {app.deadline ? ` · deadline ${formatDate(app.deadline)}` : ""}
                    </p>
                    {app.notes && <p className="mt-1 line-clamp-2 text-xs text-slate-500">{app.notes}</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <select
                      value={app.stage}
                      onChange={(event) => void updateStage(app.id, event.target.value)}
                      className="min-h-9 rounded-lg border border-white/10 bg-[#0d1826] px-2 text-xs text-slate-200 focus:border-cyan-300/50 focus:outline-none"
                      aria-label={`Stage for ${app.listing.title}`}
                    >
                      {JOB_STAGES.map((stage) => (
                        <option key={stage} value={stage}>
                          {STAGE_LABELS[stage]}
                        </option>
                      ))}
                    </select>
                    <a
                      href={app.listing.applicationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:border-cyan-300/40 hover:text-cyan-100"
                      aria-label={`Open application for ${app.listing.title} on ${app.listing.company}`}
                      title="Open original application"
                    >
                      <ExternalLink size={14} aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={() => void removeApplication(app.id)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-400 hover:border-rose-300/40 hover:text-rose-200"
                      aria-label={`Remove ${app.listing.title} from tracker`}
                      title="Remove from tracker"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </div>
  );
}
