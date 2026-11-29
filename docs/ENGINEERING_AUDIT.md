# CareerForge AI Engineering Audit

Date: 2026-11-28
Scope: source code, API routes, authentication handling, Prisma access patterns, dependency findings, CI, and available offline verification.

## Summary

The audit made focused changes to avoid repeated database reads, reduce the size of one API query, make authentication outages distinguishable from signed-out sessions, and ensure lint/type/schema checks run in CI. The production build and an offline Playwright suite passed in the isolated worktree.

This is not a deployment approval. A critical advisory was previously present in the installed Better Auth dependency, inherited through Neon Auth's beta packages. The app repository does not control the managed Neon Auth server configuration, and the dependency graph observed during the audit did not offer a compatible patched package through the Neon SDK. Recheck this before staging or production deployment.

## Coverage

- Inventoried 242 project files, including 162 files under `src`.
- Reviewed all 73 API route files for common authentication, request parsing, and database access patterns; examined authentication utilities and selected performance-sensitive endpoints in detail.
- Reviewed the Prisma schema and migrations, package/lock dependency information, CI workflow, and offline test setup.
- This was a targeted engineering audit, not a line-by-line manual review of every UI route or a live user-flow review against Neon.

## Changes made

| Area | Finding and change | Expected effect |
| --- | --- | --- |
| Job recommendations | Previously loaded student signals once per active job. Now loads signals once, scores all jobs in memory, and batches upserts in a Prisma transaction. | Reduces signal-loading queries from 8 per job to 8 total. Recommendation writes remain one upsert per active job. |
| Professional evidence | Previously queried each skill individually and inserted each evidence row individually. Now performs one skill lookup and one bulk insert, with the delete and insert in a transaction. | Reduces round trips as the number of detected skills/evidence rows grows. |
| Aptitude summary | Replaced broad relation includes with a select containing only summary fields. | Reduces unnecessary question and assessment data fetched and serialized. |
| Authentication | Auth/session verification failures no longer become `null`/401 signed-out responses. `/api/auth/me` reports temporary verification failure as 503; the browser session helper throws a retryable error for non-401 failures. | Prevents provider/database outages from appearing as user sign-outs. |
| Dashboard data loading | Added abort-aware effect fetches in three dashboard pages and explicit handling of session lookup failures in affected consumers. | Avoids updating unmounted pages and surfaces session lookup failures more clearly. |
| CI | Added lint, TypeScript, Prisma schema validation, and a Windows offline browser/API test job. | Catches common source/schema regressions and runs the repository's PowerShell-based offline suite in CI. |
| Next.js upgrade | The app is on Next.js 16.4.6, and `experimental.agentUpgrade: 'security'` is set in `next.config.mjs` as requested by the upgrade workflow. | Moves off 16.4.2, the affected version reported by the upgrade prompt. |

## Dependency and security findings

The earlier successful local `npm audit` run reported 13 vulnerabilities across the dependency tree (1 low, 8 moderate, 3 high, 1 critical). The production-only audit reported 5 (1 low, 3 high, 1 critical). A later attempt to refresh the audit could not reach `registry.npmjs.org`, so these counts and package ranges should be treated as the last observed state rather than a fresh registry result.

- **Critical, Better Auth:** the installed Better Auth 1.7.6 fell in the vulnerable range below 1.7.7 for a conditional OAuth-state/Magic-Link account takeover advisory. The application uses Google social OAuth. The repository does not establish whether Magic Link is enabled in the managed Neon Auth configuration, so exploitability for this deployment is unresolved. Neon Auth and its UI are beta dependencies that pinned the affected Better Auth version at audit time; no override was applied because it could create an unsupported package combination. See [GHSA-965c-763c-88jm](https://github.com/advisories/GHSA-965c-763c-88jm).
- **High, Zod:** the installed Zod 4.5.4 fell below the advisory's fixed 4.6.6 version. It was pulled through the Neon Auth dependency chain; the app did not directly import it. No override was applied because the beta SDK pinned that version at audit time. See [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5).
- **Moderate, development dependencies:** the last full-tree audit also reported issues in transitive lint/build tooling, including minimatch and postcss-selector-parser. They were not force-upgraded as part of this application-level optimization.
- **Managed auth configuration:** live Neon Auth configuration and OAuth/Magic Link provider settings were not available for inspection. Verify them and update the SDK/dependency chain when Neon publishes a compatible patched release before deployment.

## Verification

- `npm ci` — passed in the isolated worktree; Prisma Client generated during install.
- `npm run lint` — passed.
- `npx tsc --noEmit` — passed.
- `npx prisma validate` with local dummy connection URLs — passed; this did not connect to a database or modify database state.
- `npm run build` — passed on Next.js 16.4.6; 80 pages were statically generated.
- Offline Playwright API/browser suite — 21 passed. The repository's `npm test` wrapper invokes PowerShell, which was unavailable as a child executable in the local command environment; the equivalent suite was run against a locally built/started app with the same offline test configuration.
- `git diff --check` — passed before the final report was added; rerun on the final tree.
- No live Neon integration, real OAuth sign-in, production performance measurement, or before/after latency benchmark was run. Performance improvements above describe query-count reductions from the code paths, not measured latency percentages.

## Files changed

Source changes are in `src/lib/jobs.ts`, `src/lib/professional-evidence.ts`, `src/lib/auth-server.ts`, `src/lib/auth.ts`, `src/app/api/aptitude/summary/route.ts`, `src/app/api/auth/me/route.ts`, the affected dashboard pages/components, and `tests/api/auth.spec.ts`. CI changes are in `.github/workflows/build.yml`.

## Deployment readiness

**Requires additional dependency/security review before deployment.** The application build and offline checks pass, but the previously observed critical Better Auth and high Zod advisories were not resolved due to the Neon beta dependency constraints, and the managed authentication configuration was unavailable for exploitability confirmation. Refresh the audit with registry access and confirm the Neon Auth configuration and patched dependency path before releasing.

## Phase 2 module dependency map

This map reflects the inspected code paths in the current worktree; it does not imply that every external integration was exercised live.

| Producer | Persisted data | Current consumers |
| --- | --- | --- |
| Profile editor | Student profile, selected career, declared `StudentSkill` rows | Career analysis, job scoring, mentor context, profile optimization, readiness |
| Career analysis | Role-specific match percentage, matched skills, missing skills | Readiness, roadmap generation, placement preparation |
| Aptitude assessment | Completed attempts, answer correctness, per-skill performance | Readiness, weak-skill analysis, roadmap gaps, action recommendations |
| Resume upload and analysis | Extracted text, detected and missing skills, ATS score | Readiness, roadmap gaps, profile optimization, job scoring, actions |
| Roadmap | Role-linked tasks and completion state | Readiness, placement preparation, Career Action Center |
| Mock interview | Completed session score and answer evaluations | Readiness, mentor context, Career Action Center |
| Project recommendations | Recommendation status and demonstrated skills | Readiness, job scoring, professional evidence, Career Action Center |
| GitHub sync / LinkedIn import | Repositories, skill evidence, imported profile records | Readiness, job scoring, profile optimization, Career Action Center |
| Job recommendations and applications | Match scores and application status | Career Action Center and job dashboard |
| Readiness engine | Weighted component scores and recommendations | Analytics, placement preparation, mentor context, Career Action Center |

### Scoring rules found in code

- Career match is `round(matched required skills / required skills × 100)`. An empty required-skill set yields 0. Skill names are normalized by trimming, Unicode compatibility normalization, whitespace collapsing, and case folding before matching.
- Readiness weights are career 12%, assessed skills 18%, resume 12%, aptitude 12%, interview 12%, roadmap 12%, projects 8%, GitHub 7%, and LinkedIn 7% (100% total). Each component is clamped to 0–100; unavailable components currently contribute their documented zero placeholder at the configured weight. The rounded weighted sum is clamped to 0–100. This is a preparation index, not a validated placement-probability model.
- The skills component uses the mean of assessed skill accuracies when available; otherwise it uses current-role career skill coverage. Roadmap uses completed task share, or the saved roadmap progress if no tasks exist. Aptitude uses the latest completed assessment percentage, with the legacy aptitude attempt as fallback. Interview uses the mean completed interview score. Project score uses completed recommendations divided by all recommendations.
- GitHub score equally weights README coverage and detected skill-evidence count per repository. LinkedIn score awards 40 points for skills, 30 for experience, and 30 for education.
- Job matching and profile optimization have their own formulas in `src/lib/jobs.ts` and `src/lib/profile-optimization.ts`; they are separate from the readiness weights.

### Phase 2 findings addressed in this worktree

- Action Center expected a nested preparation response, while the preparation API returns top-level `targetCareer`, `careerAnalysis`, `readiness`, `roadmap`, and `actions` fields. The view now consumes the API's actual response shape.
- Career analysis and roadmap lookups could display a previous role's data after the student changed target careers. Readiness, placement preparation, roadmap generation/refresh, and role-specific Career Action Center inputs now scope those records to the selected career.
- Profile skill input de-duplicates after normalization, avoiding a unique-key failure for entries such as `SQL, sql`; career matching now uses the same normalizer.
- Aptitude answer saving and final submission now use the existing row-locking assessment helpers, keeping answer changes serialized against finalization and scoring.
- Job and project recommendations are recalculated from current profile signals when loaded; role-specific project, resume, and roadmap evidence is scoped to the selected role. Opening or refreshing the Career Action Center regenerates its actions after refreshing those recommendations.
- Resume-to-roadmap updates now use the authenticated student's persisted missing-skill analysis and selected-role roadmap, and commit task insertion with progress recalculation in one transaction.

### Known verification limits

- Offline checks use a dummy loopback database and do not verify persistence against Neon.
- OAuth, Gemini, GitHub, and LinkedIn provider behavior was not exercised against live services in this phase.
- The configured dedicated Neon integration branch was not used, and no migration or production data operation was performed.

## Phase 3 continuation: security and integration readiness

Audit date: 2026-11-28

### Dependency security refresh

- `npm audit --json` reached the npm registry and reported 13 vulnerabilities: 1 low, 8 moderate, 3 high, and 1 critical.
- Installed and locked versions remain `@neondatabase/auth` 0.6.0-beta, `@neondatabase/auth-ui` 0.4.0-beta, Better Auth / `@better-auth/core` 1.7.6, and Zod 4.5.4.
- Better Auth 1.7.6 is affected by [GHSA-r4xp-prcw-77qf](https://github.com/advisories/GHSA-r4xp-prcw-77qf) (OAuth proxy sign-in as another user), [GHSA-965c-763c-88jm](https://github.com/advisories/GHSA-965c-88jm) (OAuth state used as a Magic Link), and the lower-severity [GHSA-44jh-23m7-hpcf](https://github.com/advisories/GHSA-44jh-23m7-hpcf) rate-limit issue in the Better Auth PostgreSQL adapter. The audit ranges end before 1.7.7. Zod 4.5.4 is affected by [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5), fixed from 4.6.6.
- Registry metadata reports Neon Auth 0.7.0-beta as the latest package, but it still pins Better Auth / `@better-auth/core` 1.7.6, Zod 4.5.4, and `@neondatabase/auth-ui` 0.4.0-beta. The latest UI metadata also pins Better Auth 1.7.6 and Zod 4.5.4. Therefore, a compatible patched Neon SDK release was not available from the inspected metadata. No overrides or dependency changes were made. Required upstream action: Neon must publish a compatible Auth/UI release with the fixed dependency versions, or document a supported update path.
- The installed tree also reports invalid Better Auth and `better-call` constraints under the nested `@daveyplate/better-auth-ui` package. This needs to be rechecked with the next supported Neon Auth UI release.
- Advisory ranges do not prove that each exploit prerequisite is enabled in the managed Neon Auth service. OAuth proxy settings and Magic Link configuration were not available for inspection. Treat this as an unresolved release security issue.

### Isolated integration environment

- The guarded runner requires these local environment entries: `DATABASE_URL`, `DIRECT_URL`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`, and `PLAYWRIGHT_TEST_PASSWORD`. It derives Playwright-only target variables after loading them.
- The runner verifies the configured Neon branch and endpoint host/path, checks database identity and Auth reachability, and rejects the production endpoint. The local `.env.integration.local` file and all five process variables were absent during this audit.
- No Neon branch was created or modified; no migration, database write, cleanup, or live integration test was run. Integration baseline and scenarios A–F remain **Blocked** until the user configures the dedicated isolated environment and authorizes its use.

### Phase 3 checks in this continuation

- `npm audit --json` — **Passed** as a registry query; security remediation remains **Blocked** by the current Neon package pins.
- `npm run lint` — **Passed**.
- `npx tsc --noEmit` — **Passed**.
- `npx prisma validate` with a dummy loopback URL — **Passed**; no database connection was made.
- Focused offline Playwright run — **Not Run to completion**. It started 34 tests, but the suite did not exit within the wait window and was interrupted. A first attempt also encountered port 3100 already in use. No complete pass count is claimed.
- Production build — **Not Run** in this continuation.
- Database-backed tests, Neon Auth live flows, Gemini, GitHub, LinkedIn, and performance benchmarks — **Not Run** because the isolated credentials and provider configuration were unavailable.

### Release readiness

**Not production-ready for Phase 3 sign-off.** The critical Better Auth and high Zod advisories remain in the locked dependency tree, no live isolated database journey was executed, and external providers have not been validated. Reassess after a compatible Neon dependency update and an authorized isolated test environment is configured.

## Phase 3.6A-S4 lifecycle verification

Date: 2026-11-28

- Normal lifecycle-only run selected loopback port 54133, directly launched the worktree Next.js CLI as PID 7440, recorded process start time and executable, and received HTTP 200 readiness. Playwright was skipped by the lifecycle-only mode.
- Runner cleanup verified the retained .NET `Process` object by PID, start time, and executable path. Graceful close did not end the console server within five seconds; the runner then terminated that exact process object and confirmed exit within the second five-second wait. Runner exit code: 0.
- The earlier S4-B run on port 60878 reached HTTP 200 but cleanup's CIM query failed with Access Denied. It failed closed with exit code 1; that specific recorded process was subsequently checked against its logged PID, start time, and executable, manually stopped, and confirmed exited.
- Simulated startup failure selected port 54139. The child exited before readiness; the runner logged the failure, confirmed the retained process had exited, retained its per-run lifecycle and server logs, and returned exit code 1. No Playwright invocation occurred.
- S4-A/S4-B/S4-C lifecycle evidence does not establish interruption handling, Windows process-tree cleanup, or partial Playwright JSON report persistence. Those remain unverified. Port 3100 was not used or touched.
- Neon integration remains **Blocked** by absent isolated credentials. Dependency security remediation remains **Blocked** by current Neon Auth package pins. No database, dependency, or Git publication operations were performed.
