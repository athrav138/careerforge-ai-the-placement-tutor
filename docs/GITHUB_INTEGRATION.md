# GitHub Integration & Developer Portfolio Intelligence

> **Historical implementation record — retired from the current application (2026-12-17).** The current checkout has no GitHub connection, synchronization, portfolio-scoring, or student-facing module. The architecture and endpoint names below describe the former implementation and are retained for historical context only. Do not use this page as setup instructions or configure its environment variables. Legacy schema and migration history remain untouched pending a separately reviewed database-cleanup plan.

## Overview
The former implementation integrated with GitHub via **GitHub App OAuth 2.0** to synchronize public repositories, extract languages/frameworks/technologies, analyze README and project quality, and record supporting skill evidence.

## Former GitHub App architecture
The former implementation used a GitHub App for **public repository analysis only**:
- Repository discovery and synchronization are restricted to public repositories; private or inaccessible records are quarantined.
- The authorization request uses only `offline_access` to obtain expiring user tokens and refresh tokens. This parameter does not grant repository permissions.
- The historical design relied on public-resource read access and did not use private-repository permissions.
- User tokens are refreshed automatically when they expire.
- The former implementation distinguished legacy OAuth connections from its later public-only model.

## Former OAuth & token handling
- **State & CSRF Protection:** `src/lib/github-oauth-state.ts` binds signed OAuth state to an `HttpOnly` cookie with expiration and tamper checks.
- **Profile-bound Attempts:** `src/lib/github-oauth.ts` stores one-time OAuth attempts in `GitHubOAuthAttempt` to prevent replay attacks.
- **Token Encryption at Rest:** `src/lib/github-token-crypto.ts` encrypts/decrypts GitHub access tokens using `GITHUB_TOKEN_ENCRYPTION_KEY` before storing in `GitHubConnection.accessToken` and `refreshToken`. Tokens are never returned to the browser.
- **Expiring Tokens & Refresh:** GitHub App user tokens expire after 8 hours. Refresh tokens expire after 6 months. `src/lib/github-sync.ts` automatically rotates tokens when needed.
- **Disconnect & Revocation:** `POST /api/github/disconnect` performs best-effort token revocation at GitHub (`revokeAccessToken`), clears the stored credentials, and marks the connection inactive. Repository history, skill evidence, and featured selections are retained as historical records and excluded from active scoring until reconnect.

## Retired environment variable names

These names were used by the former integration and are not read by the current application. Do not add them to a deployment environment for this checkout.

- `GITHUB_APP_CLIENT_ID` (formerly required for GitHub App OAuth)
- `GITHUB_APP_CLIENT_SECRET` (formerly required for GitHub App OAuth)
- `GITHUB_TOKEN_ENCRYPTION_KEY` (formerly used for token encryption at rest)
- `GITHUB_OAUTH_REDIRECT_URI` (formerly used to override the callback URL)

## Historical API surface (removed from current application)
- `GET /api/github/connect` — Initiates GitHub App OAuth authorization with `offline_access` scope.
- `GET /api/github/callback` — Validates state, exchanges code, encrypts expiring tokens, and stores `GitHubConnection` with `authMode: GITHUB_APP_PUBLIC`.
- `GET /api/github/status` — Returns connection status, authorization model, and quarantine information.
- `POST /api/github/sync` — Synchronizes public repositories only, README analysis (`github-readme.ts`), project quality scores (`github-project-score.ts`), and skill evidence with provenance (`github-sync.ts`).
- `GET /api/github/profile` — Returns profile snapshot, organizations, and metrics (public repositories only).
- `GET /api/github/repositories` — Paginated repository list with filters (visibility, language, forked, archived).
- `GET /api/github/repositories/[id]` — Repository detail with live data (README, commits, contributors, releases).
- `GET /api/github/skills` — Skill evidence with provenance (evidenceTypes, evidenceDetails, verificationStatus).
- `GET /api/github/activity` — Activity analytics by time window.
- `GET /api/github/analytics` — Portfolio quality, language distribution, and career relevance.
- `GET/POST /api/github/featured` — Featured repository management.
- `POST /api/github/disconnect` — Revokes token (best-effort), clears stored credentials, and marks the connection inactive while retaining historical repository, skill-evidence, and featured-selection records.

## Historical schema models retained for compatibility
- `GitHubConnection` — Stores encrypted access/refresh tokens, expiration timestamps, `githubUserId`, and `authMode` (LEGACY_OAUTH or GITHUB_APP_PUBLIC).
- `GitHubOAuthAttempt` — One-time state-to-profile binding for CSRF protection.
- `GitHubRepository` — Repository metadata with `isAccessible` flag for quarantine, `readmeTechnologies`, and `manifestTechnologies` for evidence provenance.
- `GitHubSkillEvidence` — Skill evidence with `evidenceTypes` (LANGUAGE_STATISTICS, TOPIC, README, DEPENDENCY_MANIFEST), `evidenceDetails` (per-repository provenance), and `verificationStatus` (UNVERIFIED — GitHub evidence is supporting evidence, not assessment-verified).

## Historical migration record (do not replay)
- Migration `20261214120000_github_app_public_auth` added GitHub App auth columns, an OAuth attempt table, and evidence provenance fields.
- The former implementation marked legacy OAuth connections with `authMode: LEGACY_OAUTH`.

## Historical test record

The original OAuth, repository-sync, token, and route-specific specs have been removed with the application module. The historical pass counts below describe runs from the former implementation and are not results for the current checkout.
- GitHub and migration-safety tests: 44/44 in the original recorded run.
- Offline suite: 28/28 in the original recorded run.
- Full local suite: 353/353 in the original recorded run.

## Historical deployment note

The prior record states that migration `20261214120000_github_app_public_auth` was applied in production and an isolated integration target. This note documents the past state only; do not rerun or alter migrations as part of the application retirement.
