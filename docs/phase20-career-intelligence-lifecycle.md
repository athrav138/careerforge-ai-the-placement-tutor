# Phase 20 — Career Intelligence Calibration and Evidence Lifecycle

Builds on the Phase 19 evidence engine (`CAREER_SCORING_CONFIG`, `rankCareerRoles`).
No second scoring engine was introduced; all changes extend the existing contracts.

## 20A — Score semantics

`CareerAnalysis.matchPercentage` is polymorphic by design:

- **Legacy rows** (`scoringVersion` null): `matchPercentage` = declared-skill coverage.
- **Evidence rows** (`scoringVersion = "evidence-v2"`): `matchPercentage` =
  `evidenceMatchScore`, falling back to `declaredSkillCoverage` when no evidence
  was observed.

New additive columns make every row self-describing:

| Column | Meaning |
| --- | --- |
| `evidenceMatchScore` | Weighted average credit across observed skills only |
| `evidenceCoverage` | Weighted share of role skills with any non-inferred signal |
| `declaredSkillCoverage` | Share of role skills the student declared |
| `scoringVersion` | `"evidence-v2"` for evidence-engine rows, null for legacy |
| `evidenceSnapshot` | JSON snapshot: coverage breakdowns, per-skill evidence sources, next actions, explanation |

Consumers resolve semantics through `career-analysis-compat.ts`:

- `careerDeclaredSkillCoverage()` — explicit column, else legacy `matchPercentage`.
- `careerEvidenceMatchScore()` — evidence score, or null for legacy rows (never reinterprets history).
- `careerHeadlineScore()` — picks evidence score when available, else declared coverage, with a `basis` label.

Applied in: profile-quality analysis (45% role-alignment component + labels),
PDF report (per-row `(evidence)`/`(declared)` basis + explanation), mentor
context (`matchScoreBasis`), placement preparation, resume persistence note,
and the profile API (`matchScoreBasis` in the analysis payload).

## 20B — Evidence classification

Sources ranked by substantiation: ASSESSMENT > PROJECT/GITHUB/PROFESSIONAL >
RESUME/LINKEDIN/DECLARED > INFERRED.

- **INFERRED** professional evidence is provenance-only: it appears in
  `evidenceSources` and `inferredSkills` but never produces a score, coverage
  credit, or "supported" status.
- RESUME and LINKEDIN remain weak signals (`WEAK_SOURCES`): they count toward
  `evidenceCoverage`/`declaredCoverage` but never `substantiatedCoverage`, and
  job matching keeps them out of `evidenceBacked`.
- Assessment precedence, per-skill max-not-sum dedup, and unknown-vs-missing
  semantics are unchanged.

## 20C — Coverage and ranking

Each recommendation now reports five coverage metrics (all weighted by verified
requirement importance, default weight 1):

- `evidenceCoverage` — any non-inferred signal (includes declarations).
- `substantiatedCoverage` — assessed, project, GitHub, or professional evidence only.
- `assessedCoverage`, `demonstratedCoverage`, `declaredCoverage` — per-category shares.

`rankCareerRoles` accepts `rankBy: "match" | "coverage" | "substantiated"`
(default `"match"`, the Phase 19 behavior). The option reorders results only;
scores are identical. Callers may choose a coverage-first ordering where broad
capability should outrank narrow strength; the default is unchanged so existing
recommendations remain stable.

## 20D — Evidence freshness

`CAREER_SCORING_CONFIG.freshnessDays` defines per-source staleness windows:
ASSESSMENT 365d, GITHUB/RESUME 180d, LINKEDIN 365d; PROJECT, PROFESSIONAL,
DECLARED, and INFERRED never expire (permanent achievements are not penalized).

Evidence older than its window is flagged `stale: true` in `evidenceSources`
and rendered with a "stale — consider refreshing" badge on the career page.
Stale evidence still counts toward scores; it is surfaced for revalidation,
never deleted or penalized. `rankCareerRoles` accepts `now` for deterministic tests.

## 20E — Historical snapshots

Migration `20261212130000_career_analysis_evidence_snapshot` adds the five
nullable columns above — fully additive, no backfill, no data rewrite.
New analyses persist the complete evidence snapshot inside the same transaction
as the analysis row, so historical reports remain reproducible even as live
evidence changes. Access control is unchanged (rows remain scoped by
`studentProfileId`); snapshot content contains skill names, source types,
timestamps, and scores — no credentials or personal documents.

## 20F — Vacancy proficiency requirements

Deferred. `JobListing` stores skill names only (`requiredSkills`,
`preferredSkills`); no reliable per-skill proficiency thresholds exist in job
data sources, and fabricating them is prohibited. The vacancy matcher
(60/15/25) remains skill-presence + evidence-share-based.

## Verification

- `tsc --noEmit`: clean
- ESLint on touched files: clean
- `prisma validate`: valid
- Local unit suite: see commit report
- Migration is additive DDL only; not applied to any database by this change.
