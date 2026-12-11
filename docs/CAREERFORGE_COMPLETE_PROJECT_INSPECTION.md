# CareerForge AI Complete Project Inspection

## A. Executive summary

- **Project:** CareerForge AI – The Placement Tutor
- **Repository:** `athrav138/careerforge-ai-the-placement-tutor`
- **Inspection date:** 9 December 2026 (Asia/Calcutta)
- **Branch / HEAD:** `main` / `5b7865c`
- **Remote:** `origin/main` is an ancestor of local HEAD; 12 local commits are ahead. Nothing has been pushed.
- **Stage:** Stabilization, with substantial local implementation requiring integration verification.
- **Overall status:** Local type, lint, Prisma, unit, offline browser/API, and production build checks pass. This does not establish live integration readiness.
- **GitHub push readiness:** **NOT READY TO PUSH**: 12 local feature/cleanup commits exist, but remaining working-tree changes and the nested worktree still need classification; production integration checks are pending. No push or deployment was made.

This report records the state found. The workspace already contained extensive modifications before this inspection, so their authorship and intent cannot be established from Git status alone. They are classified below as pre-existing workspace changes, not changes made by this inspection.

## B. Current project stage

**Stabilization.** The local app compiles and the available local suites pass. Recent workspace work adds GitHub portfolio features, resume processing, profile/settings compatibility, PDF export, and SkillGap persistence. This release review has not connected to Neon or run live integrations. A pre-existing verification document separately records a prior production-branch role/skill seed; that was not run by this review and must be reconciled before any further database operation. The existing repository also documents unresolved managed-auth dependency advisories and deployment controls.

## C. Architecture

- **Frontend:** Next.js App Router 16.4.6, React 19, TypeScript, Tailwind CSS, Recharts.
- **Backend:** Next.js route handlers and server-side application services; Neon Function resume processor under `src/functions/`.
- **Database / ORM:** Neon PostgreSQL with Prisma 5.22.0 and `pg` for the resume worker.
- **Authentication:** Neon Managed Auth SDK; server session resolution and dashboard proxy protection.
- **AI services:** Gemini-backed interview/mentor code exists; provider behavior was not exercised.
- **External APIs:** GitHub OAuth/API integration and LinkedIn profile/evidence flows exist; live provider verification was not performed.
- **Background processing / storage:** Neon Functions trigger handler and S3-compatible object storage code exist; deployed trigger and storage were not verified.
- **Deployment:** Vercel configuration is represented by Next.js defaults/configuration; no deployment was performed. GitHub Actions has build/lint/type and offline test jobs.
- **PWA:** Manifest and PWA-related routes/assets exist; install/offline behavior was not tested in this run.

## D. Module-by-module status

“Local” means source review and/or local tests. “Unverified” means no authenticated live workflow was performed.

| Module | UI | Backend | Database | Authentication | Testing | Status |
|---|---|---|---|---|---|---|
| Dashboard | Present | Overview API/service | Student-scoped query code | Protected route | Offline redirect only | Live data unverified |
| CareerFit | Present | Role/analyze APIs | Compatibility helpers and analysis persistence | Session-derived profile | Matching/compatibility tests | Local logic passes; live persistence unverified |
| Skill Gap | Present | Shared calculation/persistence service | Legacy/current schema fallback | Student-scoped | Logic and contract tests pass | PostgreSQL behavior unverified |
| Learning Roadmap | Present | Roadmap/task APIs | Prisma persistence code | Per-route checks in source | Planning logic tests | Live workflow unverified |
| Resume Analyzer | Present | Upload/analyze routes and function processor | Resume/analysis persistence code | Ownership checks in source | PDF/DOCX/parser/processor tests | Deployed storage/trigger unverified |
| Aptitude Practice | Present | Assessment/attempt/answer APIs | Persistence code | Student attempt scoping in source | No live attempt | Live workflow unverified |
| AI Mock Interviews | Present | Session/answer/evaluation APIs | Persistence code | Session ownership checks in source | No live provider run | Gemini and persistence unverified |
| Project Recommendations | Present | Project/recommendation APIs | Legacy-compatible selections | Student-scoped code | Ranking/schema tests | Live persistence unverified |
| GitHub Integration | Present | OAuth, sync, repository, analytics, featured APIs | New additive migration adds fields/table | OAuth state and token crypto tests | Local security/logic tests pass | OAuth and migration unverified |
| LinkedIn Integration | Present | Profile/import/analytics APIs | Profile/evidence code | Auth checks in source | No live LinkedIn test | Provider behavior unverified |
| Career Action Center | Present | Action APIs and generation | Transaction-oriented persistence | Student-scoped code | Response/transaction tests | Live workflow unverified |
| AI Mentor | Present | Conversation/message APIs | Persistence code | Conversation ownership in source | No AI provider test | Live provider behavior unverified |
| Placement Readiness | Present | Shared readiness service and APIs | Snapshot/history persistence code | Student-scoped code | Formula/coverage tests pass | Live snapshots unverified |
| Settings and Account | Present | Settings/preferences/export APIs | Preference compatibility code | Auth-required source paths | Value/PDF tests | Neon Auth account changes unverified |
| Privacy / Data Export | Present | Export endpoint and PDF service | Student-scoped source selection | Auth required in source | PDF signature and Unicode tests pass | Authenticated export unverified |
| PWA / Notifications | Present | Manifest/service worker; notification/action routes | Notification ownership source paths | Auth checks in source | No PWA install or push test | Runtime behavior unverified |

## E. Database inspection

### Evidence and limits

No database connection or query was initiated by this inspection. The existing workspace document `docs/CAREERFIT_PRODUCTION_SCHEMA_COMPATIBILITY.md` records an earlier read-only catalog inspection of a database identified there as `neondb` / `public`, including counts and observed schema constraints. This report treats those results as pre-existing evidence, not as a fresh verification of the current Neon branch or migration ledger. The existing report says `StudentProfile` lacks several settings columns, `RoleSkill` is absent, `SkillGap` has the legacy current-state shape, and selected richer Career Intelligence metadata is absent. Consult that document for its field-level record.

### Migration history

- There are **27** migration directories in the workspace.
- The additional migration is `20261210120000_github_portfolio_intelligence`. It is new in the current working tree and adds GitHub connection/repository columns, a unique index, and `GitHubFeaturedRepository`, with foreign keys. SQL inspection found no `DROP`, data rewrite, or destructive operation. It is still a schema change and is **not applied** by this inspection.
- `tests/integration/verify-target.mjs` builds its expected migration list from directory names and SHA-256 checksums, then compares every applied identity and checksum; it does not hard-code 26. `tests/local/migration-safety.spec.ts` confirms the local guard tracks the actual inventory. The old 26-versus-27 count issue is therefore addressed in checked-in workspace logic, but remote identity/checksum state was not checked.
- The Phase 4 migration checksum discrepancy and historical schema drift are discussed in the existing migration remediation documents. The test suite checks preservation and fail-closed behavior. No remote `_prisma_migrations` ledger was inspected in this run, so applied status/checksum compatibility is **not verified**.
- `npx prisma validate` succeeds against the local schema; validation does not prove the live DB matches it.

| Module | Database tables | Required fields | Actual compatibility | Issues | Status |
|---|---|---|---|---|---|
| Profile / CareerFit | StudentProfile, StudentSkill, Skill, CareerRole, CareerAnalysis | Existing profile fields, role mapping, analysis arrays | Existing compatibility report documents core fields and nullable arrays; live branch not freshly checked | Rich RoleSkill table absent in recorded inspection | Code fallback covered locally; live not verified |
| Skill Gap | SkillGap, CareerAnalysis, StudentSkill, SkillPerformance | Legacy current state or newer analysis-link form | Existing report documents legacy columns and unique key | New per-analysis history/scores need schema support | Legacy fallback tests pass; PG not verified |
| Roadmap | LearningRoadmap, RoadmapTask, LearningResource, SkillRelation | Role, task state, resources/prerequisites | Some fields/tables vary by migration state | Current target migration state unknown | Not verified live |
| Resume | Resume, ResumeAnalysis | Upload status, extracted text, ATS analysis | Existing reports describe legacy section score concerns | Phase 4/history drift needs target reconciliation | Local parser tests pass; live not verified |
| Aptitude / interview | Assessment*, Interview* | Attempts, answers, evaluation fields | Prisma schema validated, target schema not queried here | Migration state unknown | Not verified live |
| Projects | Project, ProjectRecommendation, optional ProjectRole | Legacy project fields and saved recommendations | Explicit legacy selections have local contract tests | ProjectRole not established in the recorded production schema | Not verified live |
| GitHub | GitHubConnection, GitHubRepository, GitHubFeaturedRepository | New snapshot/sync/repository fields | Requires the new migration for all new fields and table | Migration not applied or verified | Not database compatible until target migration is reviewed/applied |
| Settings | StudentProfile | Preferences | Existing schema report says preference columns are absent | Defaults may be used where not persisted | Local validation only |
| Data export | Student/profile/assessment tables | Exported student-owned data | Source uses student scoping; actual table availability not queried | Authenticated query behavior not executed | Not verified live |

### Compatibility categories

- **Compatible without migration:** Core role/profile reads described in the existing schema compatibility report, subject to rechecking the target branch.
- **Compatible with code-only changes:** Legacy SkillGap current-state persistence and compatibility selections, covered by local contract tests.
- **Requires additive migration:** GitHub portfolio intelligence fields/table in the new migration; richer per-analysis SkillGap history and unavailable settings fields as described by prior reports.
- **Potentially destructive migration:** Historical cleanup/repair paths require the owner-reviewed safeguards and data reconciliation documented in `docs/MIGRATION_HISTORY_COMPATIBILITY_STRATEGY.md`; none were run.
- **Not verified:** Current database identity, applied migration names/checksums, exact live schema after latest changes, data preservation, and branch identity.

## F. Authentication and security

- Neon Auth is integrated through server-side utilities and protected-route proxy code. Local unit tests verify session contract handling; offline browser tests verify that unauthenticated users are redirected and auth outages are not mistaken for sign-out.
- Registration, real login/logout, session expiry/refresh, email/password changes, and cross-account access were not tested against Neon Auth.
- Source review and existing security docs describe per-route session checks and student-profile scoping. Static inspection is not proof of IDOR resistance for every object endpoint; two-account authorization testing remains outstanding.
- GitHub OAuth state/token encryption has passing local tests. Client callback and real token scopes/revocation were not exercised.
- Existing `docs/PRODUCTION_SECURITY_AUDIT.md` records unresolved dependency/advisory and validation/rate-limit concerns, including provider/runtime settings that cannot be inspected here. Recheck package advisories against a current registry and confirm managed Neon Auth configuration before deployment.
- The `.env` and `.env.integration.local` paths are not tracked by Git; only `.env.example` is tracked. Secret values were not read into this report.
- Security severity summary from existing audit evidence: **High/Medium release concerns remain** around inherited auth dependency advisories, upload/parser bounds, rate limits, live object-level authorization, provider timeouts/log review, and deployment headers. No new exploit testing was performed.

## G. API and data flow

- The build enumerated **75 API route handlers**. Source paths exist for auth, profile, career, skills, roadmap, resume, aptitude, interviews, mentor, projects, GitHub, LinkedIn, readiness, action center, and settings/export.
- Offline API tests cover auth outage behavior across representative endpoints. Local contract tests cover request limits, read-only GET behavior, schema fallbacks, PDF generation, SkillGap ordering, and GitHub security helpers.
- **Not executed:** onboarding-to-profile persistence; career analysis-to-SkillGap dashboard reload; roadmap progress reload; resume upload through deployed storage trigger; aptitude/interview saved attempts; GitHub OAuth/sync; settings reload; authenticated PDF download; logout invalidation; two-user isolation.
- Live integration runner is guarded and can create test accounts/records and perform cleanup. It was not run because this inspection did not establish an authorized isolated target or approved writes.

## H. UI inspection

- The offline browser/API suite passed the public/account route checks, registration/login navigation and form visibility, responsive public navbar at multiple widths, and unauthenticated dashboard redirects.
- All 20 dashboard page routes compiled, but pages requiring a student session were not opened in an authenticated browser. No claim is made about their live loading/error/empty states.
- Module UI source exists for each module in section D. No full visual audit of authenticated modules, mobile dashboard interactions, charts, tables, or dialogs was performed in this run.

## I. Test and build results

| Check | Result | Evidence |
|---|---|---|
| Full tests | **PASS, 209 tests total** | Ran both constituent suites: 182 local Playwright tests + 27 offline API/browser tests |
| Compatibility tests | **PASS** | `production-schema-compat.spec.ts`, `schema-compat.spec.ts`, profile/SkillGap/project contracts in local suite |
| TypeScript | **PASS** | `npx.cmd tsc --noEmit`, exit 0 |
| ESLint | **PASS** | `npm.cmd run lint`, exit 0 |
| Prisma validation | **PASS** | `npx.cmd prisma validate`, exit 0 |
| Prisma generation | **PASS** | `npm.cmd run build` generated Prisma Client v5.22.0 |
| Next.js build | **PASS** | `next build` compiled, type checked, generated 83 static pages, exit 0 |
| Complete npm build | **PASS** | `npm.cmd run build` (Prisma generate + Next.js build), exit 0; no DLL EPERM observed |
| API tests | **PASS, 27 offline tests** | `npm.cmd run test:offline`; representative auth outage behavior only |
| Authentication | **PARTIAL** | Local session contract + offline redirect/outage tests pass; live Neon Auth not run |
| UI tests | **PARTIAL** | Public/account flows and responsive navbar only; authenticated dashboards not tested |
| End-to-end tests | **PARTIAL** | Offline browser tests pass; real student workflows not run |
| Database compatibility | **PARTIAL / NOT VERIFIED LIVE** | Local schema and compatibility contracts pass; current target schema/ledger not freshly inspected |
| PostgreSQL concurrency | **NOT VERIFIED** | Code issues `SELECT ... FOR UPDATE` in transaction and checks latest analysis under lock; current concurrency test uses an in-memory serialized lock, not PostgreSQL |
| Git diff check | **PASS** | `git diff --check`, exit 0 (line-ending warnings only) |

Commands run: `npx.cmd tsc --noEmit`; `npm.cmd run lint`; `npx.cmd prisma validate`; `npm.cmd run test:local`; `npm.cmd run test:offline`; `npm.cmd run build`; `git diff --check`. The aggregate `npm test` script was not invoked as a single command; its two configured constituent suites were executed separately and passed. No migration preflight or integration command was run because those can connect to a remote database.

## J. Bugs discovered and fixed

The source changes and local commits were present before this release review; this review did not make live application data changes. The review did correct the GitHub migration preflight: it now pins the exact six-migration tail, verifies prior migration checksums, and detects duplicate repository keys before the unique index is applied. The new GitHub migration is wrapped in an explicit transaction. Local migration contracts pass 3/3.

The four previously identified PR-DB concerns have local safeguards and regression evidence: StudentSkill values are preserved by nullability-only SQL; Phase 4 ResumeAnalysis migration preservation is covered by migration contracts; the integration runner temporarily uses the direct URL for Prisma migration operations; and the verifier checks local migration names/checksums instead of a stale count alone. Remote ledger state, PostgreSQL rollback behavior, and concurrency remain unverified.
## K. Remaining blockers

| Severity | Blocker | Impact | Recommended action |
|---|---|---|---|
| High | Live Neon branch, schema, and migration ledger not freshly verified | Cannot establish database compatibility or checksum integrity | Confirm the intended isolated branch and run the guarded read-only inspection; separately approve any writes/migrations |
| High | New GitHub portfolio migration is pending/unverified | New GitHub fields/table may fail against the current DB | Review exact target and additive migration plan, then request explicit migration authorization |
| High | Real auth/account isolation not exercised | Cannot claim secure cross-user behavior or account lifecycle | Run controlled two-account integration tests against an approved isolated environment |
| High | Existing audit records auth dependency advisories, and managed config is unknown | Deployment security status unresolved | Confirm supported patched Neon Auth package path and managed settings, then rerun current dependency audit |
| Medium | PostgreSQL concurrency not executed | In-memory test does not prove row lock behavior | Run PostgreSQL concurrency test on an approved isolated DB after inspecting exact writes |
| Medium | Resume trigger/object storage not run in deployed runtime | Cannot confirm processing retries, object ownership, or package/runtime behavior | Deploy/test function and storage trigger in an approved test environment |
| Medium | AI, GitHub, LinkedIn providers not connected in this run | External integration behavior is unverified | Use authorized test provider accounts and credentials stored only in environment |
| Medium | Large pre-existing worktree is not fully reviewed for intent | Push could include unrelated changes | Review all diffs and untracked files with the owner; especially the `.worktrees/next-16.4.6` Git-link/worktree setup |

## L. Current workspace inventory after Phase 1 triage

The original 100+ entry list is a baseline snapshot and is superseded by this current inventory. Twelve local commits now contain reviewed CareerFit/schema compatibility, resume processing, settings/export, GitHub portfolio, regression tests, and artifact cleanup work. The exact local commit list is in the Phase 1 update below.

| Remaining path/group | Classification | Handling |
|---|---|---|
| `.worktrees/next-16.4.6` | Registered detached nested worktree; parent tracks a Git link but no `.gitmodules` mapping exists; nested generated `next-env.d.ts` is dirty | Preserved; do not remove or ignore until ownership/setup is decided |
| `.vscode/tasks.json` | Local IDE task additions, including a Neon initialization task hard-coded to a `production` branch | Preserved and excluded from commits; do not run the production-targeted task |
| `.vscode/mcp.json` | Local Neon MCP connection configuration | Preserved and excluded; values were not copied into this report |
| `.agents/skills/**`, `skills-lock.json` | Installed Neon developer guidance and lock metadata | Retained as local tooling; excluded from product commits pending repository policy review |
| `prisma/seed.mjs`, `docs/PRODUCTION_CAREER_ROLE_SEED_VERIFICATION.md` | Career-role catalog/seed work and its verification record | Preserved and excluded from the four requested release chunks; the document reports a previous write to the production branch |
| `src/lib/career-role-matching.ts`, `src/lib/career-role-recommendations.ts`, related overview UI/types and `tests/local/career-role-matching.spec.ts` | Separate CareerFit recommendations feature | Preserved and excluded from the four requested chunks pending its own review |
| `tests/integration/neon-auth.spec.ts` | Expanded live integration test; it writes synthetic account/profile/analysis data and includes concurrent CareerAnalysis requests | Preserved; not executed. It does not establish the requested two-account IDOR coverage |
| `next-env.d.ts` | Generated Next.js type references | Preserved. Current `.next/dev/types/` references differ from HEAD's `.next/types/`; both dev targets exist and the production build passed. This is not just BOM/line endings. |
| `src/app/dashboard-fixture/fixture-view.tsx` | Dashboard fixture-only adjustment | Preserved and excluded from release commits pending intent review |
| i.str)) | Zero-byte untracked artifact; no code references found; creation timestamp 9 December 2026 21:14 local | Preserved pending owner confirmation of origin |
| src/lib/resume-quality.ts and modified resume analysis/extraction | Additional uncommitted resume work present after the reviewed commits | Preserved and excluded pending review |
| `docs/CAREERFIT_PRODUCTION_SCHEMA_COMPATIBILITY.md`, `docs/CAREERFORGE_COMPLETE_PROJECT_INSPECTION.md` | Review artifacts based on earlier evidence | Retained locally; not a fresh database inspection |

`console.log(d.text.slice(0` was a tracked zero-byte file and was removed in commit `3b91ab5`. A second zero-byte untracked file, `i.str))`, has no source references. It remains present pending owner confirmation of its origin. Root `neon.ts` is intentional configuration referenced by `docs/NEON_SETUP.md`; its PDF parser package addition is committed with the resume runtime changes.
## M. GitHub push readiness

**NOT READY TO PUSH.** Local `main` is 12 commits ahead of `origin/main`; nothing has been pushed. The four requested feature domains have local commits, and the stray zero-byte artifact is gone. Separate role-seed/recommendation work, IDE configs, generated type references, a modified nested worktree, and the live integration spec remain outside those commits. The isolated endpoint was confirmed from local config, but its read-only Prisma connection failed during client initialization; no migration or integration work started. The production endpoint remains configured in `.env` and was not used. Security audit issues remain unresolved. No push, merge, or history rewrite was performed.
## N. Production readiness

**NOT READY.** The build is healthy, but live Neon migration/schema compatibility, authenticated workflows, account isolation, provider integrations, deployed resume processing, PostgreSQL concurrency, and dependency/security configuration remain unverified or unresolved.

## O. Next actions

1. Resolve why Prisma cannot initialize a read-only connection to the isolated endpoint. The config host matches the integration runner's approved endpoint, but the guarded verifier failed before the database identity query completed.
2. After connectivity is restored, rerun the guarded read-only migration identity/checksum and schema preflight. Stop if the applied ledger differs from the expected prefix or the branch is not isolated.
3. If the ledger is clean and the isolated branch is confirmed, apply the additive GitHub migration there and verify its new columns/table. Do not run this against production.
4. Add and run controlled two-account IDOR tests for StudentProfile, Resume, CareerAnalysis, and GitHubConnection, then verify PostgreSQL row locking and Neon Auth lifecycle.
5. Run the current dependency audit and review the recorded Neon Auth advisories. Verify GitHub/LinkedIn/AI providers and resume storage/trigger in an authorized test environment.
6. Re-run full validation on the final reviewed diff; request approval before any push or deployment.
## P. Explicit operation record

- **Database queries/writes/migrations/seeds by this release review:** The isolated read-only preflight was attempted; Prisma failed with P1001 before the identity query, over both pooled and direct URLs. No ledger/schema result was obtained; no writes, migration, or seed ran. A pre-existing report records a prior production-branch seed, not performed by this review.
- **Prisma diagnostic:** `PrismaClientInitializationError`, `errorCode: P1001`, message: `Can't reach database server at ep-plain-poetry-b4cy32gr[-pooler].c-6.us-east-2.aws.neon.tech:5432`. Prisma Client 5.22.0 loaded the generated Windows Node-API engine. DNS resolved and TCP-only reachability succeeded, but Prisma failed to establish a DB connection. The retained Next.js log has no `Error submitting assessment` exception; no aptitude failure stack or request ID was captured.
- **Migration file:** The additive GitHub migration and its atomicity/preflight safeguards are committed locally; the migration is not applied.
- **Git:** 12 local commits from the reviewed feature domains and follow-ups; no push, merge, or history rewrite.
- **Deployment:** None.
- **Environment/OAuth configuration changes:** None; live endpoints and secrets have not been used by this review.
- **Local validation after review:** TypeScript passed; resume checks passed 33/33; GitHub checks passed 24/24; migration checks passed 3/3; offline browser/API checks passed 28/28. No live Neon/Auth/provider suite was run.
- **Generated file:** Root `next-env.d.ts` retains `.next/dev/types/` references differing from HEAD. The referenced targets exist, TypeScript includes them, and the production build previously passed; no speculative rewrite was made.
## Phase 1 workspace triage update (9 December 2026)

- **Local commits (12 ahead of `origin/main`):** `7956186` schema-compatible career/project flows; `d549ab2` resume pipeline foundation; `4050e72` settings/export; `a205e0d` GitHub portfolio intelligence; `3b91ab5` empty artifact removal; `bcfd241` resume ingestion/analysis; `2d597db` resume UI/runtime; `efeddbe` account metadata; `5cdb797` legacy career-analysis normalization; `a976ba8` resume dashboard workflows; `f269320` GitHub analytics select safety; `5b7865c` resume/parser/auth regression coverage.
- All commits are local. No push, merge, deployment, successful database connection, migration, seed, or live integration was performed by this release review. The guarded read-only connection attempt failed before its first query.
- GitHub migration `20261210120000_github_portfolio_intelligence` is committed locally, additive, and wrapped in `BEGIN`/`COMMIT`. The migration preflight checks an explicit six-migration tail, verifies earlier names/checksums, and checks for duplicate `(connectionId, repositoryId)` keys without returning row data. The migration has not been applied.
- Focused local evidence after these edits: migration contracts 3/3; GitHub logic/security checks 24/24; resume analysis/extraction/processor checks 33/33; offline API/browser checks 28/28; TypeScript check passed. These do not verify live PostgreSQL, Neon Auth, GitHub OAuth, or account isolation.
- Four PR-DB findings have local safeguards and regression coverage: StudentSkill values are preserved by nullability-only SQL; Phase 4 ResumeAnalysis preservation has migration-contract coverage; the guarded deploy script uses the direct URL for Prisma migrate operations; and the verifier pins local migration identity/checksums and the expected tail. Remote migration ledger/checksum state remains unknown. No PostgreSQL rollback or row-lock test was run.
- `docs/PRODUCTION_CAREER_ROLE_SEED_VERIFICATION.md` reports a prior seed against Neon branch `production` (`br-wild-violet-axlka2p6`) that added 64 roles and 177 skills. This is pre-existing evidence, not an operation from this review. Reconcile it and verify the configured target before any database connection.
- Phase 1 hygiene and the four requested feature-domain commits are complete. Remaining paths are classified above and kept outside those commits for separate review. Phase 2 is blocked at read-only connection initialization; Phase 3 has not started. Push and production readiness remain **NOT READY**.
