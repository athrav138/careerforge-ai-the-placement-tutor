# External Integration Retirement and Compatibility Audit

**Reviewed:** 2026-12-17  
**Scope:** Current checkout at the time of review. Historical migrations and separate worktrees were inspected but not changed.

## Current product

The current application does not provide GitHub or LinkedIn connection, import, synchronization, profile optimization, career recommendation, readiness scoring, resume scoring, or student-facing modules. Supported student evidence comes from profile information, student-entered skills and projects, resumes, assessments, and learning activity. The current Profile & Placement Readiness workspace presents profile quality and placement readiness as distinct measurements. The readiness history route and services remain available but are not a separate main-navigation module.

## Environment configuration

Repository source search found no active reads of the retired integration-only environment variables. These names were removed from the root `.env.example`:

- `GITHUB_APP_CLIENT_ID`
- `GITHUB_APP_CLIENT_SECRET`
- `GITHUB_TOKEN_ENCRYPTION_KEY`
- `GITHUB_OAUTH_REDIRECT_URI`
- `LINKEDIN_CLIENT_ID`
- `LINKEDIN_CLIENT_SECRET`
- `LINKEDIN_REDIRECT_URI`

The OAuth redirect and LinkedIn names were commented examples. Shared database, Neon Auth, Gemini, storage, worker, Playwright, and deployment configuration was preserved. Local `.env`, `.env.local`, and `.env.integration.local` files were not modified or printed. The current `.env.local` contains GitHub-only names that are unused by this checkout. Their values were left untouched; retain the encryption key securely until a separately authorized review decides whether legacy encrypted database records need access or disposition.

The nested `.worktrees/next-16.4.6` checkout is a separate worktree at commit `430e435` and still contains the previous GitHub token-crypto implementation. Its `.env.example` was therefore left unchanged; that variable remains relevant to that separate checkout, not the active repository root.

## References intentionally retained

| Reference | Classification | Reason retained |
| --- | --- | --- |
| GitHub and LinkedIn Prisma models, enums, and SQL migrations | Historical database schema | No Prisma schema edits or migration were authorized. A separate compatibility and data-retention review must precede schema cleanup. |
| `GITHUB` / `LINKEDIN` professional-evidence source values | Database compatibility | The evidence loader filters these legacy records from current results. Career-role recommendations skip old records with these source types. |
| `GITHUB_EVIDENCE_SYNCED` roadmap outbox event and `VERIFIED_LINKEDIN` roadmap status value | Historical event/status compatibility | These values may exist in persisted records; no outbox or roadmap migration was part of this audit. |
| Integration and migration-safety specs under `tests/local`, `tests/db`, and `tests/integration` | Historical schema/migration verification | They validate legacy model and migration behavior and are not current student-facing integration acceptance tests. |
| `docs/GITHUB_INTEGRATION.md`, `docs/LINKEDIN_INTEGRATION.md` | Historical implementation records | Their active setup instructions were removed; archive notices explain they no longer describe current modules. |
| `docs/linkedin-api-readiness.md`, `docs/linkedin-import-phase2-migration.md` | Historical readiness and migration proposals | Their portal checks and proposed migration state predate retirement; archive notices direct readers to current status and checked-in migration history. |
| `docs/COMPLETE_APPLICATION_AUDIT.md`, `docs/MODULE_FUNCTIONALITY_AUDIT.md`, `docs/MODULE_INTEGRATION_AUDIT.md`, `docs/MASTER_MODULE_ACCEPTANCE_MATRIX.md` | Dated application snapshots | Original route inventory, tests, and module statuses are preserved with superseding notes. |
| `docs/CAREERFORGE_AI_FINAL_PRODUCTION_READINESS_REPORT.md` | Dated release decision | The pre-retirement Phase 1K status is preserved with a current status note; it is not current release acceptance. |
| `CREDENTIAL_REMEDIATION.md`, `TEST_SUMMARY.md`, `docs/PRODUCTION_READINESS_AUDIT.md` | Historical owner/security/test records with current addenda | Integration-specific setup/checks are marked obsolete; backup, authentication, database, and deployment history remains intact. |
| Other dated phase, migration, and production reports under `docs/` | Historical implementation or deployment records | Their point-in-time integration references are not current application configuration. Preserve them unless a separate history-retention review authorizes changes. |
| GitHub Actions workflows, GitHub repository URLs in generic student-provided links, and generic resume URL extraction | Unrelated platform or user-provided content | These do not connect a GitHub account or supply integration evidence to the application. |

No production database, Prisma schema, migration, authentication configuration, deployment, or push was changed for this audit.

## Verification evidence

- The root `.env.example` contains no GitHub or LinkedIn configuration names; the remaining names were checked against source references.
- `npx tsc --noEmit --pretty false`, `npm run lint`, `npm run test:local` (322/322), `npm run test:offline` (26/26), and `npx prisma validate` passed in the current work session.
- `npm run build` passed after Prisma Client generation and the Next.js webpack production build. The build emits the known dynamic-dependency warnings from `src/lib/resume-extraction.ts`.
