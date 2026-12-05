# CareerForge AI system documentation

This document describes the system represented by the current repository source. Source files and Prisma schema are authoritative when details change. Historical audit and test documents record results from their stated dates; they are not evidence that those checks pass today.

## 1. Product and scope

CareerForge AI is a student placement preparation application. It brings career and skill planning, preparation tasks, aptitude and interview practice, resume analysis, professional evidence, job tracking, mentoring, and readiness analytics into a Next.js web app. Readiness is a weighted preparation index over stored evidence. It is not a validated prediction of placement probability.

The app is a single student-facing system. There is no institutional analytics or admin application in the current route tree. Features that depend on provider credentials or live services remain conditional and should not be assumed operational in every deployment.

## 2. Technology and repository layout

| Area | Current implementation | Source of truth |
| --- | --- | --- |
| Web framework | Next.js 16 App Router; route files are discovered by filesystem convention | `src/app`, `src/proxy.ts`, `next.config.mjs` |
| UI | React 19, TypeScript, Tailwind CSS 3, Lucide icons, Recharts dependency | `src/components`, `src/app/globals.css`, `tailwind.config.ts`, `package.json` |
| Database | Neon PostgreSQL accessed through Prisma Client 5 | `prisma/schema.prisma`, `prisma/migrations/`, `src/lib/prisma.ts` |
| Authentication | Neon Managed Auth SDK; server session lookup and client auth UI/actions | `src/lib/auth-server.ts`, `src/lib/auth.ts`, `src/app/api/auth/` |
| AI | Gemini API calls from server-side mentor and answer-evaluation code | `src/lib/mentor/`, `src/lib/gemini.ts` |
| Resume extraction | `pdf-parse` for PDF and `mammoth` for DOCX | `src/app/api/resume/upload/route.ts` |
| PWA | Manifest, install provider, icons, offline fallback, service worker | `src/app/manifest.ts`, `src/components/pwa-install-provider.tsx`, `public/sw.js` |
| Quality | ESLint, TypeScript, Prisma CLI, Playwright | `eslint.config.mjs`, `tsconfig.json`, `playwright*.config.ts`, `tests/` |

The application code lives in `src/app` (pages, layouts, and APIs), `src/components` (shared UI), and `src/lib` (domain logic and provider/database access). Root `components/aptitude/` contains the aptitude weak-skills panel. `public/` contains static and PWA assets. `scripts/` contains focused verification and asset utilities. `tests/` contains offline, browser, local, database, and integration suites.

## 3. Route and page structure

Next.js App Router maps each `page.tsx` to a web page and each API `route.ts` to a handler. Dynamic segments in square brackets are parameters. `src/proxy.ts` invokes Neon Auth middleware for dashboard and onboarding paths; handlers also perform server-side authorization as described below.

### Web pages

| URL | Page purpose |
| --- | --- |
| `/` | Public landing page |
| `/about`, `/features`, `/how-it-works`, `/research`, `/faq`, `/contact` | Public product and informational pages |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Account access and recovery |
| `/onboarding` | Initial student profile setup |
| `/dashboard` | Student dashboard overview |
| `/dashboard/placement-preparation` | Aggregated preparation overview |
| `/dashboard/career`, `/dashboard/skills`, `/dashboard/roadmap` | Role match, skills, and learning plan |
| `/dashboard/resume`, `/dashboard/aptitude`, `/dashboard/interview` | Resume, aptitude, and interview practice |
| `/dashboard/interview/[id]`, `/dashboard/interview/[id]/result`, `/dashboard/aptitude/results/[id]` | Active and completed practice details |
| `/dashboard/projects`, `/dashboard/portfolio` | Project recommendations and portfolio evidence |
| `/dashboard/jobs`, `/dashboard/placement-tracking` | Job recommendations and application tracking |
| `/dashboard/analytics`, `/dashboard/action-center` | Readiness history and prioritized actions |
| `/dashboard/mentor`, `/dashboard/notifications` | Mentor conversations and notifications |
| `/dashboard/github`, `/dashboard/linkedin`, `/dashboard/profile-optimization` | External professional evidence and optimization guidance |
| `/dashboard/profile`, `/dashboard/settings` | Student profile and account settings |

`src/app/layout.tsx` supplies global metadata, styling, and the PWA install provider. `src/app/dashboard/layout.tsx` supplies dashboard navigation and content layout. The root layout does not wrap every page in a global auth provider; auth checks are performed through Neon Auth middleware, server handlers, and client calls to `/api/auth/me` as appropriate.

## 4. API surface

There are 73 App Router API handler files under `src/app/api`. Dynamic identifiers are shown as `[id]`, `[skillId]`, and `[...path]`.

| API path(s) | Responsibility |
| --- | --- |
| `/api/auth/[...path]`, `/api/auth/me` | Neon Auth SDK handler forwarding and current application session/profile |
| `/api/profile`, `/api/profile/optimization` | Student profile read/update and profile guidance |
| `/api/career/roles`, `/api/career/analyze` | Career catalog and role-to-skill analysis |
| `/api/readiness`, `/api/readiness/summary`, `/api/readiness/history`, `/api/analytics` | Current readiness, snapshots, and recorded activity |
| `/api/placement-preparation`, `/api/action-center`, `/api/action-center/generate`, `/api/action-center/[id]`, `/api/action-center/[id]/complete`, `/api/action-center/[id]/reopen` | Preparation overview and student action lifecycle |
| `/api/roadmap`, `/api/roadmap/[id]`, `/api/roadmap/refresh`, `/api/roadmap/update-from-resume`, `/api/roadmap/tasks/[id]` | Roadmap creation/refresh, resume-informed tasks, and task progress |
| `/api/resume`, `/api/resume/upload`, `/api/resume/[id]`, `/api/resume/[id]/analyze` | Resume upload, extraction, analysis, and records |
| `/api/aptitude/questions`, `/api/aptitude/assessments`, `/api/aptitude/assessments/[id]`, `/api/aptitude/attempts`, `/api/aptitude/attempts/active`, `/api/aptitude/attempts/[id]/answers`, `/api/aptitude/attempts/[id]/submit`, `/api/aptitude/attempts/[id]/result`, `/api/aptitude/attempts/[id]/skills`, `/api/aptitude/summary`, `/api/aptitude/weak-skills`, `/api/aptitude/weak-skills/[skillId]`, `/api/aptitude/weak-skills/analyze` | Assessment lifecycle, results, skill performance, and weak-skill analysis |
| `/api/interview/sessions`, `/api/interview/sessions/[id]/active`, `/api/interview/sessions/[id]/answers`, `/api/interview/sessions/[id]/submit`, `/api/interview/sessions/[id]/result` | Mock interview session and evaluation workflow |
| `/api/mentor/conversations`, `/api/mentor/conversations/[id]`, `/api/mentor/conversations/[id]/messages` | Student-scoped mentor history and messages |
| `/api/projects`, `/api/projects/[id]`, `/api/projects/recommendations`, `/api/projects/recommendations/[id]`, `/api/projects/recommendations/refresh`, `/api/projects/recommendations/history` | Project catalog, recommendations, and completion evidence |
| `/api/professional-evidence` | Aggregate professional evidence operations |
| `/api/jobs`, `/api/jobs/recommended`, `/api/jobs/[id]`, `/api/jobs/[id]/match`, `/api/jobs/[id]/save`, `/api/jobs/[id]/apply`, `/api/applications`, `/api/applications/[id]` | Job discovery, matching, saved jobs, and applications |
| `/api/github/profile`, `/api/github/sync`, `/api/github/skills`, `/api/github/analytics`, `/api/github/disconnect` | GitHub connection, repository synchronization, and skill evidence |
| `/api/linkedin/profile`, `/api/linkedin/import`, `/api/linkedin/analytics`, `/api/linkedin/disconnect` | LinkedIn profile import, evidence, analytics, and disconnect |
| `/api/notifications`, `/api/notifications/[id]`, `/api/notifications/read-all` | Student notifications and read state |

This is a route inventory, not a method-by-method API contract. Read the referenced `route.ts` for accepted methods, validation, response shape, and side effects. Most private handlers obtain the current user on the server and scope Prisma queries to that user's `studentProfileId`; do not infer a route's authorization behavior from its path alone.

## 5. Main application workflows

### Account and onboarding

The Neon Auth SDK provides registration, login, session handling, supported provider flows, and password recovery. `/api/auth/[...path]` forwards the provider's handlers. `src/proxy.ts` applies Neon Auth middleware to `/dashboard/:path*` and `/onboarding`, using `/login` as the login destination. API handlers call `getCurrentUser()` from `src/lib/auth-server.ts` for identity and profile scoping. The browser `getSession()` helper calls `/api/auth/me`; HTTP 401 means no session while other verification failures are surfaced as errors.

`getCurrentUser()` obtains a Neon Auth session, links or creates a CareerForge `User` and default `StudentProfile` when needed, then looks up the application user by `neonAuthUserId`. Linking an existing profile by email is allowed only when the provider reports a verified email; an already linked identity cannot be replaced. Sync is best effort, but the final application-user query still needs to succeed to return a profile. `onboardingComplete` is derived from `StudentProfile.profileCompletion > 0`.

Neon Auth owns credentials and sessions. The app schema retains a nullable legacy `passwordHash` field; it is not the current login mechanism. The migration `20261018000000_neon_managed_auth` adds the Neon identity link and makes the legacy hash nullable.

### Career and learning plan

The career catalog and required skill relations are stored in Prisma. Career analysis normalizes declared skill names, compares them with the selected role requirements, persists matched/missing skills and recommendations, and updates the student's target role in a transaction. Matching is deterministic; no AI model is involved. Roadmap operations persist role-linked tasks and completion state. Resume-informed roadmap updates use the student's saved missing-skill analysis.

### Practice and evidence

Aptitude assessment attempts store answers and results; skill performance summarizes accuracy and classification per student skill. Interview sessions store question/answer records and evaluation metrics. Resume upload extracts PDF/DOCX text server-side and stores extracted text and metadata; a separate analysis path generates and persists resume analysis. Project recommendations and status, GitHub repository data, LinkedIn profile details, and professional evidence add further signals.

### Jobs and actions

Job recommendation logic compares role/profile and preparation evidence, persists match components, and supports saved opportunities and application progress. The Career Action Center composes prioritized tasks from current preparation evidence, with complete/reopen operations. Placement preparation aggregates the target role, career analysis, readiness, roadmap, and next actions for its dashboard page.

### Readiness and analytics

`src/lib/readiness.ts` computes nine component metrics from persisted records. `src/lib/readiness-calculation.ts` defines the aggregate weights: career 12%, skills 18%, resume 12%, aptitude 12%, interview 12%, learning 12%, projects 8%, GitHub 7%, and LinkedIn 7%. The weighted sum is normalized over available evidence and rounded/bounded from 0 to 100; unavailable metrics are excluded from the score and reduce coverage. Below 40% coverage the category is `Early estimate`; zero coverage is `Not measured`. Some metrics are role-specific. A readiness snapshot is saved at most once per student per local calendar day when analytics requests it. Analytics combines current metrics with saved snapshots and selected recorded activity; it does not infer login streaks or backfill historical records.

Readiness and recommendation scores are heuristic preparation measures. They should not be presented as measured placement probabilities or validated employment outcomes.

## 6. Domain and database architecture

`prisma/schema.prisma` defines the PostgreSQL datasource and Prisma Client generator. The schema contains the following model groups (model names below match Prisma):

| Domain | Models |
| --- | --- |
| Identity and student profile | `User`, `StudentProfile`, `Skill`, `StudentSkill` |
| Career analysis | `CareerRole`, `CareerAnalysis`, `CareerRecommendation`, `SkillGap` |
| Learning roadmap | `LearningRoadmap`, `RoadmapTask` |
| Resume | `Resume`, `ResumeAnalysis` |
| Assessment and aptitude | `Question`, `Assessment`, `AssessmentQuestion`, `AssessmentAttempt`, `AssessmentAnswer`, `AptitudeAttempt`, `SkillPerformance` |
| Interview | `InterviewQuestion`, `InterviewSession`, `InterviewAnswer`, `InterviewEvaluation`, `LegacyInterviewEvaluation` |
| Projects and readiness | `Project`, `ProjectRecommendation`, `ReadinessScore` |
| Mentor and notifications | `MentorConversation`, `MentorMessage`, `Notification` |
| GitHub evidence | `GitHubConnection`, `GitHubRepository`, `GitHubSkillEvidence` |
| LinkedIn evidence | `LinkedInProfile`, `LinkedInSkill`, `LinkedInExperience`, `LinkedInEducation` |
| Cross-module evidence and jobs | `ProfessionalEvidence`, `JobOpportunity`, `JobRecommendation`, `JobApplication`, `CareerAction` |

The profile is the ownership root for most student activity; child relations generally cascade on profile deletion. The schema also uses uniqueness constraints for identity links, one-to-one profile integrations, per-student skill/evidence rows, and per-student recommendations/applications. Arrays and JSON fields are used for structured evidence, actions, skills, and provider response data. Consult the schema for exact scalar types, relation behavior, constraints, and indexes.

There are 23 checked-in SQL migration directories plus the migration lock file in this worktree. Migrations are part of the deployed database contract and must be reviewed and applied only against the intended environment. This audit did not run migrations or alter database data; the deployed migration history is unknown. `prisma/seed.mjs` supplies reference career/skill data; `prisma/verify-seed.mjs` is a focused seed verification utility.

The Prisma singleton in `src/lib/prisma.ts` reuses the client during non-production hot reload and logs queries/warnings/errors in development, errors only otherwise. Database access is server-side; connection values are not client configuration.

## 7. External services and AI

| Provider | Current use | Configuration and limits |
| --- | --- | --- |
| Neon PostgreSQL | Application persistence | `DATABASE_URL`; Prisma. No live provider state is changed by this documentation task. |
| Neon Managed Auth | Credentials, sessions, and auth route handlers | `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`; URL must match the intended Neon branch/database. |
| Gemini | Mentor replies and interview answer evaluation | Optional server-only `GEMINI_API_KEY`; provider calls can fail or be unavailable. Career skill matching and readiness aggregation are rule-based, not generated by Gemini. |
| GitHub | Repository synchronization and skill evidence | User authorization workflow plus `GITHUB_TOKEN_ENCRYPTION_KEY` for stored token encryption. The key must remain stable while ciphertext exists. |
| LinkedIn | Profile import and profile evidence | Import flow and student-provided/available profile data; this is not evidence of a general LinkedIn API integration beyond the code path. |

The mentor builds context from saved student preparation data and recent conversation history, asks for a structured response, and validates action suggestions against supplied candidates. Interview evaluation requests structured JSON and validates score ranges, feedback, and improvement list bounds. API keys remain server-side. Provider behavior is not established by offline tests.

## 8. Environment configuration

`.env.example` is the configuration name inventory. Keep real values in a private local environment or deployment secret store; this document intentionally records names and purposes only.

| Variable | Requirement | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Required for app database use | Neon pooled PostgreSQL URL used by Prisma. |
| `NEON_AUTH_BASE_URL` | Required for auth | Neon Managed Auth base URL for the same intended branch. |
| `NEON_AUTH_COOKIE_SECRET` | Required for auth; at least 32 characters | Secret used by the server auth SDK to protect cookies. |
| `NEXT_PUBLIC_SITE_URL` | Required for account recovery links | Public app origin; this is intentionally public and must not contain credentials. |
| `GEMINI_API_KEY` | Optional until AI features are used | Server-side Gemini access for supported mentor/interview functions. |
| `GITHUB_TOKEN_ENCRYPTION_KEY` | Optional until stored GitHub tokens are used | Base64-encoded 32-byte key used to encrypt/decrypt GitHub tokens. Changing it can make existing ciphertext unreadable. |
| `DIRECT_URL` | Optional app config; required by some guarded database scripts | Direct connection used by guarded Neon audit/integration tooling. |
| `PLAYWRIGHT_AUTH_INTEGRATION`, `PLAYWRIGHT_DATABASE_INTEGRATION` | Optional test opt-in | Enables isolated integration paths; only use a dedicated approved test project. |
| `PLAYWRIGHT_TEST_BRANCH_ID`, `PLAYWRIGHT_TEST_DATABASE_URL`, `PLAYWRIGHT_TEST_DIRECT_URL`, `PLAYWRIGHT_TEST_NEON_AUTH_BASE_URL`, `PLAYWRIGHT_TEST_PASSWORD` | Test-only | Credentials and target identity for guarded integration scripts. Do not reuse production values. |
| `PLAYWRIGHT_BASE_URL`, `PLAYWRIGHT_CHANNEL`, `PLAYWRIGHT_EXTERNAL_SERVER`, `PLAYWRIGHT_AUTH_DIAGNOSTIC`, `PLAYWRIGHT_JSON_REPORT`, `PLAYWRIGHT_MAIN_NEON_AUDIT`, `E2E_BASE_URL` | Optional test/tool overrides | Test target, browser, reporting, diagnostic, or focused-script configuration. Their exact guard behavior is defined in test config and runner scripts. |
| `VERCEL_DEPLOYMENT_ID`, `NEXT_DEPLOYMENT_ID` | Optional deployment metadata | `next.config.mjs` uses either to set Next.js `deploymentId`. |

`.env`, `.env*.local`, and common build/test outputs are ignored by `.gitignore`. `.env.example` contains placeholders, not working credentials. Do not print local environment values in logs or documentation.

## 9. Local development and maintenance commands

Commands are taken from the current `package.json`; PowerShell is required by the test runner scripts on Windows.

| Command | Effect |
| --- | --- |
| `npm install` | Install dependencies; the `postinstall` script generates Prisma Client. |
| `npm run dev` | Run `next dev`. |
| `npm run lint` | Run ESLint over the configured repository files. |
| `npx tsc --noEmit` | Type-check without emitting JavaScript. |
| `npx prisma validate` | Validate the Prisma schema using configured environment variables; it does not connect to or migrate the database. |
| `npx prisma generate` | Generate the Prisma Client from the current schema. |
| `npm run build` | Generate Prisma Client and run `next build`. |
| `npm run start` | Serve the production build locally. |
| `npm run db:seed` | Run the Prisma seed script against the configured database. Review the target before use. |
| `npm test`, `npm run test:offline`, `npm run test:api`, `npm run test:e2e` | Invoke the guarded offline Playwright runner for its named suite. |
| `npm run test:ui` | Start Playwright UI mode. |
| `npm run db:integration:deploy`, `npm run test:integration`, `npm run test:integration:auth`, `npm run test:integration:auth-diagnostic`, `npm run db:integration:cleanup`, `npm run db:integration:recover-cleanup`, `npm run db:integration:diagnose-signup` | Invoke guarded Neon integration operations. Read `docs/NEON_SETUP.md` and `tests/run-neon-integration.ps1` before use; these are not generic production commands. |

Local setup: install dependencies, configure the required private environment values, run Prisma validation, verify the selected Neon branch and backup, deploy migrations only if the intended environment requires them, optionally seed reference data, and start the dev server. A schema validation or a local build does not verify live database/auth functionality.

## 10. Testing and CI

The repository includes Playwright offline/API/browser suites (`tests/api`, `tests/e2e`), local focused specifications (`tests/local`), and opt-in Neon database/auth integration coverage (`tests/db`, `tests/integration`). Root Playwright configs enforce loopback targets; integration configurations validate an expected isolated Neon target and refuse known production endpoint markers. `tests/run-offline.ps1` starts a local production server with dummy unreachable database/auth URLs and writes reports under ignored `test-results/`. Neon integration scripts load `.env.integration.local`, validate branch and endpoint identity, and perform post-run cleanup checks.

`.github/workflows/build.yml` is the build/quality workflow; `.github/workflows/neon-pr-branches.yml` handles Neon PR branch workflow configuration. Inspect those files for the exact triggers and job steps.

The repository has historical quality results in `TEST_SUMMARY.md`, `AUTH_E2E_RESULTS.md`, `docs/ENGINEERING_AUDIT.md`, and `docs/LANDING_HERO_VISUAL_QA.md`. Those records are dated and differ in scope. In particular, offline unauthenticated checks do not prove successful sign-in; integration results apply only to the recorded test target and run; browser visual evidence is retained under `docs/qa/landing-hero-visual-qa/`. No historical pass count in those files is a claim about this checkout's current verification.

The offline lifecycle/Playwright suite is not run as part of ordinary documentation cleanup unless separately authorized. Live Neon/Auth tests can write synthetic data and require a verified isolated target. Provider integration checks also require valid test credentials and explicit target review.

## 11. Security and privacy behavior

- Neon Auth is the credential/session provider. Server code validates the session and resolves an application profile; student data queries are expected to use the resolved server profile ID.
- The user-to-Neon identity link is based on provider identity; email-based linking requires provider-verified email. The client does not supply the authoritative student profile ID for these lookups.
- Prisma and provider credentials are server-side. Only the site URL is deliberately `NEXT_PUBLIC_*`.
- GitHub tokens are encrypted by `src/lib/github-token-crypto.ts` when the feature is configured. Key stability is required to preserve decryption.
- Resume uploads are authenticated, capped at 5 MiB, and accept PDF or DOCX according to the upload handler. Text is extracted server-side and persisted in the database; the application does not store the uploaded binary in a configured object store in that handler.
- The service worker bypasses API, Neon Auth, non-GET, cross-origin, and Authorization-header requests. It provides an offline navigation fallback and caches selected static brand/PWA assets; it does not make private dashboard data available offline.
- Handlers should be reviewed individually for validation, ownership checks, rate limits, and error behavior. This document does not assert unverified security controls.
- `docs/DEPENDENCY_SECURITY_AUDIT.md`, `docs/PRODUCTION_SECURITY_AUDIT.md`, and `docs/ENGINEERING_AUDIT.md` preserve security findings and owner follow-up. Findings are time-sensitive; recheck current provider and dependency state before release.

## 12. User interface and accessibility

The shared dashboard shell is composed from `src/app/dashboard/layout.tsx`, `src/components/dashboard/sidebar.tsx`, and the page components under `src/app/dashboard`. Reusable panels, buttons, gauges, score bars, labels, and motion-aware video live in `src/components/ui`. The app uses a dark navy/slate palette with cyan/blue accents defined in `tailwind.config.ts` and global CSS in `src/app/globals.css`.

Pages and interactive components use client components where browser state, form interaction, or effects are required; data access and authenticated API behavior live on the server. The implementation includes loading/error/empty states in feature flows, reduced-motion handling for video, semantic labels in selected visualizations, responsive layout breakpoints, and keyboard-operable controls where implemented. Verify a specific page's source before making claims about full WCAG conformance; no conformance certification is present.

## 13. Deployment

`next.config.mjs` contains development-origin and deployment ID configuration. Package scripts build with Next.js after generating Prisma Client. `.github/workflows/build.yml` is the CI source of truth for current checks. The repository includes a Neon PR branch workflow, but that file alone is not evidence of a production deployment pipeline. Configure database/auth/provider settings independently in each deployment environment and use the same Neon branch for app data and Auth.

Before any release, review the current Neon setup, migration history, backups, dependency audit, Auth configuration, SMTP/origin settings, GitHub encryption key continuity, and provider readiness. Historical documentation reports unresolved dependency/security and live-auth verification limits; refresh them against the actual release environment. No deployment action is part of this repository cleanup.

## 14. Current feature status

Status below means a corresponding route, handler, or domain implementation exists in the current tree; it does not mean every user flow was freshly tested or every external account is configured.

| Module | Implementation status | Representative files | Remaining verification/work |
| --- | --- | --- | --- |
| Public site and PWA | Implemented | `src/app/page.tsx`, `src/app/manifest.ts`, `public/sw.js` | Browser and install behavior varies by platform; QA records are historical. |
| Neon Auth and onboarding | Implemented with provider dependency | `src/lib/auth-server.ts`, `src/proxy.ts`, `src/app/api/auth/`, `src/app/onboarding/page.tsx` | Verify live provider configuration and authenticated lifecycle in a dedicated test environment. |
| Student profile and career analysis | Implemented | `src/app/api/profile/`, `src/app/api/career/`, `src/lib/skill-normalization.ts` | Depends on database/reference data and live auth. |
| Readiness, analytics, and action center | Implemented | `src/lib/readiness.ts`, `src/app/api/analytics/`, `src/lib/action-center.ts` | Heuristic measure; current data and history vary by student. |
| Roadmap and preparation overview | Implemented | `src/lib/placement-preparation.ts`, `src/app/api/roadmap/`, `src/app/api/placement-preparation/` | Depends on persisted profile and career analysis. |
| Resume upload and analysis | Implemented | `src/app/api/resume/`, `src/app/dashboard/resume/page.tsx` | Parser/provider path and retention requirements need deployment review. |
| Aptitude and interview practice | Implemented | `src/app/api/aptitude/`, `src/app/api/interview/`, `src/lib/gemini.ts` | Gemini-backed evaluation requires a valid key/provider response; offline suite does not prove live behavior. |
| Projects and portfolio | Implemented | `src/app/api/projects/`, `src/app/dashboard/projects/page.tsx`, `src/app/dashboard/portfolio/page.tsx` | Recommendation data and student evidence determine available content. |
| GitHub evidence | Implemented with external integration dependency | `src/app/api/github/`, `src/lib/github-client.ts`, `src/lib/github-token-crypto.ts` | Authorization, provider availability, and encryption key configuration are required. |
| LinkedIn evidence | Import and evidence workflows implemented | `src/app/api/linkedin/`, `src/app/dashboard/linkedin/page.tsx` | Import path and provider/data availability require environment-specific verification. |
| Job matching and application tracking | Implemented | `src/lib/jobs.ts`, `src/app/api/jobs/`, `src/app/api/applications/` | Requires available job/reference data; no placement prediction is implied. |
| Mentor | Implemented with optional Gemini dependency | `src/lib/mentor/`, `src/app/api/mentor/` | Requires Gemini and live end-to-end validation. |
| Notifications and settings | Implemented | `src/app/api/notifications/`, `src/app/dashboard/settings/page.tsx` | Delivery and browser install behavior depend on runtime/platform configuration. |

## 15. Known limits and technical debt

- Historical engineering documents record dependency advisories and Neon Auth test limitations. Their package versions and provider findings are time-sensitive and must be rechecked; this cleanup does not refresh audits or change dependencies.
- Successful offline API/browser tests do not demonstrate live sign-in, provider calls, or Neon persistence. Historical authenticated lifecycle runs are documented as incomplete/intermittent.
- Readiness depends on recorded data; missing dimensions reduce evidence coverage and the score is normalized over available dimensions. The score is a heuristic, not a placement probability.
- Resume text and metadata are stored in Prisma records. Confirm applicable retention/deletion requirements before processing real student information.
- `prisma/schema.prisma` contains legacy/compatibility entities; do not remove them without reviewing migrations and all runtime paths.
- `tsconfig.json` uses `strict: false`; no claim of strict TypeScript enforcement is made.
- Browser install support and service-worker caching vary across browsers; the PWA is not an offline-first authenticated app.

## 16. Future roadmap

No separate product roadmap is defined by the current active route tree. Historical phase reports describe future phases that may since have been implemented; treat them as archived planning only. The following ideas are not identified as implemented modules in the current source and should be treated as proposals only: a Company Preparation Hub, a Placement/Company Predictor, expanded digital career portfolio capabilities, and institutional analytics. These ideas require product and technical review before becoming commitments.

## 17. Glossary

| Term | Meaning in this repository |
| --- | --- |
| Student profile | CareerForge application record associated with a Neon Auth user and owner of most preparation data. |
| Career analysis | Saved deterministic comparison between a student's declared skills and a selected role's required skills. |
| Readiness | Weighted summary of available career, learning, practice, and professional evidence; not a placement probability. |
| Evidence | Stored signal from resume, project, assessment, interview, GitHub, LinkedIn, or another supported source. |
| Neon Auth | Managed external identity/session service used by this app. |
| Prisma migration | Checked-in SQL change to the PostgreSQL schema; deployment is an explicit environment operation. |
| Offline suite | Playwright checks run against a local server with deliberately unavailable dummy auth/database endpoints. |

## 18. Source references

- App routes and pages: `src/app/`
- Auth and session resolution: `src/proxy.ts`, `src/lib/auth.ts`, `src/lib/auth-server.ts`, `src/app/api/auth/`
- Prisma data model and migrations: `prisma/schema.prisma`, `prisma/migrations/`
- Readiness and aggregate weighting: `src/lib/readiness.ts`, `src/lib/readiness-calculation.ts`
- Career analysis and role data: `src/app/api/career/`, Prisma `CareerRole`/`RoleSkill` models, `src/lib/skill-normalization.ts`
- Placement overview and actions: `src/lib/placement-preparation.ts`, `src/lib/action-center.ts`, `src/app/api/placement-preparation/`, `src/app/api/action-center/`
- AI: `src/lib/gemini.ts`, `src/lib/mentor/`, `src/app/api/mentor/`
- Resume and integrations: `src/app/api/resume/`, `src/app/api/github/`, `src/app/api/linkedin/`, `src/lib/github-token-crypto.ts`
- UI/PWA: `src/components/`, `src/app/globals.css`, `src/app/manifest.ts`, `public/sw.js`
- Environment and scripts: `.env.example`, `package.json`, `tests/run-offline.ps1`, `tests/run-neon-integration.ps1`
- Setup, operations, and verification history: `docs/NEON_SETUP.md`, `docs/ENGINEERING_AUDIT.md`, `TEST_SUMMARY.md`, `AUTH_E2E_RESULTS.md`
