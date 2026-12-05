# Module 1: Dashboard Overview Implementation

**Updated:** 2026-12-03 (second pass — full overview rebuild)
**Status:** Development-complete for local/source-level scope. Authenticated end-to-end acceptance remains unverified (see Limitations).

## 1. Existing implementation reviewed

`/dashboard` was a client component issuing six separate fetches (`/api/profile`, `/api/roadmap`, `/api/aptitude/summary`, `/api/readiness`, `/api/github/profile`, `/api/linkedin/profile`) plus a session call, a self-fetching `ProfileCard`, and a self-fetching `WeakSkillsPanel` — duplicate profile/skill requests, no per-section failure isolation, static quick links with a broken label branch (`CAREER MATCH`/`TOP GAP` never matched), and no action-center, mentor, applications, projects, or notifications sections.

Prior-pass improvements (preserved): coverage-aware nine-dimension readiness formula, missing-data handling, same-day snapshot refresh, fabricated career-fit removal, student-scoped queries.

## 2. New functionality implemented

- **`GET /api/dashboard/overview`** — single authenticated endpoint returning a typed `DashboardOverview` payload. Resolves identity via `getCurrentUser()`, requires `studentProfileId` (409 otherwise), returns `Cache-Control: private, no-store`, and wraps every section in `{ status: "ready" | "empty" | "error", data }` so one failing source cannot break the page.
- **`src/lib/dashboard-overview.ts`** — server aggregation service. All Prisma reads are scoped to the authenticated `studentProfileId`; queries run in one `Promise.all` batch with `take` limits (no full resumes, transcripts, or repo dumps). Pure aggregation helpers live in `src/lib/dashboard-overview-types.ts` for unit testing.
- **`src/app/dashboard/page.tsx`** — rewritten to one fetch + section-level rendering: page-level skeleton, fatal-error panel with retry, per-section empty/error states with retry, readiness panel with all nine dimensions, stats headline, and a quick-navigation grid (replacing the broken quick-link label logic).
- **`src/components/dashboard/overview/`** — `section.tsx` (shared panel/state primitives), `summary.tsx` (profile + stats), `insights.tsx` (career + skills), `progress.tsx` (roadmap + resume), `performance.tsx` (aptitude + interview), `evidence.tsx` (projects + jobs + GitHub/LinkedIn), `activity.tsx` (action center + mentor + notifications).
- **`src/app/dashboard-fixture/page.tsx`** — clearly-bannered UI fixture with synthetic data (`?state=empty` for empty states) for responsive/component testing only.
- **`src/components/dashboard/widgets/readiness-panel.tsx`** — extended to all nine dimensions (kept for other consumers).

## 3. Dashboard section inventory and data sources

| Section | Source | Rule |
|---|---|---|
| Welcome/profile | `StudentProfile` via profileId | Real fields only; `profileCompletion` computed; missing → "Not set" |
| Readiness | `calculateReadiness` (existing service) | Normalized weighted score over available evidence; coverage gate |
| Stats headline | aggregated counts | See §4 |
| Career | `CareerAnalysis`, skill-gap + role-recommendation records | Latest saved analysis only; no fabricated fit |
| Skill gaps | `SkillPerformance` | `summarizeSkills`: counts by classification, weakest-first ordering |
| Roadmap | `LearningRoadmap`/`RoadmapTask` | `roadmapPhases`, `nextRoadmapTask` (priority then oldest) |
| Resume | `Resume`/`ResumeAnalysis` | Latest resume + latest completed analysis; ATS only when analyzed |
| Aptitude | `AssessmentAttempt` (completed, `percentage != null`) | `summarizeAptitude`: avg, accuracy, per-category extremes |
| Interview | `InterviewSession` with numeric `score` | `summarizeInterviews`: excludes incomplete sessions |
| Projects | `ProjectRecommendation` | `summarizeProjects`: counts by status; recommendations ≠ completed work |
| Jobs/apps | `JobRecommendation`, `JobApplication` | Match count, top match, status histogram, active = SAVED/APPLIED/INTERVIEW/OFFER |
| Integrations | `GitHubConnection`/repos/evidence, `LinkedInProfile` | Connection state only from stored records; no tokens exposed |
| Action Center | `CareerAction` | Real pending/completed items with priority, category, `actionUrl` |
| Mentor | `MentorConversation` | Count + last interaction only; no fabricated history |
| Notifications | `Notification` | Unread count + latest 5, read/unread state |

## 4. Preparation statistics definitions

- Skills assessed/strong/average/weak: `SkillPerformance.classification` counts (weak = CRITICAL+WEAK+DEVELOPING).
- Aptitude tests/average/accuracy: completed attempts only; accuracy = correct/(correct+incorrect).
- Interviews: sessions with non-null score; averages over available sub-scores.
- Projects: recommendation statuses RECOMMENDED/IN_PROGRESS/COMPLETED.
- Resume ATS: latest `ResumeAnalysis.atsScore`; `null` → "Not measured".
- Roadmap: completed/total `RoadmapTask`.
- Applications: total + active-status count.
- Readiness headline: `overallScore` only when `overallScoreAvailable`.

## 5. Readiness calculation (preserved)

`round(Σ(score × weight)/Σ(available weights))`; weights career 12, skills 18, resume 12, aptitude 12, interview 12, learning 12, projects 8, github 7, linkedin 7. Coverage = Σ available weights; <40% coverage → "Early estimate"; no evidence → unavailable (no definitive claim). Unavailable dimensions are excluded, never scored as measured zeros. The same `calculateReadiness` service feeds `/api/readiness`, `/api/readiness/summary`, and the overview — no duplicate formulas.

## 6. UI/UX improvements

Consistent `Panel`/`SectionLabel`/`ScoreBar`/`Gauge` primitives, dark theme tokens, per-widget empty states with CTA links, error states with retry, skeleton loading (profile/readiness/stats/cards), readable hierarchy, responsive `lg:` grids with `[&>*]:min-w-0` to prevent grid blowout.

## 7. Loading, empty and error states

- Loading: `DashboardSkeleton` (header cards, readiness, stat cards) — no fake values.
- Empty: every section has a specific prompt + link (upload resume, start aptitude, connect GitHub, etc.).
- Error: per-section `ErrorState` with Retry; whole-endpoint failure shows fatal panel with retry; 401/409/503 handled distinctly in the route.

## 8. Responsive viewport results (UI fixture — not authenticated E2E)

`tests/e2e/dashboard-fixture.spec.ts`: 8/8 viewports PASS (320×720, 390×844, 430×932, 768×1024, 1024×768, 1366×768, 1440×900, 1920×1080) — zero horizontal overflow, all key sections visible, no page errors; empty-state variant verified at 320px and 1440px. One real defect found and fixed during testing: grid items lacking `min-w-0` caused 42px overflow at 320px.

## 9. Unit and component tests

- `tests/local/dashboard-overview.spec.ts`: 10/10 PASS — skill classification ordering, aptitude averaging/category extremes/empty handling, interview incomplete-session exclusion, project status counts, application grouping, roadmap next-task priority, phase aggregation.
- `tests/local/readiness-analytics.spec.ts`: existing readiness suite still passing within offline run.
- Runner teardown: `run-offline.ps1` confirmed clean server shutdown in every run (verified `cleanup.confirmed` in logs); no stray processes left by the runner.

## 10. Source-level security review

- Identity resolved server-side via `getCurrentUser()`; `studentProfileId` comes from the session, never the client.
- Every Prisma query in `dashboard-overview.ts` filters by `studentProfileId`/`userId`; no cross-student path exists.
- Response contains no tokens, encrypted credentials, resume file contents, transcripts, or repository dumps; collections are `take`-limited.
- `Cache-Control: private, no-store` on the endpoint; 401 unauthenticated, 409 without profile, 503 on session-verification failure (fail-closed).
- Fixture page contains only synthetic data and is banner-labeled; it is not linked from navigation.
- Live Neon Auth/DB verification: EXCLUDED — not claimed.

## 11. Performance improvements

One HTTP request replaces six+; one `Promise.all` batch replaces sequential per-widget fetches; removed duplicate profile fetch (`ProfileCard`) and duplicate weak-skills fetch (`WeakSkillsPanel`, whose data now comes via `skills` section); `take` limits cap payload size; client component count reduced (widgets are presentational).

## 12. Verification commands

- `npx tsc --noEmit`: PASS
- `npx eslint .` (src+tests scope): PASS
- `npx prisma validate`: PASS
- `git diff --check`: PASS (LF/CRLF warnings only)
- `npx next build`: PASS — 84 routes incl. `/api/dashboard/overview` and `/dashboard-fixture` (`npm run build` blocked only by a stale local node process locking the Prisma engine DLL; `next build` itself passed)
- Offline Playwright suite: 24/24 PASS; fixture spec: 9/9 PASS; local aggregation spec: 10/10 PASS

## 13. Known limitations

- **Live Neon integration and authenticated browser verification were intentionally excluded from this development task. They remain unverified.** The `/api/dashboard/overview` route, ownership scoping, and real-data rendering have not been exercised against a live database or session.
- `dashboard-fixture` is gated behind `DASHBOARD_FIXTURE_ENABLED=1` (set only by the offline test runner) and returns 404 otherwise; it contains only synthetic data and is not linked from navigation.
- Mentor "topics" are heuristic suggestions derived from missing readiness areas, not AI-generated.
- Notification interactions (mark-read) remain on the existing `/dashboard/notifications` page; the overview is read-only.
- Historical `ReadinessScore` rows predate the coverage field and are not comparable across formula versions.

## 14. Files changed (this pass)

- `src/lib/dashboard-overview-types.ts` — new: payload types + pure aggregation helpers.
- `src/lib/dashboard-overview.ts` — new: server aggregation service.
- `src/app/api/dashboard/overview/route.ts` — new: authenticated endpoint.
- `src/app/dashboard/page.tsx` — rewritten around the overview endpoint.
- `src/components/dashboard/overview/{section,summary,insights,progress,performance,evidence,activity}.tsx` — new widgets.
- `src/components/dashboard/widgets/readiness-panel.tsx` — nine-dimension breakdown.
- `src/app/dashboard-fixture/page.tsx` — new UI fixture.
- `tests/local/dashboard-overview.spec.ts`, `tests/e2e/dashboard-fixture.spec.ts` — new tests.
- Prior pass (preserved): `readiness-calculation.ts`, `readiness.ts`, readiness API routes, `api/profile/route.ts`, `readiness-analytics.spec.ts`.
