# CareerForge AI — The Placement Tutor

CareerForge AI is a student-focused placement preparation platform. It brings career planning, skill-gap analysis, interview and aptitude practice, resume feedback, and placement-readiness tracking into one dashboard. Students can use it to understand the skills expected for a target role, organize preparation work, and review evidence of progress over time.

The application is built with the Next.js App Router, React, TypeScript, Tailwind CSS, Prisma, Neon PostgreSQL, and Neon Managed Better Auth. Gemini-powered mentor and interview features are available when the server-side API key is configured. GitHub and LinkedIn features connect external professional evidence to the student's preparation profile.

> **Project status:** Feature availability in the code does not mean every production integration has been exercised. The repository's engineering and Neon setup notes document verification limits and release considerations. Review them before deploying.

## Contents

- [What the platform includes](#what-the-platform-includes)
- [Routes and pages](#routes-and-pages)
- [How data flows through the app](#how-data-flows-through-the-app)
- [Technology](#technology)
- [Requirements](#requirements)
- [Local setup](#local-setup)
- [Environment variables](#environment-variables)
- [Available commands](#available-commands)
- [Project structure](#project-structure)
- [Authentication and security](#authentication-and-security)
- [Integrations and feature limits](#integrations-and-feature-limits)
- [Progressive Web App](#progressive-web-app)
- [Documentation](#documentation)

## What the platform includes

### Career and skill planning

- Student profile and target-career selection.
- Career-role catalog backed by PostgreSQL reference data.
- Rule-based career matching that compares a student's saved skills with the selected role's required skills.
- Career analysis with matched and missing skills, saved for later use by the dashboard and preparation tools.
- Role-aware learning roadmaps with tasks, progress tracking, refresh, and resume-informed task updates.

### Placement preparation

- A consolidated placement-preparation workspace showing the selected career, latest analysis, readiness signals, roadmap progress, and next actions.
- Aptitude assessments, saved attempts and answers, per-skill performance, and weak-skill analysis.
- Mock interview sessions with answer evaluation and result views.
- Resume upload and analysis, including extracted content and detected or missing skills.
- Project recommendations and a Career Action Center for actionable preparation tasks.
- Job discovery, match scores, saved opportunities, and application tracking.

### Readiness, mentoring, and evidence

- Readiness analytics and history based on persisted career, skill, resume, assessment, interview, roadmap, project, GitHub, and LinkedIn evidence.
- An AI mentor that can use the student's saved preparation context when Gemini is configured.
- GitHub repository synchronization and skill evidence.
- LinkedIn profile import and professional profile evidence.
- Notifications, portfolio, profile optimization, and account settings.

Readiness is a preparation index derived from the available evidence; it is not a validated prediction of placement probability. Missing evidence should be treated as unmeasured or incomplete, not as proof of a student's ability.

## Routes and pages

### Public and account routes

| Route | Purpose |
| --- | --- |
| `/` | Landing page |
| `/about` | About CareerForge AI |
| `/features` | Feature overview |
| `/how-it-works` | Product workflow |
| `/research` | Research and methodology information |
| `/faq` | Frequently asked questions |
| `/contact` | Contact page |
| `/login` | Sign in |
| `/register` | Create an account |
| `/forgot-password` | Start account recovery |
| `/reset-password` | Set a new password from a recovery flow |
| `/onboarding` | Complete initial student setup |

### Student dashboard routes

| Route | Purpose |
| --- | --- |
| `/dashboard` | Dashboard overview |
| `/dashboard/placement-preparation` | Consolidated preparation status and priorities |
| `/dashboard/career` | Career roles and career analysis |
| `/dashboard/skills` | Student skills and skill evidence |
| `/dashboard/roadmap` | Learning roadmap and task progress |
| `/dashboard/resume` | Resume upload and analysis |
| `/dashboard/aptitude` | Aptitude assessments and results |
| `/dashboard/projects` | Project recommendations |
| `/dashboard/interview` | Mock interview sessions and results |
| `/dashboard/analytics` | Readiness metrics and history |
| `/dashboard/mentor` | AI mentor conversations |
| `/dashboard/portfolio` | Portfolio view |
| `/dashboard/profile` | Student profile and target career |
| `/dashboard/profile-optimization` | Professional profile improvement guidance |
| `/dashboard/settings` | Account settings and PWA installation guidance |
| `/dashboard/jobs` | Job opportunities and recommendations |
| `/dashboard/placement-tracking` | Placement activity tracking |
| `/dashboard/action-center` | Prioritized preparation actions |
| `/dashboard/github` | GitHub connection and repository evidence |
| `/dashboard/linkedin` | LinkedIn profile import and evidence |
| `/dashboard/notifications` | Student notifications |

API routes live under `src/app/api`. They support the dashboard's profile, career analysis, readiness, roadmap, resume, aptitude, interview, mentor, project, job, application, action-center, notification, GitHub, and LinkedIn workflows. APIs that return student data require an authenticated session and resolve the student on the server.

## How data flows through the app

The app stores student profiles and learning evidence in Neon PostgreSQL through Prisma. Authentication and session management are provided by Neon Managed Better Auth. Neon Auth owns credentials and sessions; the application's `User` and related Prisma records hold CareerForge profile data and link to the Neon Auth identity.

Preparation modules use saved records as inputs to other modules. For example, profile skills and career analysis inform job matching and readiness; aptitude and interview attempts contribute skill and readiness signals; and resume, roadmap, project, GitHub, and LinkedIn evidence can inform suggested actions. The readiness calculation and role matching logic live in server-side library modules under `src/lib`.

Career-role matching is deterministic and rule-based. Gemini is used for supported mentor and interview evaluation experiences when `GEMINI_API_KEY` is set. Optional integrations do not replace the need to configure and verify their provider credentials.

## Technology

- **Web application:** Next.js 16 App Router, React 19, TypeScript
- **Styling and UI:** Tailwind CSS, shared components in `src/components/ui`, Lucide icons
- **Data:** Neon PostgreSQL, Prisma ORM
- **Authentication:** Neon Managed Better Auth
- **AI:** Gemini API for supported mentor and interview features
- **Professional integrations:** GitHub API and LinkedIn profile import workflows
- **Resume processing:** PDF and DOCX text extraction on the server using `pdf-parse` and `mammoth`
- **Charts:** Recharts
- **Verification:** ESLint, TypeScript, Prisma validation, and Playwright offline/API/browser suites

## Requirements

- Node.js and npm versions compatible with the packages in `package.json` and `package-lock.json`.
- A Neon PostgreSQL project and branch for local application data.
- Neon Managed Better Auth enabled for that same branch.
- PowerShell for the repository's `test:*` and Neon integration runner scripts.
- Optional provider configuration for Gemini, GitHub, and LinkedIn.

## Local setup

1. Clone the repository and install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and fill in the required database and authentication settings. See [Environment variables](#environment-variables) and the [Neon setup guide](docs/NEON_SETUP.md).

3. Validate the Prisma schema:

   ```bash
   npx prisma validate
   ```

4. Check the target Neon branch and confirm a recoverable backup before applying migrations to a database with existing data. Apply the checked-in migrations:

   ```bash
   npx prisma migrate deploy
   ```

5. Seed the reference career and skill data:

   ```bash
   npm run db:seed
   ```

6. Start the development server:

   ```bash
   npm run dev
   ```

Open [http://localhost:3000](http://localhost:3000). Register through the configured Neon Auth flow, complete onboarding, and then use the dashboard.

Do not point integration or cleanup scripts at production. The Neon setup guide describes the isolated environment expectations and the current limitations of previously configured integration targets.

## Environment variables

Copy `.env.example` to `.env`. Keep secrets server-side and do not commit real credentials.

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Neon pooled PostgreSQL connection used by the application and Prisma. |
| `NEON_AUTH_BASE_URL` | Yes | Neon Managed Auth URL for the same branch as `DATABASE_URL`. |
| `NEON_AUTH_COOKIE_SECRET` | Yes | Unique random secret for auth cookies; use at least 32 characters. |
| `NEXT_PUBLIC_SITE_URL` | Yes | Application origin used to build account recovery links, for example `http://localhost:3000`. |
| `GEMINI_API_KEY` | Optional | Server-side Gemini key for supported AI mentor and interview features. |
| `GITHUB_TOKEN_ENCRYPTION_KEY` | Optional until GitHub sync is used | Base64-encoded 32-byte key for encrypting stored GitHub tokens. Keep it stable while encrypted tokens exist. |
| `DIRECT_URL` | Optional | Direct database connection for guarded audit/integration scripts; not required by the application schema. |

`.env.example` also documents opt-in Playwright and isolated Neon integration variables. Configure those only for a dedicated test project and follow [docs/NEON_SETUP.md](docs/NEON_SETUP.md). Resume upload currently accepts PDF and DOCX files up to 5 MB, extracts their text on the server, and saves the extracted text and file metadata in the database.

Never place database URLs, provider keys, cookie secrets, or encryption keys in `NEXT_PUBLIC_*` variables.

## Available commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start the local Next.js development server. |
| `npm run build` | Generate Prisma Client and create a production build. |
| `npm run start` | Serve the production build locally. |
| `npm run lint` | Run ESLint across the repository. |
| `npx tsc --noEmit` | Check TypeScript without emitting files. |
| `npx prisma validate` | Validate the Prisma schema. |
| `npm run db:seed` | Seed reference data used by career and skill features. |
| `npm test` / `npm run test:offline` | Run the offline test suite. |
| `npm run test:api` | Run offline API tests. |
| `npm run test:e2e` | Run offline end-to-end browser tests. |
| `npm run test:ui` | Open the Playwright test UI. |
| `npm run db:integration:deploy` | Deploy migrations using the guarded Neon integration runner. |
| `npm run test:integration` | Run the guarded Neon integration suite. |
| `npm run test:integration:auth` | Run guarded Neon Auth integration checks. |
| `npm run db:integration:cleanup` | Clean up integration data using the guarded runner. |

Integration and cleanup commands require a dedicated isolated Neon test target. Read the runner documentation and inspect the target before running them; do not use production credentials.

## Project structure

```text
src/
  app/                 App Router pages, layouts, and API route handlers
  components/          Shared application, dashboard, auth, and feature UI
  lib/                 Data access, scoring, integrations, and domain logic
prisma/
  schema.prisma         Database models and relations
  migrations/           Checked-in database migrations
  seed.mjs              Reference data seed script
public/                 Static assets, PWA icons, service worker, offline page
docs/                   Setup, engineering, UX, and implementation notes
tests/                  Offline/API/E2E and guarded integration suites
scripts/                Focused verification and maintenance scripts
```

## Authentication and security

- Neon Managed Better Auth handles registration, sign-in, sessions, supported OAuth, and account recovery.
- Server-side route handlers resolve the authenticated student before reading or changing private data.
- Prisma connects to Neon using `DATABASE_URL`; the browser does not receive the database connection string.
- GitHub access tokens are encrypted with `GITHUB_TOKEN_ENCRYPTION_KEY` when that integration is enabled.
- The service worker does not cache authenticated pages, private API responses, or student documents.
- Use custom SMTP for production account email flows and configure trusted application origins in Neon Auth.

Review [docs/NEON_SETUP.md](docs/NEON_SETUP.md) for branch/auth configuration and migration precautions. Review [docs/ENGINEERING_AUDIT.md](docs/ENGINEERING_AUDIT.md) for the latest recorded audit scope, verification results, and dependency-security findings. Those findings are time-sensitive and should be rechecked against current dependency and provider releases before a production deployment.

## Integrations and feature limits

- **Gemini:** Mentor replies and interview evaluation depend on `GEMINI_API_KEY` and provider availability. Without it, AI-backed behavior may be unavailable.
- **GitHub:** Repository synchronization requires the relevant GitHub authorization flow and a stable encryption key for stored tokens.
- **LinkedIn:** Import and evidence features depend on the configured import flow and the data the student provides.
- **Resume processing:** Upload accepts PDF and DOCX files, extracts text on the server, and stores extracted text and metadata in the database. Review applicable data-retention requirements before using real student documents.
- **Neon:** Local/offline tests do not prove that live auth, database persistence, or migrations work against a deployed Neon branch.

Treat connected-provider and deployment behavior as unverified until exercised with the actual non-production credentials and environment.

## Progressive Web App

CareerForge AI includes a web manifest, install guidance, application icons, an offline navigation fallback, and a service worker. The worker caches selected static assets and the offline page. It does not make private dashboard data or API workflows available offline. Install prompts and installation steps vary by browser and operating system.

See [docs/PWA_IMPLEMENTATION_AUDIT.md](docs/PWA_IMPLEMENTATION_AUDIT.md) for implementation details and browser-specific limitations.

## Documentation

- [Neon setup and authentication](docs/NEON_SETUP.md)
- [Engineering audit and verification notes](docs/ENGINEERING_AUDIT.md)
- [PWA implementation audit](docs/PWA_IMPLEMENTATION_AUDIT.md)
- [UI/UX audit](docs/UI_UX_AUDIT.md)
- [Landing hero visual QA](docs/LANDING_HERO_VISUAL_QA.md)
- [Browser testing guide](BROWSER_TESTING_GUIDE.md)
- [Test summary](TEST_SUMMARY.md)
