"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import Button from "@/components/ui/button";
import {
  Star, GitFork, FileText, ExternalLink, RefreshCw, X, CheckCircle2,
  AlertCircle, Code2, BookOpen, GitBranch, Users, Calendar, MapPin,
  Building2, Globe, AtSign, Mail, Link2, Pin, PinOff, Search,
  ChevronLeft, ChevronRight, Loader2, ShieldCheck, Sparkles, Activity,
  FolderGit2, Lock, Unlock, Archive, Award, TrendingUp, Info,
} from "lucide-react";

// ---------- Types ----------

type ProfileSnapshot = {
  login?: string; name?: string | null; bio?: string | null; company?: string | null;
  location?: string | null; email?: string | null; blog?: string | null;
  twitter_username?: string | null; html_url?: string; avatar_url?: string;
  type?: string; public_repos?: number; public_gists?: number;
  followers?: number; following?: number; created_at?: string;
  organizations?: { login: string; html_url: string }[];
} | null;

type Status = {
  connected: boolean;
  disconnected?: boolean;
  historicalDataRetained?: boolean;
  oauthConfigured?: boolean;
  username?: string;
  isActive?: boolean;
  scope?: string | null;
  lastSyncedAt?: string | null;
  connectedAt?: string;
  syncStatus?: string;
  syncError?: string | null;
  totalRepositories?: number | null;
  repositoryCount?: number;
  needsReconnect?: boolean;
  featuredSupported?: boolean;
  extendedMetadata?: boolean;
};

type Repo = {
  id: string; repositoryId: string; name: string; fullName: string;
  description: string | null; url: string; primaryLanguage: string | null;
  stars: number; forks: number; topics: string[]; isPublic: boolean;
  hasReadme: boolean; readmeLength: number | null; hasLicense: boolean;
  createdAt: string; updatedAt: string; pushedAt: string | null;
  isFork?: boolean; isArchived?: boolean; watchers?: number; openIssues?: number;
  defaultBranch?: string | null; ownerLogin?: string | null; homepageUrl?: string | null;
  readmeUrl?: string | null; licenseName?: string | null; diskUsage?: number | null;
  enrichedAt?: string | null;
};

type FeaturedEntry = {
  id: string; isPrimary: boolean; category: string | null; note: string | null;
  position: number; repository: Repo;
};

type Recommendation = {
  repositoryId: string; repository: Repo; score: number; grade: string;
  reasons: string[]; missing: string[]; improvements: string[]; isFork: boolean;
};

type RepoPage = {
  repositories: Repo[]; total: number; page: number; pageSize: number;
  facets: { languages: { language: string; count: number }[]; visibility: { public: number; private: number } };
  syncedAt: string | null; extendedMetadata: boolean;
};

type Analytics = {
  generatedAt: string; syncedAt: string | null; disclaimer: string;
  repositoryAnalytics: Record<string, number | null>;
  languageDistribution: { language: string; bytes: number; share: number; repoCount: number }[];
  languageDistributionNote: string;
  portfolioQuality: { score: number; gradeDistribution: Record<string, number>; explanation: string };
  careerRelevance: { targetCareer: string | null; requiredSkillCount: number; githubEvidenceMatches: string[]; missingSkills: string[]; note: string };
  skills: { total: number; highConfidence: number; mediumConfidence: number; lowConfidence: number; byCategory: Record<string, number> };
};

type Activity = {
  dataSource: string; disclaimer: string; totalRepositories: number;
  windows: Record<string, number>; newestPush: string | null;
  mostActive: { id: string; name: string; fullName: string; url: string; primaryLanguage: string | null; pushedAt: string | null; stars: number; forks: number }[];
  inactive: { id: string; name: string; url: string; pushedAt: string | null }[];
  syncedAt: string | null;
};

type RepoDetail = {
  repository: Repo & { languages?: Record<string, number> | null };
  evaluation: { score: number; grade: string; reasons: string[]; missing: string[]; improvements: string[]; isFork: boolean; note: string };
  live: {
    readme: { available: boolean; analysis: { length: number; sections: Record<string, boolean>; missingSections: string[]; mentionedTechnologies: string[] } | null; excerpt: string | null; url: string | null } | null;
    commits: { sha: string; message: string; author: string | null; date: string | null; url: string }[];
    contributors: { login: string; contributions: number }[];
    releases: { tag: string; name: string | null; publishedAt: string | null; url: string }[];
    liveDetailAvailable: boolean;
  } | null;
  liveRepository: {
    watchers: number | null; openIssues: number | null; defaultBranch: string | null;
    licenseName: string | null; homepage: string | null; visibility: string | null;
  } | null;
  links: { repository: string; source: string; issues: string; pullRequests: string; releases: string };
};

// ---------- Helpers ----------

async function readApiError(response: Response, fallback: string) {
  try {
    const payload = (await response.json()) as { error?: unknown; message?: unknown; code?: unknown };
    if (typeof payload.error === "string" && payload.error.trim()) return payload.error;
    if (typeof payload.message === "string" && payload.message.trim()) return payload.message;
  } catch { /* fallback */ }
  return fallback;
}

function fmtDate(value: string | null | undefined) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function safeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch { return null; }
}

function ExternalLink_(props: { href: string | null | undefined; children: React.ReactNode; className?: string; onClick?: (e: React.MouseEvent) => void }) {
  const href = safeUrl(props.href);
  if (!href) return <span className={props.className}>{props.children}</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={props.className} onClick={props.onClick}>
      {props.children}
    </a>
  );
}

const inputCls = "w-full rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus:border-[#79d8e3]/60 focus:outline-none";
const labelCls = "mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400";

// ---------- Page ----------

export default function GitHubDashboard() {
  const [status, setStatus] = useState<Status | null>(null);
  const [profile, setProfile] = useState<{ profile: ProfileSnapshot; organizations: { login: string; html_url: string }[]; metrics: Record<string, number> } | null>(null);
  const [repos, setRepos] = useState<RepoPage | null>(null);
  const [featured, setFeatured] = useState<{ available: boolean; featured: FeaturedEntry[]; recommendations: Recommendation[] } | null>(null);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [activity, setActivity] = useState<Activity | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ id: string; data: RepoDetail | null; loading: boolean; error: string | null } | null>(null);

  // Repository list controls
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [visibility, setVisibility] = useState("all");
  const [sort, setSort] = useState("updated");
  const [language, setLanguage] = useState("");
  const [forked, setForked] = useState("");
  const [archived, setArchived] = useState("");
  const [page, setPage] = useState(1);
  const [repoLoading, setRepoLoading] = useState(false);

  // OAuth result params (deferred so setState is not synchronous in the effect)
  useEffect(() => {
    const id = setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      if (params.get("connected") === "1") setNotice("GitHub account connected. Synchronizing your repositories…");
      const err = params.get("error");
      if (err) {
        const messages: Record<string, string> = {
          github_denied: "GitHub authorization was denied or cancelled.",
          invalid_state: "The OAuth state could not be verified. Please try connecting again.",
          token_exchange_failed: "GitHub token exchange failed. Please try again.",
          store_failed: "Could not store the GitHub credential. Please try again.",
          oauth_not_configured: "GitHub OAuth is not configured on this deployment.",
          github_app_expiring_tokens_required: "GitHub App expiring user tokens are required. Enable user-token expiration in GitHub App settings.",
          authorization_unavailable: "GitHub authorization state could not be verified. Please try again.",
        };
        setError(messages[err] ?? "GitHub connection failed.");
      }
    }, 0);
    return () => clearTimeout(id);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const statusRes = await fetch("/api/github/status");
      if (!statusRes.ok) throw new Error(await readApiError(statusRes, "Failed to load GitHub status."));
      const statusData = (await statusRes.json()) as Status;
      setStatus(statusData);
      if (!statusData.connected && !statusData.historicalDataRetained) { setLoading(false); return; }

      const [profileRes, repoRes, featuredRes, analyticsRes, activityRes] = await Promise.all([
        fetch("/api/github/profile"),
        fetch(`/api/github/repositories?page=1&pageSize=24&sort=updated`),
        fetch("/api/github/featured"),
        fetch("/api/github/analytics"),
        fetch("/api/github/activity"),
      ]);

      if (profileRes.ok) setProfile(await profileRes.json());
      if (repoRes.ok) setRepos(await repoRes.json());
      if (featuredRes.ok) setFeatured(await featuredRes.json());
      else if (featuredRes.status === 503) setFeatured({ available: false, featured: [], recommendations: [] });
      if (analyticsRes.ok) setAnalytics(await analyticsRes.json());
      if (activityRes.ok) setActivity(await activityRes.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load GitHub data.");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSync = async (silent = false) => {
    try {
      setSyncing(true);
      if (!silent) setError(null);
      const res = await fetch("/api/github/sync", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === "AUTH") setError("GitHub authorization expired — please disconnect and reconnect your account.");
        else setError(data.error || "Sync failed.");
      } else {
        setNotice(data.status === "PARTIAL"
          ? "Sync partially completed — some repository details will refresh on the next sync."
          : `Synced ${data.repositories ?? 0} repositories and ${data.skills ?? 0} skill signals.`);
      }
      await loadAll();
    } catch {
      setError("Sync failed. Please try again.");
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    const id = setTimeout(() => { void loadAll(); }, 0);
    return () => clearTimeout(id);
  }, [loadAll]);

  // Auto-sync once after OAuth redirect (?connected=1)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("connected") === "1" && status?.connected) {
      const id = setTimeout(() => { void handleSync(true); window.history.replaceState({}, "", "/dashboard/github"); }, 0);
      return () => clearTimeout(id);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status?.connected]);

  // Debounce repository search
  useEffect(() => {
    const t = setTimeout(() => { setDebouncedQ(q); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [q]);

  const loadRepos = useCallback(async () => {
    if (!status?.connected && !status?.historicalDataRetained) return;
    setRepoLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: "24", sort });
      if (debouncedQ) params.set("q", debouncedQ);
      if (visibility !== "all") params.set("visibility", visibility);
      if (language) params.set("language", language);
      if (forked) params.set("forked", forked);
      if (archived) params.set("archived", archived);
      const res = await fetch(`/api/github/repositories?${params.toString()}`);
      if (res.ok) setRepos(await res.json());
    } finally {
      setRepoLoading(false);
    }
  }, [status?.connected, status?.historicalDataRetained, page, sort, debouncedQ, visibility, language, forked, archived]);

  useEffect(() => {
    const id = setTimeout(() => { void loadRepos(); }, 0);
    return () => clearTimeout(id);
  }, [loadRepos]);

  const handleDisconnect = async () => {
    if (!window.confirm("Disconnect GitHub? This revokes access and clears stored credentials while retaining your historical repository and skill evidence (excluded from Career Intelligence until you reconnect).")) return;
    try {
      const res = await fetch("/api/github/disconnect", { method: "POST" });
      if (!res.ok) throw new Error();
      setNotice("GitHub disconnected. Credentials were removed and historical portfolio data was retained.");
      await loadAll();
    } catch {
      setError("Failed to disconnect GitHub.");
    }
  };

  const openDetail = async (repoId: string) => {
    setDetail({ id: repoId, data: null, loading: true, error: null });
    try {
      const res = await fetch(`/api/github/repositories/${repoId}`);
      if (!res.ok) throw new Error(await readApiError(res, "Failed to load repository."));
      setDetail({ id: repoId, data: await res.json(), loading: false, error: null });
    } catch (err) {
      setDetail({ id: repoId, data: null, loading: false, error: err instanceof Error ? err.message : "Failed." });
    }
  };

  const featuredAction = async (payload: Record<string, unknown>) => {
    const res = await fetch("/api/github/featured", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      void data;
      const fRes = await fetch("/api/github/featured");
      if (fRes.ok) setFeatured(await fRes.json());
    } else {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Failed to update featured projects.");
    }
  };

  const snapshot = profile?.profile ?? null;
  const metrics = profile?.metrics ?? {};
  const totalPages = repos ? Math.max(1, Math.ceil(repos.total / repos.pageSize)) : 1;

  // ---------- Render ----------

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <DashboardHeader
        title="GitHub Portfolio Intelligence"
        subtitle="Real repositories, profile data, and portfolio analytics — synchronized from your GitHub account."
      />

      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)} className="text-red-300 hover:text-white" aria-label="Dismiss"><X size={16} /></button>
        </div>
      )}
      {notice && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
          <span className="flex-1">{notice}</span>
          <button onClick={() => setNotice(null)} className="text-emerald-300 hover:text-white" aria-label="Dismiss"><X size={16} /></button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-24 text-slate-400">
          <Loader2 className="animate-spin" size={20} /> Loading GitHub data…
        </div>
      ) : !status?.connected && !status?.historicalDataRetained ? (
        <ConnectPanel status={status} />
      ) : (
        <div className="space-y-6">
          {!status?.connected && status?.historicalDataRetained && (
            <Panel>
              <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base font-bold text-white">GitHub disconnected — viewing retained historical data</h2>
                  <p className="text-sm text-slate-400">
                    Stored credentials have been removed. Retained repository history and skill evidence are marked stale/unverified and excluded from Career Intelligence scoring until you reconnect.
                  </p>
                </div>
                <a
                  href="/api/github/connect"
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-[#4dd4df] px-5 py-2.5 text-sm font-semibold text-[#071421]"
                >
                  <GitBranch size={15} /> Reconnect GitHub
                </a>
              </div>
            </Panel>
          )}
          {/* Connection + sync bar */}
          <Panel>
            <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                {snapshot?.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={snapshot.avatar_url} alt="" className="h-14 w-14 rounded-full border border-white/15" />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#1b2b44] text-xl font-bold text-[#79d8e3]">
                    {(snapshot?.login ?? status.username ?? "?").slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-white">@{snapshot?.login ?? status?.username}</h2>
                    {status?.connected ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[0.65rem] font-semibold text-emerald-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Connected
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[0.65rem] font-semibold text-amber-300">
                        Disconnected (Historical)
                      </span>
                    )}
                    {status?.needsReconnect && (
                      <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[0.65rem] font-semibold text-red-300">Reconnect needed</span>
                    )}
                  </div>
                  <p className="text-sm text-slate-400">
                    {status?.syncStatus && status.syncStatus !== "IDLE" ? `Sync: ${status.syncStatus.toLowerCase()}` : "Ready"}
                    {status?.lastSyncedAt ? ` · Last synced ${fmtDate(status.lastSyncedAt)}` : " · Never synced"}
                    {status?.totalRepositories != null ? ` · ${status.totalRepositories} repositories` : ""}
                  </p>
                  {status?.scope && (
                    <p className="mt-0.5 text-xs text-slate-500">Scopes: {status.scope}</p>
                  )}
                </div>
              </div>
              {status?.connected && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="secondary" onClick={() => void handleSync()} disabled={syncing} icon={false}>
                    {syncing ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                    {syncing ? "Syncing…" : "Sync now"}
                  </Button>
                  <Button variant="secondary" onClick={() => void handleDisconnect()} icon={false} className="text-red-300 hover:text-red-200">
                    <X size={15} /> Disconnect
                  </Button>
                </div>
              )}
            </div>
          </Panel>

          {/* Profile overview */}
          <Panel title="Profile">
            <div className="grid gap-6 p-5 sm:grid-cols-[auto_1fr] sm:p-6">
              <div className="flex flex-col items-center gap-2">
                {snapshot?.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={snapshot.avatar_url} alt={`${snapshot.login ?? "GitHub"} avatar`} className="h-24 w-24 rounded-2xl border border-white/15" />
                ) : (
                  <div className="flex h-24 w-24 items-center justify-center rounded-2xl bg-[#1b2b44] text-3xl font-bold text-[#79d8e3]">
                    {(snapshot?.login ?? status.username ?? "?").slice(0, 1).toUpperCase()}
                  </div>
                )}
                <ExternalLink_ href={snapshot?.html_url ?? `https://github.com/${status.username}`} className="inline-flex items-center gap-1 text-sm font-semibold text-[#79d8e3] hover:underline">
                  View on GitHub <ExternalLink size={13} />
                </ExternalLink_>
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h3 className="text-xl font-bold text-white">{snapshot?.name || snapshot?.login || status.username}</h3>
                  {snapshot?.type && <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs text-slate-300">{snapshot.type}</span>}
                </div>
                {snapshot?.bio && <p className="mt-2 text-sm leading-6 text-slate-300">{snapshot.bio}</p>}
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-400">
                  {snapshot?.company && <span className="inline-flex items-center gap-1.5"><Building2 size={14} /> {snapshot.company}</span>}
                  {snapshot?.location && <span className="inline-flex items-center gap-1.5"><MapPin size={14} /> {snapshot.location}</span>}
                  {snapshot?.email && <span className="inline-flex items-center gap-1.5"><Mail size={14} /> {snapshot.email}</span>}
                  {snapshot?.blog && <ExternalLink_ href={snapshot.blog} className="inline-flex items-center gap-1.5 text-[#79d8e3] hover:underline"><Globe size={14} /> {snapshot.blog.replace(/^https?:\/\//, "").slice(0, 40)}</ExternalLink_>}
                  {snapshot?.twitter_username && <span className="inline-flex items-center gap-1.5"><AtSign size={14} /> @{snapshot.twitter_username}</span>}
                  {snapshot?.created_at && <span className="inline-flex items-center gap-1.5"><Calendar size={14} /> Joined {fmtDate(snapshot.created_at)}</span>}
                </div>
                <div className="mt-4 flex flex-wrap gap-4 text-sm">
                  <span className="text-slate-300"><strong className="text-white">{snapshot?.followers ?? "—"}</strong> followers</span>
                  <span className="text-slate-300"><strong className="text-white">{snapshot?.following ?? "—"}</strong> following</span>
                  <span className="text-slate-300"><strong className="text-white">{snapshot?.public_repos ?? metrics.publicRepositories ?? "—"}</strong> public repos</span>
                  <span className="text-slate-300"><strong className="text-white">{snapshot?.public_gists ?? "—"}</strong> gists</span>
                </div>
                {profile && profile.organizations.length > 0 && (
                  <div className="mt-4">
                    <p className={labelCls}>Organizations</p>
                    <div className="flex flex-wrap gap-2">
                      {profile.organizations.map((org) => (
                        <ExternalLink_ key={org.login} href={org.html_url} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-slate-300 hover:border-[#79d8e3]/50">
                          <Users size={12} /> {org.login}
                        </ExternalLink_>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </Panel>

          {/* Stats strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <StatCard icon={<FolderGit2 size={18} />} label="Repositories" value={metrics.totalRepositories ?? repos?.total ?? "—"} />
            <StatCard icon={<Unlock size={18} />} label="Public" value={metrics.publicRepositories ?? "—"} />
            <StatCard icon={<Lock size={18} />} label="Private" value={metrics.privateRepositories ?? "—"} hint="visible via authorized token" />
            <StatCard icon={<Star size={18} />} label="Stars" value={metrics.totalStars ?? "—"} />
            <StatCard icon={<GitFork size={18} />} label="Forks" value={metrics.totalForks ?? "—"} />
            <StatCard icon={<Code2 size={18} />} label="Languages" value={metrics.uniqueLanguages ?? "—"} />
          </div>

          {/* Featured projects */}
          <FeaturedSection
            featured={featured}
            onAction={featuredAction}
            onOpenRepo={openDetail}
            supported={status.featuredSupported !== false}
          />

          {/* Repositories */}
          <Panel title="Repositories">
            <div className="space-y-4 p-5 sm:p-6">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <div className="relative flex-1">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    className={`${inputCls} pl-9`}
                    placeholder="Search name, description, or topic…"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <select className={inputCls + " w-auto"} value={visibility} onChange={(e) => { setVisibility(e.target.value); setPage(1); }} aria-label="Visibility">
                    <option value="all">All visibility</option>
                    <option value="public">Public</option>
                    <option value="private">Private</option>
                  </select>
                  <select className={inputCls + " w-auto"} value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} aria-label="Sort">
                    <option value="updated">Recently updated</option>
                    <option value="created">Recently created</option>
                    <option value="stars">Most stars</option>
                    <option value="forks">Most forks</option>
                    <option value="name">Name A–Z</option>
                  </select>
                  {repos && repos.facets.languages.length > 0 && (
                    <select className={inputCls + " w-auto"} value={language} onChange={(e) => { setLanguage(e.target.value); setPage(1); }} aria-label="Language">
                      <option value="">All languages</option>
                      {repos.facets.languages.slice(0, 20).map((l) => (
                        <option key={l.language} value={l.language ?? ""}>{l.language} ({l.count})</option>
                      ))}
                    </select>
                  )}
                  {status.extendedMetadata && (
                    <>
                      <select className={inputCls + " w-auto"} value={forked} onChange={(e) => { setForked(e.target.value); setPage(1); }} aria-label="Fork status">
                        <option value="">Forks & originals</option>
                        <option value="false">Originals only</option>
                        <option value="true">Forks only</option>
                      </select>
                      <select className={inputCls + " w-auto"} value={archived} onChange={(e) => { setArchived(e.target.value); setPage(1); }} aria-label="Archived">
                        <option value="">Active & archived</option>
                        <option value="false">Active only</option>
                        <option value="true">Archived only</option>
                      </select>
                    </>
                  )}
                </div>
              </div>

              {repoLoading ? (
                <div className="flex items-center justify-center gap-2 py-12 text-slate-400"><Loader2 className="animate-spin" size={18} /> Loading repositories…</div>
              ) : !repos || repos.repositories.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 p-8 text-center text-sm text-slate-400">
                  {debouncedQ || visibility !== "all" || language || forked || archived
                    ? "No repositories match the current filters."
                    : "No repositories found. Repositories appear here after a successful sync — make sure your repositories are public, or reconnect with private-repository access."}
                </div>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {repos.repositories.map((repo) => (
                      <RepoCard key={repo.id} repo={repo} onOpen={() => void openDetail(repo.id)} />
                    ))}
                  </div>
                  <div className="flex items-center justify-between pt-2 text-sm text-slate-400">
                    <span>{repos.total} repositories · page {repos.page} of {totalPages}</span>
                    <div className="flex gap-2">
                      <button className="rounded-lg border border-white/15 px-3 py-1.5 disabled:opacity-40" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="Previous page">
                        <ChevronLeft size={15} />
                      </button>
                      <button className="rounded-lg border border-white/15 px-3 py-1.5 disabled:opacity-40" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} aria-label="Next page">
                        <ChevronRight size={15} />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </Panel>

          {/* Analytics */}
          {analytics && <AnalyticsSection analytics={analytics} />}

          {/* Activity */}
          {activity && <ActivitySection activity={activity} />}

          <p className="text-center text-xs text-slate-500">
            GitHub data synchronized{repos?.syncedAt || status.lastSyncedAt ? ` at ${fmtDate((repos?.syncedAt ?? status.lastSyncedAt) as string)}` : ""}.
            Scores and assessments are CareerForge estimates, not official GitHub metrics.
          </p>
        </div>
      )}

      {/* Repository detail modal */}
      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" onClick={() => setDetail(null)}>
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-[#0d1626] p-6" onClick={(e) => e.stopPropagation()}>
            {detail.loading ? (
              <div className="flex items-center justify-center gap-2 py-16 text-slate-400"><Loader2 className="animate-spin" size={20} /> Loading repository…</div>
            ) : detail.error ? (
              <div className="py-10 text-center text-sm text-red-300">{detail.error}</div>
            ) : detail.data ? (
              <RepoDetailView data={detail.data} onClose={() => setDetail(null)} />
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- Sub-components ----------

function ConnectPanel({ status }: { status: Status | null }) {
  return (
    <Panel>
      <div className="mx-auto max-w-xl p-8 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#1b2b44]">
          <GitBranch size={30} className="text-[#79d8e3]" />
        </div>
        <h2 className="text-xl font-bold text-white">Connect your GitHub account</h2>
        <p className="mt-2 text-sm leading-6 text-slate-400">
          CareerForge uses GitHub App user authorization to read public profile information and public repositories for portfolio analytics and placement guidance. Your GitHub password is never shared with CareerForge.
        </p>
        <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-left text-xs leading-5 text-slate-400">
          <p className="mb-1 font-semibold text-slate-300">What GitHub access means:</p>
          <ul className="list-inside list-disc space-y-1">
            <li><strong>Public repositories only</strong> — CareerForge synchronizes public repositories. Private or inaccessible repositories are excluded from analysis; legacy records may be quarantined and hidden.</li>
            <li><strong>Public profile information</strong> — Your username, bio, avatar, and public repository statistics.</li>
            <li><strong>Refreshable credentials</strong> — The app requests <code>offline_access</code> so GitHub issues expiring access credentials and a refresh token. This does not grant repository permissions; GitHub App public-resource access is used for this integration.</li>
            <li><strong>Supporting skill evidence</strong> — Repository metadata, README text, and supported dependency manifests can be analyzed for technologies. This is supporting GitHub evidence, not verified professional experience or assessed proficiency.</li>
          </ul>
          <p className="mt-2">Access and refresh tokens are encrypted and stored server-side; they are not sent to your browser, logged, or exported. Disconnecting revokes access and clears stored credentials while retaining your historical repositories, skill evidence, and featured selections as disconnected records (excluded from Career Intelligence scoring until you reconnect). GitHub token revocation is best-effort; if it fails, revoke CareerForge AI under GitHub Settings → Applications.</p>
        </div>
        {status?.oauthConfigured === false ? (
          <p className="mt-4 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            GitHub OAuth is not configured on this deployment (GITHUB_APP_CLIENT_ID / GITHUB_APP_CLIENT_SECRET missing). Contact the administrator.
          </p>
        ) : (
          <a
            href="/api/github/connect"
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-500 to-[#4dd4df] px-6 py-3 text-sm font-semibold text-[#071421] shadow-[0_8px_22px_rgba(37,99,235,0.2)] transition-all hover:-translate-y-0.5"
          >
            <GitBranch size={16} /> Connect with GitHub
          </a>
        )}
      </div>
    </Panel>
  );
}

function StatCard({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#101c2d]/90 p-4">
      <div className="flex items-center gap-2 text-slate-400">{icon}<span className="text-xs font-semibold uppercase tracking-wide">{label}</span></div>
      <p className="mt-2 text-2xl font-bold text-white">{value}</p>
      {hint && <p className="mt-1 text-[0.65rem] text-slate-500">{hint}</p>}
    </div>
  );
}

function RepoCard({ repo, onOpen }: { repo: Repo; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      className="group flex flex-col rounded-2xl border border-white/10 bg-[#101c2d]/90 p-4 text-left transition-colors hover:border-[#79d8e3]/40"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-white group-hover:text-[#79d8e3]">{repo.name}</p>
          <p className="truncate text-xs text-slate-500">{repo.fullName}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 text-xs text-slate-400">
          {!repo.isPublic && <Lock size={12} aria-label="Private" />}
          {repo.isFork && <GitFork size={12} aria-label="Fork" />}
          {repo.isArchived && <Archive size={12} aria-label="Archived" />}
          <ExternalLink_ href={repo.url} className="text-slate-500 hover:text-[#79d8e3]" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
            <ExternalLink size={13} />
          </ExternalLink_>
        </div>
      </div>
      {repo.description && <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-400">{repo.description}</p>}
      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 text-xs text-slate-400">
        {repo.primaryLanguage && <span className="inline-flex items-center gap-1"><Code2 size={12} /> {repo.primaryLanguage}</span>}
        <span className="inline-flex items-center gap-1"><Star size={12} /> {repo.stars}</span>
        <span className="inline-flex items-center gap-1"><GitFork size={12} /> {repo.forks}</span>
        {repo.hasReadme && <span className="inline-flex items-center gap-1 text-emerald-400/80"><FileText size={12} /> README</span>}
      </div>
      {repo.topics.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {repo.topics.slice(0, 4).map((t) => (
            <span key={t} className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[0.65rem] text-slate-400">{t}</span>
          ))}
        </div>
      )}
      <p className="mt-2 text-[0.65rem] text-slate-500">Pushed {fmtDate(repo.pushedAt)}</p>
    </button>
  );
}

function FeaturedSection({
  featured, onAction, onOpenRepo, supported,
}: {
  featured: { available: boolean; featured: FeaturedEntry[]; recommendations: Recommendation[] } | null;
  onAction: (payload: Record<string, unknown>) => Promise<void>;
  onOpenRepo: (id: string) => void;
  supported: boolean;
}) {
  if (!supported) {
    return (
      <Panel title="Featured projects">
        <p className="p-5 text-sm text-slate-400">
          Manual project pinning requires the GitHub portfolio migration
          (<code>20261210120000_github_portfolio_intelligence</code>), which is not yet applied to this database.
          Automatic recommendations below are still computed from synchronized data.
        </p>
        {featured && featured.recommendations.length > 0 && (
          <div className="grid gap-3 px-5 pb-5 sm:grid-cols-2">
            {featured.recommendations.slice(0, 4).map((rec) => (
              <RecommendationCard key={rec.repositoryId} rec={rec} onOpen={() => onOpenRepo(rec.repository.id)} />
            ))}
          </div>
        )}
      </Panel>
    );
  }
  if (!featured) return null;
  return (
    <Panel title="Featured projects">
      <div className="space-y-5 p-5 sm:p-6">
        {featured.featured.length === 0 ? (
          <p className="text-sm text-slate-400">No projects pinned yet. Pin repositories below or from the recommendations.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {featured.featured.map((entry) => (
              <div key={entry.id} className="rounded-2xl border border-[#79d8e3]/25 bg-[#0d1a2e] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {entry.isPrimary && <Award size={14} className="shrink-0 text-amber-300" aria-label="Primary project" />}
                      <p className="truncate font-semibold text-white">{entry.repository.name}</p>
                    </div>
                    <p className="truncate text-xs text-slate-500">{entry.repository.fullName}</p>
                  </div>
                  <ExternalLink_ href={entry.repository.url} className="shrink-0 text-slate-500 hover:text-[#79d8e3]"><ExternalLink size={14} /></ExternalLink_>
                </div>
                {entry.repository.description && <p className="mt-2 line-clamp-2 text-xs text-slate-400">{entry.repository.description}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  {entry.repository.primaryLanguage && <span>{entry.repository.primaryLanguage}</span>}
                  <span className="inline-flex items-center gap-1"><Star size={11} /> {entry.repository.stars}</span>
                  <span className="inline-flex items-center gap-1"><GitFork size={11} /> {entry.repository.forks}</span>
                  <span>Pushed {fmtDate(entry.repository.pushedAt)}</span>
                  {entry.category && <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[0.65rem]">{entry.category}</span>}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {!entry.isPrimary && (
                    <button className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-xs text-slate-300 hover:border-amber-300/50" onClick={() => void onAction({ action: "primary", repositoryRowId: entry.repository.id })}>
                      <Award size={11} /> Set primary
                    </button>
                  )}
                  <button className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-xs text-slate-300 hover:border-red-300/50" onClick={() => void onAction({ action: "unpin", repositoryRowId: entry.repository.id })}>
                    <PinOff size={11} /> Unpin
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {featured.recommendations.length > 0 && (
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-white"><Sparkles size={14} className="text-[#79d8e3]" /> Recommended projects</p>
            <p className="mb-3 text-xs text-slate-500">Scored transparently from README coverage, description, activity, and originality. Forks are labeled and deprioritized.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {featured.recommendations.map((rec) => (
                <RecommendationCard key={rec.repositoryId} rec={rec} onOpen={() => onOpenRepo(rec.repository.id)} onPin={() => void onAction({ action: "pin", repositoryRowId: rec.repository.id })} />
              ))}
            </div>
          </div>
        )}
      </div>
    </Panel>
  );
}

function RecommendationCard({ rec, onOpen, onPin }: { rec: Recommendation; onOpen: () => void; onPin?: () => void }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#101c2d]/90 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <button onClick={onOpen} className="truncate text-left font-semibold text-white hover:text-[#79d8e3]">{rec.repository.name}</button>
          <p className="truncate text-xs text-slate-500">{rec.repository.fullName}</p>
        </div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[0.65rem] font-bold ${
          rec.score >= 75 ? "bg-emerald-500/15 text-emerald-300" : rec.score >= 55 ? "bg-blue-500/15 text-blue-300" : "bg-amber-500/15 text-amber-300"
        }`}>{rec.score}</span>
      </div>
      {rec.isFork && <p className="mt-1 text-[0.65rem] font-semibold text-amber-300">Fork — original contribution unclear</p>}
      {rec.repository.description && <p className="mt-1.5 line-clamp-2 text-xs text-slate-400">{rec.repository.description}</p>}
      <ul className="mt-2 space-y-0.5 text-[0.7rem] text-slate-400">
        {rec.reasons.slice(0, 3).map((r) => <li key={r} className="flex gap-1"><CheckCircle2 size={11} className="mt-0.5 shrink-0 text-emerald-400" />{r}</li>)}
      </ul>
      {rec.improvements.length > 0 && (
        <p className="mt-2 text-[0.7rem] text-slate-500">Improve: {rec.improvements[0]}</p>
      )}
      <div className="mt-3 flex items-center gap-2">
        {onPin && (
          <button onClick={onPin} className="inline-flex items-center gap-1 rounded-lg bg-[#79d8e3]/15 px-2.5 py-1 text-xs font-semibold text-[#79d8e3] hover:bg-[#79d8e3]/25">
            <Pin size={11} /> Pin
          </button>
        )}
        <ExternalLink_ href={rec.repository.url} className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-[#79d8e3]"><ExternalLink size={11} /> GitHub</ExternalLink_>
      </div>
    </div>
  );
}

function AnalyticsSection({ analytics }: { analytics: Analytics }) {
  const ra = analytics.repositoryAnalytics as Record<string, number | null>;
  const maxShare = analytics.languageDistribution[0]?.share ?? 0;
  return (
    <Panel title="Portfolio analytics">
      <div className="space-y-6 p-5 sm:p-6">
        <p className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs leading-5 text-slate-400">{analytics.disclaimer}</p>

        <div>
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white"><Code2 size={15} className="text-[#79d8e3]" /> Language composition</h3>
          {analytics.languageDistribution.length === 0 ? (
            <p className="text-sm text-slate-500">Language data is collected during sync enrichment. Repositories not yet enriched will appear after the next sync.</p>
          ) : (
            <>
              <p className="mb-3 text-xs text-slate-500">{analytics.languageDistributionNote}</p>
              <div className="space-y-2">
                {analytics.languageDistribution.slice(0, 10).map((l) => (
                  <div key={l.language} className="flex items-center gap-3">
                    <span className="w-32 shrink-0 truncate text-xs text-slate-300">{l.language}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                      <div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-[#4dd4df]" style={{ width: `${maxShare > 0 ? (l.share / maxShare) * 100 : 0}%` }} />
                    </div>
                    <span className="w-16 shrink-0 text-right text-xs text-slate-400">{l.share}% · {l.repoCount} repos</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MiniStat label="With README" value={`${ra.withReadme ?? 0}/${ra.total ?? 0}`} />
          <MiniStat label="With license" value={ra.withLicense ?? 0} />
          <MiniStat label="Pushed ≤30d" value={ra.pushedLast30d ?? 0} />
          <MiniStat label="Pushed ≤90d" value={ra.pushedLast90d ?? 0} />
          <MiniStat label="Forked" value={ra.forked ?? "—"} />
          <MiniStat label="Original" value={ra.original ?? "—"} />
          <MiniStat label="Archived" value={ra.archived ?? "—"} />
          <MiniStat label="Stars / Forks" value={`${ra.totalStars ?? 0} / ${ra.totalForks ?? 0}`} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <h4 className="flex items-center gap-2 text-sm font-semibold text-white"><Award size={14} className="text-amber-300" /> Portfolio quality</h4>
            <p className="mt-1 text-2xl font-bold text-white">{analytics.portfolioQuality.score}<span className="text-sm font-normal text-slate-500">/100</span></p>
            <p className="mt-1 text-xs text-slate-400">{analytics.portfolioQuality.explanation}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {Object.entries(analytics.portfolioQuality.gradeDistribution).map(([grade, n]) => (
                <span key={grade} className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[0.65rem] text-slate-400">{grade}: {n}</span>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <h4 className="flex items-center gap-2 text-sm font-semibold text-white"><TrendingUp size={14} className="text-[#79d8e3]" /> Career relevance</h4>
            {analytics.careerRelevance.targetCareer ? (
              <>
                <p className="mt-1 text-sm text-slate-300">Target: <strong className="text-white">{analytics.careerRelevance.targetCareer}</strong></p>
                <p className="mt-1 text-xs text-slate-400">
                  {analytics.careerRelevance.githubEvidenceMatches.length} of {analytics.careerRelevance.requiredSkillCount} required skills have GitHub evidence
                </p>
                {analytics.careerRelevance.missingSkills.length > 0 && (
                  <p className="mt-1 text-xs text-slate-500">Missing evidence: {analytics.careerRelevance.missingSkills.slice(0, 6).join(", ")}{analytics.careerRelevance.missingSkills.length > 6 ? "…" : ""}</p>
                )}
              </>
            ) : (
              <p className="mt-1 text-sm text-slate-400">Set a target career in your profile to see skill alignment.</p>
            )}
            <p className="mt-2 text-[0.65rem] text-slate-500">{analytics.careerRelevance.note}</p>
          </div>
        </div>

        <div>
          <h4 className="mb-2 text-sm font-semibold text-white">Detected skill evidence</h4>
          <p className="mb-2 text-xs text-slate-500">
            {analytics.skills.total} technologies detected across repositories — {analytics.skills.highConfidence} high, {analytics.skills.mediumConfidence} medium, {analytics.skills.lowConfidence} low confidence.
            This is GitHub-derived evidence, not assessed proficiency.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {Object.keys(analytics.skills.byCategory).length === 0 && <span className="text-xs text-slate-500">No skill evidence yet — run a sync.</span>}
            {Object.entries(analytics.skills.byCategory).slice(0, 30).map(([cat, n]) => (
              <span key={cat} className="rounded-lg bg-white/[0.06] px-2 py-1 text-xs text-slate-300">{cat} ({n})</span>
            ))}
          </div>
        </div>
      </div>
    </Panel>
  );
}

function MiniStat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-bold text-white">{value}</p>
    </div>
  );
}

function ActivitySection({ activity }: { activity: Activity }) {
  const w = activity.windows;
  return (
    <Panel title="Development activity">
      <div className="space-y-4 p-5 sm:p-6">
        <p className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs leading-5 text-slate-400">
          <Info size={14} className="mt-0.5 shrink-0" /> {activity.disclaimer}
        </p>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          <MiniStat label="Last 7 days" value={w.last7d} />
          <MiniStat label="Last 30 days" value={w.last30d} />
          <MiniStat label="Last 90 days" value={w.last90d} />
          <MiniStat label="Last year" value={w.last365d} />
          <MiniStat label="Older" value={w.older} />
          <MiniStat label="No push data" value={w.never} />
        </div>
        {activity.mostActive.length > 0 && (
          <div>
            <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white"><Activity size={14} className="text-[#79d8e3]" /> Most recently active repositories</h4>
            <div className="space-y-1.5">
              {activity.mostActive.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-lg border border-white/[0.06] px-3 py-2 text-sm">
                  <ExternalLink_ href={r.url} className="truncate text-slate-300 hover:text-[#79d8e3]">{r.fullName}</ExternalLink_>
                  <span className="shrink-0 text-xs text-slate-500">{fmtDate(r.pushedAt)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Panel>
  );
}

function RepoDetailView({ data, onClose }: { data: RepoDetail; onClose: () => void }) {
  const repo = data.repository;
  const langs = (repo.languages ?? {}) as Record<string, number>;
  const langEntries = Object.entries(langs).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const totalLangBytes = langEntries.reduce((s, [, b]) => s + b, 0);
  const readmeSections = data.live?.readme?.analysis?.sections;
  const liveRepo = data.liveRepository;
  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold text-white">{repo.name}</h3>
            {repo.isFork && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[0.65rem] font-semibold text-amber-300">Fork</span>}
            {!repo.isPublic && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[0.65rem] text-slate-300">Private</span>}
            {repo.isArchived && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[0.65rem] text-slate-300">Archived</span>}
          </div>
          <p className="text-sm text-slate-500">{repo.fullName}</p>
        </div>
        <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Close"><X size={18} /></button>
      </div>

      {/* Evaluation */}
      <div className="rounded-xl border border-[#79d8e3]/25 bg-[#0d1a2e] p-4">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-white">Portfolio quality: {data.evaluation.score}/100 <span className="text-xs font-normal text-slate-400">({data.evaluation.grade})</span></h4>
          <ShieldCheck size={16} className="text-[#79d8e3]" />
        </div>
        <p className="mt-1 text-[0.65rem] text-slate-500">{data.evaluation.note}</p>
        <ul className="mt-2 grid gap-1 sm:grid-cols-2">
          {data.evaluation.reasons.map((r) => <li key={r} className="flex gap-1.5 text-xs text-slate-300"><CheckCircle2 size={12} className="mt-0.5 shrink-0 text-emerald-400" />{r}</li>)}
          {data.evaluation.missing.map((m) => <li key={m} className="flex gap-1.5 text-xs text-slate-400"><AlertCircle size={12} className="mt-0.5 shrink-0 text-amber-400" />Missing: {m}</li>)}
        </ul>
        {data.evaluation.improvements.length > 0 && (
          <div className="mt-2">
            <p className="text-xs font-semibold text-slate-300">Suggested improvements</p>
            <ul className="mt-1 space-y-0.5">{data.evaluation.improvements.slice(0, 4).map((i) => <li key={i} className="text-xs text-slate-400">• {i}</li>)}</ul>
          </div>
        )}
      </div>

      {/* Metadata grid */}
      <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
        <Meta label="Language" value={repo.primaryLanguage ?? "—"} />
        <Meta label="Default branch" value={liveRepo?.defaultBranch ?? repo.defaultBranch ?? "—"} />
        <Meta label="License" value={liveRepo?.licenseName ?? repo.licenseName ?? (repo.hasLicense ? "Yes" : "None detected")} />
        <Meta label="Stars / Forks" value={`${repo.stars} / ${repo.forks}`} />
        <Meta label="Watchers" value={liveRepo?.watchers ?? (repo.watchers != null && repo.watchers > 0 ? repo.watchers : "—")} />
        <Meta label="Open issues" value={liveRepo?.openIssues ?? repo.openIssues ?? "—"} />
        <Meta label="Created" value={fmtDate(repo.createdAt)} />
        <Meta label="Updated" value={fmtDate(repo.updatedAt)} />
        <Meta label="Last push" value={fmtDate(repo.pushedAt)} />
        <Meta label="Size" value={repo.diskUsage != null ? `${Math.round(repo.diskUsage / 1024)} MB` : "—"} />
        <Meta label="Topics" value={repo.topics.length ? repo.topics.join(", ") : "—"} />
        <Meta label="Homepage" value={(liveRepo?.homepage ?? repo.homepageUrl) ? <ExternalLink_ href={liveRepo?.homepage ?? repo.homepageUrl} className="text-[#79d8e3] hover:underline">Visit</ExternalLink_> : "—"} />
      </div>

      {repo.description && <p className="text-sm text-slate-300">{repo.description}</p>}

      {/* Language distribution */}
      {langEntries.length > 0 && (
        <div>
          <h4 className="mb-2 text-sm font-semibold text-white">Language composition <span className="text-xs font-normal text-slate-500">(byte share — not proficiency)</span></h4>
          <div className="space-y-1.5">
            {langEntries.map(([lang, bytes]) => (
              <div key={lang} className="flex items-center gap-2 text-xs">
                <span className="w-28 truncate text-slate-300">{lang}</span>
                <div className="h-1.5 flex-1 rounded-full bg-white/[0.06]">
                  <div className="h-full rounded-full bg-[#4dd4df]" style={{ width: `${totalLangBytes > 0 ? (bytes / totalLangBytes) * 100 : 0}%` }} />
                </div>
                <span className="w-14 text-right text-slate-500">{totalLangBytes > 0 ? Math.round((bytes / totalLangBytes) * 100) : 0}%</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live detail */}
      {data.live ? (
        <div className="space-y-4">
          {data.live.readme && (
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center justify-between">
                <h4 className="flex items-center gap-2 text-sm font-semibold text-white"><BookOpen size={14} className="text-[#79d8e3]" /> README</h4>
                {data.live.readme.url && <ExternalLink_ href={data.live.readme.url} className="text-xs text-[#79d8e3] hover:underline">View on GitHub</ExternalLink_>}
              </div>
              {data.live.readme.available && data.live.readme.analysis ? (
                <>
                  <p className="mt-1 text-xs text-slate-400">{data.live.readme.analysis.length.toLocaleString()} characters · {data.live.readme.analysis.mentionedTechnologies.length} technologies mentioned{data.live.readme.analysis.mentionedTechnologies.length ? `: ${data.live.readme.analysis.mentionedTechnologies.join(", ")}` : ""}</p>
                  {data.live.readme.analysis.missingSections.length > 0 && (
                    <p className="mt-1 text-xs text-amber-300/90">Missing sections: {data.live.readme.analysis.missingSections.join(", ")}</p>
                  )}
                  {data.live.readme.excerpt && (
                    <pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-black/30 p-3 text-[0.7rem] leading-5 text-slate-400">{data.live.readme.excerpt.slice(0, 2000)}{data.live.readme.excerpt.length > 2000 ? "…" : ""}</pre>
                  )}
                </>
              ) : (
                <p className="mt-1 text-xs text-slate-500">No README was returned by the GitHub API for the default branch.</p>
              )}
            </div>
          )}

          {data.live.commits.length > 0 && (
            <div>
              <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white"><GitBranch size={14} className="text-[#79d8e3]" /> Recent commits</h4>
              <div className="space-y-1">
                {data.live.commits.map((c) => (
                  <a key={c.sha} href={c.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.06] px-3 py-2 text-xs hover:border-[#79d8e3]/40">
                    <span className="truncate text-slate-300">{c.message}</span>
                    <span className="shrink-0 text-slate-500">{c.sha} · {fmtDate(c.date)}</span>
                  </a>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            {data.live.contributors.length > 0 && (
              <div>
                <h4 className="mb-2 text-sm font-semibold text-white">Top contributors</h4>
                <div className="space-y-1">
                  {data.live.contributors.map((c) => (
                    <div key={c.login} className="flex justify-between rounded-lg border border-white/[0.06] px-3 py-1.5 text-xs">
                      <span className="text-slate-300">{c.login}</span>
                      <span className="text-slate-500">{c.contributions} commits</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {data.live.releases.length > 0 && (
              <div>
                <h4 className="mb-2 text-sm font-semibold text-white">Releases</h4>
                <div className="space-y-1">
                  {data.live.releases.map((r) => (
                    <a key={r.tag} href={r.url} target="_blank" rel="noopener noreferrer" className="flex justify-between rounded-lg border border-white/[0.06] px-3 py-1.5 text-xs hover:border-[#79d8e3]/40">
                      <span className="text-slate-300">{r.name || r.tag}</span>
                      <span className="text-slate-500">{fmtDate(r.publishedAt)}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <p className="rounded-xl border border-amber-400/20 bg-amber-500/5 px-4 py-3 text-xs text-amber-200">
          Live repository details (README, commits, contributors, releases) are unavailable — the stored GitHub credential may have expired. Reconnect your account and sync again.
        </p>
      )}

      {/* Links */}
      <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4">
        <LinkChip href={data.links.repository} label="Repository" />
        <LinkChip href={data.links.source} label="Source code" />
        <LinkChip href={data.links.issues} label="Issues" />
        <LinkChip href={data.links.pullRequests} label="Pull requests" />
        <LinkChip href={data.links.releases} label="Releases" />
        {((liveRepo?.homepage ?? repo.homepageUrl)) && <LinkChip href={liveRepo?.homepage ?? repo.homepageUrl} label="Live demo" />}
        {readmeSections && data.live?.readme?.url && <LinkChip href={data.live.readme.url} label="README" />}
      </div>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2">
      <p className="text-[0.6rem] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-0.5 truncate text-sm text-slate-200">{value}</p>
    </div>
  );
}

function LinkChip({ href, label }: { href: string | null | undefined; label: string }) {
  const safe = safeUrl(href);
  if (!safe) return null;
  return (
    <a href={safe} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-[#79d8e3]/50 hover:text-[#79d8e3]">
      <Link2 size={12} /> {label} <ExternalLink size={10} />
    </a>
  );
}
