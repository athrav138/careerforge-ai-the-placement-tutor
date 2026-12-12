"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Award,
  BarChart3,
  Briefcase,
  ExternalLink,
  FileText,
  Map,
  Sparkles,
  Trash2,
} from "lucide-react";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import { JOB_STAGES, type OpportunityDetailView } from "@/lib/job-types";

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

const PREP_LINKS = [
  { href: "/dashboard/skills", label: "Skill gap analysis", icon: BarChart3 },
  { href: "/dashboard/roadmap", label: "Learning roadmap", icon: Map },
  { href: "/dashboard/resume", label: "Resume review", icon: FileText },
  { href: "/dashboard/portfolio", label: "Career portfolio", icon: Award },
  { href: "/dashboard/profile-optimization", label: "Profile optimizer", icon: Sparkles },
];

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

function SkillChips({ skills, tone }: { skills: string[]; tone: "good" | "bad" | "neutral" }) {
  if (skills.length === 0) return <p className="text-sm text-slate-500">None listed.</p>;
  const cls =
    tone === "good"
      ? "border-emerald-300/25 bg-emerald-400/10 text-emerald-100"
      : tone === "bad"
        ? "border-rose-300/25 bg-rose-400/10 text-rose-100"
        : "border-white/10 bg-white/[0.04] text-slate-300";
  return (
    <div className="flex flex-wrap gap-1.5">
      {skills.map((skill) => (
        <span key={skill} className={`rounded-full border px-2.5 py-1 text-xs ${cls}`}>
          {skill}
        </span>
      ))}
    </div>
  );
}

export default function JobDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [detail, setDetail] = useState<OpportunityDetailView | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState("SAVED");
  const [notes, setNotes] = useState("");
  const [deadline, setDeadline] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [loadedAt, setLoadedAt] = useState<number | null>(null);

  const fetchDetail = useCallback(async (): Promise<
    | { kind: "ok"; data: OpportunityDetailView }
    | { kind: "not-found" }
    | { kind: "error" }
  > => {
    try {
      const response = await fetch(`/api/jobs/${id}`, { cache: "no-store" });
      if (response.status === 404) return { kind: "not-found" };
      if (!response.ok) return { kind: "error" };
      return { kind: "ok", data: (await response.json()) as OpportunityDetailView };
    } catch {
      return { kind: "error" };
    }
  }, [id]);

  const applyDetail = useCallback((result: Awaited<ReturnType<typeof fetchDetail>>) => {
    if (result.kind === "not-found") {
      setNotFound(true);
      return;
    }
    if (result.kind === "error") {
      setError("Unable to load this opportunity.");
      return;
    }
    setDetail(result.data);
    setLoadedAt(Date.now());
    setError(null);
    if (result.data.application) {
      setStage(result.data.application.stage);
      setNotes(result.data.application.notes ?? "");
      setDeadline(result.data.application.deadline ? result.data.application.deadline.slice(0, 10) : "");
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchDetail()
      .then((result) => { if (active) applyDetail(result); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchDetail, applyDetail]);

  const save = async (body: Record<string, unknown>) => {
    setSaving(true);
    setActionError(null);
    try {
      let response: Response;
      if (detail?.application) {
        response = await fetch(`/api/jobs/applications/${detail.application.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      } else {
        response = await fetch("/api/jobs/applications", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jobListingId: id, stage: body.stage ?? "SAVED" }),
        });
      }
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setActionError(data.error ?? "Unable to save.");
        return;
      }
      applyDetail(await fetchDetail());
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!detail?.application) return;
    setSaving(true);
    setActionError(null);
    try {
      const response = await fetch(`/api/jobs/applications/${detail.application.id}`, { method: "DELETE" });
      if (response.ok) applyDetail(await fetchDetail());
      else setActionError("Unable to remove.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 pb-16 sm:px-6" aria-busy="true">
        <div className="h-10 w-64 animate-pulse rounded-xl bg-white/5" />
        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          <div className="h-96 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03] lg:col-span-2" />
          <div className="h-96 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
        </div>
      </div>
    );
  }

  if (notFound || !detail?.listing) {
    return (
      <div className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
        <Panel className="mt-10 p-8 text-center">
          <Briefcase className="mx-auto mb-3 text-slate-500" size={28} aria-hidden="true" />
          <h1 className="text-lg font-semibold text-white">Opportunity not found</h1>
          <p className="mt-2 text-sm text-slate-400">It may have been removed or the link is invalid.</p>
          <Link href="/dashboard/jobs" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-cyan-200 hover:text-cyan-100">
            <ArrowLeft size={15} aria-hidden="true" /> Back to opportunities
          </Link>
        </Panel>
      </div>
    );
  }

  const { listing, match } = detail;
  const isExpired = Boolean(
    listing.expiresAt && loadedAt !== null && new Date(listing.expiresAt).getTime() < loadedAt,
  );

  return (
    <div className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
      <Link
        href="/dashboard/jobs"
        className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-slate-300 hover:text-cyan-100"
      >
        <ArrowLeft size={15} aria-hidden="true" /> All opportunities
      </Link>

      <DashboardHeader
        title={listing.title}
        subtitle={`${listing.company}${listing.location ? ` · ${listing.location}` : ""} · via ${listing.source.toLowerCase()}`}
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {listing.workMode && (
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-slate-300">
            {listing.workMode.toLowerCase()}
          </span>
        )}
        {listing.employmentType && (
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-slate-300">
            {listing.employmentType.toLowerCase().replace("_", " ")}
          </span>
        )}
        {listing.experienceLevel && (
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-slate-300">
            {listing.experienceLevel.toLowerCase()}
          </span>
        )}
        {listing.salaryText && (
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-slate-300">
            {listing.salaryText}
          </span>
        )}
        {isExpired && (
          <span className="rounded-full border border-amber-300/30 bg-amber-400/10 px-3 py-1 text-xs text-amber-200">
            Listing may be expired
          </span>
        )}
        <a
          href={listing.applicationUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto inline-flex min-h-10 items-center gap-2 rounded-xl border border-cyan-300/40 bg-cyan-400/10 px-4 py-2 text-sm font-semibold text-cyan-100 transition-colors hover:bg-cyan-400/20"
        >
          Apply on {listing.source.toLowerCase()} <ExternalLink size={14} aria-hidden="true" />
        </a>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Panel className="p-5 sm:p-6">
            <h2 className="text-base font-semibold text-white">Match breakdown</h2>
            {match ? (
              <div className="mt-4 space-y-5">
                <div className="flex items-center gap-4">
                  <div
                    className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-cyan-300/30 bg-cyan-400/10 text-2xl font-bold text-cyan-100"
                    role="meter"
                    aria-label={
                      match.matchPercentage === null
                        ? "Match score unavailable"
                        : `Match score ${match.matchPercentage} percent`
                    }
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={match.matchPercentage ?? undefined}
                  >
                    {match.matchPercentage ?? "—"}
                  </div>
                  <p className="text-sm text-slate-400">
                    {match.matchPercentage === null
                      ? "This listing does not state skill requirements, so a match score is unavailable."
                      : `Vacancy-specific skill-overlap score for ${detail.targetRole ? `your ${detail.targetRole} career profile` : "your profile"}. It combines required-skill coverage (60%), preferred-skill coverage (15%), and the share supported by assessments, completed projects, repository signals, or professional evidence (25%). Resume and LinkedIn mentions remain unverified. This is separate from your career-role match and does not guarantee eligibility or selection.`}
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-emerald-200">Required — matched</h3>
                    <SkillChips skills={match.matchedRequired} tone="good" />
                  </div>
                  <div>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-rose-200">Required — missing</h3>
                    <SkillChips skills={match.missingRequired} tone="bad" />
                  </div>
                  <div>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-300">Preferred — matched</h3>
                    <SkillChips skills={match.matchedPreferred} tone="neutral" />
                  </div>
                  <div>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Preferred — missing</h3>
                    <SkillChips skills={match.missingPreferred} tone="neutral" />
                  </div>
                </div>

                {(match.evidenceBacked.length > 0 || match.declaredUnverified.length > 0) && (
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm">
                    {match.evidenceBacked.length > 0 && (
                      <p className="text-slate-300">
                        <span className="font-semibold text-emerald-200">Evidence-backed:</span>{" "}
                        {match.evidenceBacked.join(", ")}
                      </p>
                    )}
                    {match.declaredUnverified.length > 0 && (
                      <p className="mt-1 text-slate-400">
                        <span className="font-semibold text-amber-200">Profile mentions only (unverified):</span>{" "}
                        {match.declaredUnverified.join(", ")}
                      </p>
                    )}
                    {match.evidenceProvenance.length > 0 && <p className="mt-2 text-xs text-slate-500">Sources: {match.evidenceProvenance.map(({ skill, sources }) => `${skill} (${sources.map((source) => source.replace(/_/g, " ").toLowerCase()).join(" + ")})`).join("; ")}</p>}
                  </div>
                )}

                {match.eligibilityNotes.length > 0 && (
                  <div className="rounded-xl border border-amber-300/20 bg-amber-400/[0.06] p-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-200">Eligibility notes</h3>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-100/90">
                      {match.eligibilityNotes.map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {match.improvements.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-300">How to improve your match</h3>
                    <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-300">
                      {match.improvements.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-400">Match details are unavailable for this listing.</p>
            )}
          </Panel>

          <Panel className="p-5 sm:p-6">
            <h2 className="text-base font-semibold text-white">Job description</h2>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-300">
              {listing.description ?? "No description provided by the source."}
            </p>
            <p className="mt-4 text-xs text-slate-500">
              Posted {formatDate(listing.publishedAt)} · Last verified {formatDate(listing.lastVerifiedAt)} · Source:{" "}
              {listing.source}
            </p>
          </Panel>

          <Panel className="p-5 sm:p-6">
            <h2 className="text-base font-semibold text-white">Prepare with CareerForge</h2>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {PREP_LINKS.map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-300/30 hover:bg-cyan-400/[0.06]"
                >
                  <Icon size={16} className="text-[#79d8e3]" aria-hidden="true" />
                  {label}
                </Link>
              ))}
            </div>
            {match && match.missingRequired.length > 0 && (
              <p className="mt-4 text-sm text-slate-400">
                Missing required skills to focus on: {match.missingRequired.slice(0, 5).join(", ")}
                {match.missingRequired.length > 5 ? "…" : ""}.
              </p>
            )}
          </Panel>
        </div>

        <div className="space-y-5">
          <Panel className="p-5" title="Application tracker">
            {actionError && (
              <p className="mb-3 rounded-lg border border-rose-300/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-200">
                {actionError}
              </p>
            )}
            {!detail.application ? (
              <button
                type="button"
                onClick={() => void save({ stage: "SAVED" })}
                disabled={saving}
                className="w-full rounded-xl border border-cyan-300/40 bg-cyan-400/10 px-4 py-2.5 text-sm font-semibold text-cyan-100 transition-colors hover:bg-cyan-400/20 disabled:opacity-60"
              >
                {saving ? "Saving…" : "Save this opportunity"}
              </button>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Stage</span>
                  <span className="rounded-full border border-cyan-300/30 bg-cyan-400/10 px-2.5 py-0.5 text-xs font-medium text-cyan-200">
                    {STAGE_LABELS[stage] ?? stage}
                  </span>
                </div>
                <select
                  value={stage}
                  onChange={(event) => {
                    const next = event.target.value;
                    setStage(next);
                    void save({ stage: next });
                  }}
                  disabled={saving}
                  className="min-h-10 w-full rounded-xl border border-white/10 bg-[#0d1826] px-3 text-sm text-slate-200 focus:border-cyan-300/50 focus:outline-none"
                  aria-label="Application stage"
                >
                  {JOB_STAGES.map((value) => (
                    <option key={value} value={value}>
                      {STAGE_LABELS[value]}
                    </option>
                  ))}
                </select>
                {detail.application.appliedAt && (
                  <p className="text-xs text-slate-500">Applied on {formatDate(detail.application.appliedAt)}</p>
                )}
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">Notes</span>
                  <textarea
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    rows={3}
                    maxLength={4000}
                    placeholder="Private notes about this application…"
                    className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-300/50 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">Deadline</span>
                  <input
                    type="date"
                    value={deadline}
                    onChange={(event) => setDeadline(event.target.value)}
                    className="min-h-10 w-full rounded-xl border border-white/10 bg-[#0d1826] px-3 text-sm text-slate-200 focus:border-cyan-300/50 focus:outline-none"
                  />
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void save({ notes, deadline: deadline || null })}
                    disabled={saving}
                    className="flex-1 rounded-xl border border-white/15 px-4 py-2.5 text-sm font-semibold text-slate-200 transition-colors hover:bg-white/5 disabled:opacity-60"
                  >
                    {saving ? "Saving…" : "Save details"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove()}
                    disabled={saving}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 text-slate-400 hover:border-rose-300/40 hover:text-rose-200 disabled:opacity-60"
                    aria-label="Remove from tracker"
                    title="Remove from tracker"
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
            <p className="mt-4 text-xs text-slate-500">
              CareerForge never submits applications for you — use the original application link above.
            </p>
          </Panel>

          {listing.requiredSkills.length > 0 || listing.preferredSkills.length > 0 ? (
            <Panel className="p-5">
              <h2 className="text-sm font-semibold text-white">Listed skills</h2>
              <div className="mt-3 space-y-3 text-sm">
                {listing.requiredSkills.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">Required</p>
                    <SkillChips skills={listing.requiredSkills} tone="neutral" />
                  </div>
                )}
                {listing.preferredSkills.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">Preferred</p>
                    <SkillChips skills={listing.preferredSkills} tone="neutral" />
                  </div>
                )}
              </div>
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}
