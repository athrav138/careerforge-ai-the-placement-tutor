"use client";

import { formatScore } from "@/lib/format-score";
import Link from "next/link";
import { useEffect, useState } from "react";
import DashboardHeader from "@/components/dashboard/header";
import Panel from "@/components/ui/panel";
import ScoreBar from "@/components/ui/score-bar";
import Button from "@/components/ui/button";
import { AlertTriangle, BriefcaseBusiness, CheckCircle2, Target } from "lucide-react";

type Role = { id: string; title: string; domain: string; canonicalKey?: string | null; description?: string | null; requiredSkills: string[] };
type Analysis = {
  scoreMethod?: "EVIDENCE_AWARE";
  career: string;
  domain?: string;
  description?: string | null;
  matchPercentage: number | null;
  declaredSkillCoverage?: number;
  evidenceMatchScore?: number | null;
  evidenceCoverage?: number | null;
  substantiatedCoverage?: number | null;
  assessedCoverage?: number | null;
  demonstratedCoverage?: number | null;
  declaredCoverage?: number | null;
  demonstratedSkills?: string[];
  inferredSkills?: string[];
  evidenceSources?: { skill: string; source: string; observedAt: string | null; detail?: string; stale?: boolean }[];
  unknownSkills?: string[];
  matchedSkills: string[];
  missingSkills: string[];
  declaredUnassessedSkills?: string[];
  verifiedSkills?: string[];
  skillRequirements?: { skillId: string; name: string; status: string; requiredProficiency: string | null; requiredScore: number | null; requirementVerified: boolean }[];
  scoreExplanation?: string;
  requirementLevelsVerified?: boolean;
  skillGapPersistenceStatus?: "PERSISTED" | "STALE_ANALYSIS" | "SCHEMA_UNAVAILABLE" | "PERSISTENCE_FAILED";
  recommendations: string[];
};

export default function Career() {
  const [roles, setRoles] = useState<Role[]>([]);
  const [selectedRole, setSelectedRole] = useState("");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [domainFilter, setDomainFilter] = useState("");

  const visibleRoles = roles.filter((role) => {
    const matchesSearch = `${role.title} ${role.domain}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
    return matchesSearch && (!domainFilter || role.domain === domainFilter);
  });
  const domains = [...new Set(roles.map((role) => role.domain).filter(Boolean))].sort((a, b) => a.localeCompare(b));

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/career/roles", { cache: "no-store" }),
      fetch("/api/profile", { cache: "no-store" }),
    ])
      .then(async ([rolesResponse, profileResponse]) => {
        const [roleData, profileData] = await Promise.all([
          rolesResponse.json() as Promise<{
            roles?: Role[];
            targetMatch?: {
              roleId: string;
              role: string;
              evidenceMatchScore: number | null;
              evidenceCoverage: number | null;
              supportedSkills: string[];
              missingSkills: string[];
              assessedSkills: string[];
              demonstratedSkills: string[];
              declaredUnverifiedSkills: string[];
              evidenceSources: NonNullable<Analysis["evidenceSources"]>;
              explanation: string;
              nextActions: { skill: string; action: string; href: string }[];
            } | null;
            error?: string;
          }>,
          profileResponse.json() as Promise<{ profile?: { targetCareerId?: string }; summary?: { analysis?: Analysis | null }; error?: string }>,
        ]);
        if (!rolesResponse.ok) throw new Error(roleData.error ?? "Unable to load career roles.");
        if (!profileResponse.ok) throw new Error(profileData.error ?? "Unable to load your saved profile.");
        return [roleData, profileData] as const;
      })
      .then(([roleData, profileData]) => {
        if (!active) return;
        const availableRoles = roleData.roles ?? [];
        setRoles(availableRoles);
        const requestedRoleId = new URLSearchParams(window.location.search).get("role");
        const initialRoleId = requestedRoleId && availableRoles.some((role) => role.id === requestedRoleId)
          ? requestedRoleId
          : profileData.profile?.targetCareerId ?? "";
        setSelectedRole(initialRoleId);
        if (initialRoleId === profileData.profile?.targetCareerId) {
          const saved = profileData.summary?.analysis;
          const targetMatch = roleData.targetMatch?.roleId === initialRoleId ? roleData.targetMatch : null;
          if (targetMatch) {
            const role = availableRoles.find((item) => item.id === initialRoleId);
            const declaredNames = new Set(targetMatch.evidenceSources.filter((item) => item.source === "DECLARED").map((item) => item.skill));
            setAnalysis({
              ...(saved ?? { career: targetMatch.role, matchedSkills: [], missingSkills: [], recommendations: [] }),
              scoreMethod: "EVIDENCE_AWARE",
              career: targetMatch.role,
              domain: role?.domain,
              description: role?.description,
              matchPercentage: targetMatch.evidenceMatchScore,
              evidenceMatchScore: targetMatch.evidenceMatchScore,
              evidenceCoverage: targetMatch.evidenceCoverage,
              declaredSkillCoverage: role?.requiredSkills.length ? Math.round((role.requiredSkills.filter((skill) => declaredNames.has(skill)).length / role.requiredSkills.length) * 100) : 0,
              matchedSkills: targetMatch.supportedSkills,
              missingSkills: targetMatch.missingSkills,
              verifiedSkills: targetMatch.assessedSkills,
              demonstratedSkills: targetMatch.demonstratedSkills,
              declaredUnassessedSkills: targetMatch.declaredUnverifiedSkills,
              evidenceSources: targetMatch.evidenceSources,
              unknownSkills: targetMatch.missingSkills,
              scoreExplanation: targetMatch.explanation,
              recommendations: targetMatch.nextActions.map(({ action }) => action),
            });
          } else if (saved) {
            const role = availableRoles.find((item) => item.id === initialRoleId);
            setAnalysis({
              ...saved,
              scoreMethod: "EVIDENCE_AWARE",
              matchPercentage: null,
              evidenceMatchScore: null,
              evidenceCoverage: 0,
              matchedSkills: [],
              missingSkills: role?.requiredSkills ?? saved.missingSkills,
              verifiedSkills: [],
              demonstratedSkills: [],
              declaredUnassessedSkills: [],
              evidenceSources: [],
              scoreExplanation: "No current evidence covers the selected role. Skills without evidence are unknown, not proof that you lack them.",
            });
          } else setAnalysis(null);
        } else setAnalysis(null);
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Unable to load career data.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const analyze = async () => {
    if (!selectedRole) {
      setError("Select a career role first.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/career/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ careerRoleId: selectedRole }),
      });
      const data = (await response.json()) as { error?: string; code?: string; requestId?: string; analysis?: Analysis };
      if (!response.ok || !data.analysis) {
        setError(data.requestId ? `${data.error ?? "Unable to analyze this career."} (Reference ${data.requestId})` : data.error ?? "Unable to analyze this career.");
        return;
      }
      setAnalysis(data.analysis);
    } catch {
      setError("Unable to analyze this career.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <DashboardHeader title="Career intelligence" subtitle="Compare career requirements with your assessed and demonstrated evidence." />
      <Panel className="mb-6 rounded-2xl p-5">
        <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <div className="mb-2 text-xs tracking-widest text-muted font-mono">CAREER ROLE SELECTION</div>
            <h2 className="text-2xl font-black text-ink">Run an evidence-based career match</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">Assessment results, completed projects, repository signals, and profile declarations are shown by source. Skills without evidence stay unknown; this score is not a hiring prediction.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-muted">Search roles
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search role or domain" className="mt-1 block w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink" />
              </label>
              <label className="text-xs font-semibold text-muted">Filter by domain
                <select value={domainFilter} onChange={(event) => setDomainFilter(event.target.value)} className="mt-1 block w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink">
                  <option value="">All domains</option>
                  {domains.map((domain) => <option key={domain} value={domain}>{domain}</option>)}
                </select>
              </label>
            </div>
            <select value={selectedRole} onChange={(event) => setSelectedRole(event.target.value)} className="mt-5 w-full max-w-xl border border-line bg-white px-4 py-3 text-sm text-ink focus:border-cyan focus:outline-none">
              <option value="">{loading ? "Loading roles..." : roles.length ? visibleRoles.length ? "Select a target role" : "No roles match these filters" : "No roles available"}</option>
              {visibleRoles.map((role) => <option key={role.id} value={role.id}>{role.title} · {role.domain}</option>)}
            </select>
            {roles.find((role) => role.id === selectedRole)?.description ? <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">{roles.find((role) => role.id === selectedRole)?.description}</p> : null}
          </div>
          <Button type="button" icon={false} onClick={analyze} disabled={loading || !roles.length}>Analyze skills</Button>
        </div>
        {error ? <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}
      </Panel>

      {analysis ? (
        <>
          <div className="grid gap-4 md:grid-cols-3 mb-6">
            <Panel className="rounded-2xl p-4"><div className="text-xs text-muted font-mono">CAREER ROLE</div><div className="mt-2 text-xl font-black text-ink">{analysis.career}</div></Panel>
            <Panel className="rounded-2xl p-4"><div className="text-xs text-muted font-mono">EVIDENCE MATCH SCORE</div><div className="mt-2 text-xl font-black text-cyan">{analysis.matchPercentage == null ? "Not enough evidence" : `${formatScore(analysis.matchPercentage)}%`}</div>{analysis.matchPercentage != null ? <ScoreBar label="Strength of observed evidence" value={analysis.matchPercentage} accent="#2563EB" /> : <p className="mt-2 text-xs text-muted">Add evidence for a score. Unobserved skills are not scored as failures.</p>}</Panel>
            <Panel className="rounded-2xl p-4"><div className="text-xs text-muted font-mono">EVIDENCE COVERAGE</div><div className="mt-2 text-xl font-black text-cyan">{analysis.evidenceCoverage == null ? "—" : `${analysis.evidenceCoverage}%`}</div><p className="mt-2 text-xs text-muted">Weighted role skills with any signal · substantiated {analysis.substantiatedCoverage ?? "—"}% · assessed {analysis.assessedCoverage ?? "—"}% · demonstrated {analysis.demonstratedCoverage ?? "—"}% · declared {analysis.declaredCoverage ?? "—"}% · {analysis.missingSkills.length} unknown</p></Panel>
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <Panel className="rounded-2xl p-5">
              <div className="mb-4 flex items-center gap-2 text-xs tracking-widest text-muted font-mono"><CheckCircle2 size={17} className="text-success" /> SKILLS WITH PROFILE EVIDENCE</div>
              <div className="flex flex-wrap gap-2">{analysis.matchedSkills.map((skill) => <span key={skill} className="rounded-full border border-success/20 bg-success/10 px-3 py-1.5 text-sm text-success">{skill}</span>)}</div>
              <p className="mt-3 text-xs leading-5 text-muted">Assessment verified: {analysis.verifiedSkills?.join(", ") || "none"}. Project, GitHub, or professional evidence: {analysis.demonstratedSkills?.join(", ") || "none"}. Declared or profile-mentioned without stronger evidence: {analysis.declaredUnassessedSkills?.join(", ") || "none"}.{analysis.inferredSkills?.length ? ` Inferred-only signals (not scored): ${analysis.inferredSkills.join(", ")}.` : ""}</p>
              <p className="mt-2 text-xs leading-5 text-muted">Declared skill overlap: {analysis.declaredSkillCoverage ?? 0}% of listed skills. This is shown separately from evidence match strength.</p>
            </Panel>
            <Panel className="rounded-2xl p-5">
              <div className="mb-4 flex items-center gap-2 text-xs tracking-widest text-muted font-mono"><AlertTriangle size={17} className="text-warning" /> ROLE SKILLS WITHOUT EVIDENCE</div>
              <div className="flex flex-wrap gap-2">{analysis.missingSkills.length ? analysis.missingSkills.map((skill) => <span key={skill} className="rounded-full border border-warning/20 bg-warning/10 px-3 py-1.5 text-sm text-warning">{skill}</span>) : <span className="text-sm text-muted">Every listed skill has some profile evidence.</span>}</div>
              <p className="mt-3 text-xs leading-5 text-muted">These are evidence gaps, not proof that you lack the skill. Assess or demonstrate them to improve coverage.</p>
            </Panel>
          </div>
          <Panel className="mt-5 rounded-2xl border-amber-200/40 p-5">
            <h3 className="font-bold text-ink">How to read this result</h3>
            <p className="mt-2 text-sm leading-6 text-muted">{analysis.scoreExplanation ?? "Score is based on the strongest available evidence per observed skill; multiple sources for one skill are not added together."}</p>
            <p className="mt-2 text-sm text-muted">Requirement levels: {analysis.requirementLevelsVerified ? "verified" : "Requirement level not verified."} Assessment-verified skills are shown in Skill Gap Analysis when evidence is available.</p>
            {analysis.skillGapPersistenceStatus && analysis.skillGapPersistenceStatus !== "PERSISTED" ? <p role="status" className="mt-3 rounded-lg border border-amber-300/30 bg-amber-50 px-3 py-2 text-sm text-amber-900">The career analysis was saved, but this current-state Skill Gap record was not updated. {analysis.skillGapPersistenceStatus === "SCHEMA_UNAVAILABLE" ? "Role requirements or the database fields needed for the current-state record are unavailable." : analysis.skillGapPersistenceStatus === "STALE_ANALYSIS" ? "A newer career analysis exists, so this older result was prevented from replacing it." : "A persistence error occurred; the detailed page still calculates a fresh view from available evidence."}</p> : null}
          </Panel>
          {analysis.evidenceSources?.length ? <Panel className="mt-5 rounded-2xl p-5"><h3 className="font-bold text-ink">Evidence sources and freshness</h3><ul className="mt-3 grid gap-2 sm:grid-cols-2">{analysis.evidenceSources.map((item, index) => <li key={`${item.skill}-${item.source}-${index}`} className="rounded-xl border border-line px-3 py-2 text-sm"><span className="font-semibold text-ink">{item.skill}</span><span className="ml-2 text-cyan">{item.source.replaceAll("_", " ")}</span>{item.stale ? <span className="ml-2 rounded-full border border-amber-300/40 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">stale</span> : null}{item.observedAt ? <time className="ml-2 text-xs text-muted" dateTime={item.observedAt}>{new Date(item.observedAt).toLocaleDateString()}</time> : null}<p className="mt-1 text-xs text-muted">{item.detail}{item.stale ? " — consider refreshing this evidence." : ""}</p></li>)}</ul></Panel> : null}
          <Panel className="mt-5 rounded-2xl p-5">
            <div className="mb-4 flex items-center gap-2 text-xs tracking-widest text-muted font-mono"><Target size={17} className="text-cyan" /> RECOMMENDED NEXT STEPS</div>
            {analysis.recommendations.length ? <ul className="grid gap-3 md:grid-cols-2">{analysis.recommendations.map((item) => <li key={item} className="flex items-center gap-3 rounded-xl border border-line bg-slate-50 px-4 py-3 text-sm font-semibold text-ink"><BriefcaseBusiness size={16} className="text-cyan" />{item}</li>)}</ul> : <p className="text-sm text-muted">Your saved skills cover every required skill for this role.</p>}
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href="/dashboard/skills" className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2 text-sm font-semibold text-ink hover:border-cyan">Open detailed skill gap</Link>
              <Link href="/dashboard/roadmap" className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2 text-sm font-semibold text-ink hover:border-cyan">Open learning roadmap</Link>
              {roles.find((role) => role.id === selectedRole)?.canonicalKey ? <Link href={`/dashboard/projects?role=${encodeURIComponent(roles.find((role) => role.id === selectedRole)!.canonicalKey!)}`} className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2 text-sm font-semibold text-ink hover:border-cyan">Browse projects for this role</Link> : <Link href="/dashboard/projects" className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2 text-sm font-semibold text-ink hover:border-cyan">Browse project catalog</Link>}
            </div>
          </Panel>
          {analysis.skillRequirements?.length ? (
            <Panel className="mt-5 rounded-2xl p-5">
              <h3 className="font-bold text-ink">Role skill requirements</h3>
              <p className="mt-1 text-sm text-muted">{analysis.requirementLevelsVerified ? "Requirement levels are marked verified in the catalog." : "Requirement level not verified. Skill names come from the role catalog; proficiency thresholds are not confirmed."}</p>
              <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                {analysis.skillRequirements.map((item) => (
                  <li key={item.skillId} className="rounded-xl border border-line px-3 py-2 text-sm text-ink">
                    <span className="font-semibold">{item.name}</span>
                    <span className="ml-2 text-muted">{item.requirementVerified ? `${item.requiredProficiency ?? "Level unspecified"}${item.requiredScore == null ? "" : ` · ${item.requiredScore}%`}` : "Requirement level not verified"}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </>
      ) : (
        <Panel className="rounded-2xl p-5 text-sm text-muted">Select a role and run the analysis to see matched skills, missing skills, and actionable recommendations.</Panel>
      )}
    </>
  );
}
