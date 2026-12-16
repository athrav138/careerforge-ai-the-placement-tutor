# GitHub Integration & Developer Portfolio Intelligence

## Overview
CareerForge AI integrates with GitHub via **GitHub App OAuth 2.0** to synchronize public repositories, extract languages/frameworks/technologies, analyze README & project quality, and record **supporting skill evidence** (distinct from assessment-verified proficiency).

## GitHub App Architecture
CareerForge uses a GitHub App for **public repository analysis only**:
- Repository discovery and synchronization are restricted to public repositories; private or inaccessible records are quarantined.
- The authorization request uses only `offline_access` to obtain expiring user tokens and refresh tokens. This parameter does not grant repository permissions.
- GitHub Apps can read public resources on behalf of an authorized user without configured repository permissions. Do not add private-repository permissions for the default integration.
- User tokens are refreshed automatically when they expire.
- Existing legacy OAuth connections (with broader scopes) require reconnection.

## OAuth & Token Security
- **State & CSRF Protection:** `src/lib/github-oauth-state.ts` binds signed OAuth state to an `HttpOnly` cookie with expiration and tamper checks.
- **Profile-bound Attempts:** `src/lib/github-oauth.ts` stores one-time OAuth attempts in `GitHubOAuthAttempt` to prevent replay attacks.
- **Token Encryption at Rest:** `src/lib/github-token-crypto.ts` encrypts/decrypts GitHub access tokens using `GITHUB_TOKEN_ENCRYPTION_KEY` before storing in `GitHubConnection.accessToken` and `refreshToken`. Tokens are never returned to the browser.
- **Expiring Tokens & Refresh:** GitHub App user tokens expire after 8 hours. Refresh tokens expire after 6 months. `src/lib/github-sync.ts` automatically rotates tokens when needed.
- **Disconnect & Revocation:** `POST /api/github/disconnect` performs best-effort token revocation at GitHub (`revokeAccessToken`) and idempotently deletes `GitHubConnection` and cascading derived records.

## Environment Variables
- `GITHUB_APP_CLIENT_ID` (required for GitHub App OAuth)
- `GITHUB_APP_CLIENT_SECRET` (required for GitHub App OAuth)
- `GITHUB_TOKEN_ENCRYPTION_KEY` (required for token encryption at rest; provide a base64-encoded 32-byte key)
- `GITHUB_OAUTH_REDIRECT_URI` (optional, defaults to `{origin}/api/github/callback`)

## API Endpoints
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
- `POST /api/github/disconnect` — Revokes token (best-effort) and removes `GitHubConnection` and derived data.

## Database Schema
- `GitHubConnection` — Stores encrypted access/refresh tokens, expiration timestamps, `githubUserId`, and `authMode` (LEGACY_OAUTH or GITHUB_APP_PUBLIC).
- `GitHubOAuthAttempt` — One-time state-to-profile binding for CSRF protection.
- `GitHubRepository` — Repository metadata with `isAccessible` flag for quarantine, `readmeTechnologies`, and `manifestTechnologies` for evidence provenance.
- `GitHubSkillEvidence` — Skill evidence with `evidenceTypes` (LANGUAGE_STATISTICS, TOPIC, README, DEPENDENCY_MANIFEST), `evidenceDetails` (per-repository provenance), and `verificationStatus` (UNVERIFIED — GitHub evidence is supporting evidence, not assessment-verified).

## Migration
- Migration `20261214120000_github_app_public_auth` adds GitHub App auth columns, OAuth attempt table, and evidence provenance fields.
- Legacy OAuth connections are marked with `authMode: LEGACY_OAUTH` and require reconnection to use the new public-only model.

## Testing
- GitHub and migration-safety tests: `npx playwright test --config=playwright.local-unit.config.ts tests/local/github-security.spec.ts tests/local/github-portfolio.spec.ts tests/local/github-token-crypto.spec.ts tests/local/github-skills-api.spec.ts tests/local/migration-safety.spec.ts` (44/44 passing in the current local run).
- Offline suite: `npm run test:offline` (28/28 passing in the current local run).
- Full local test suite: `npm run test:local` (353/353 passing in the current local run).

## Production Configuration Prerequisites
1. Create a GitHub App at https://github.com/settings/apps
2. Set Homepage URL to your deployed application URL
3. Set Authorization callback URL to `{origin}/api/github/callback`
4. Enable Device flow (optional)
5. Do not grant private repository permissions for the default public-only integration. Public-resource read access is implicit for a GitHub App user token; `offline_access` requests refreshable tokens and does not grant resource access.
6. Copy Client ID and Client Secret to environment variables
7. Generate exactly 32 random bytes and base64-encode them for `GITHUB_TOKEN_ENCRYPTION_KEY`.
8. Keep migration `20261214120000_github_app_public_auth` unapplied until a separately authorized release. Before that release, validate it on an isolated database and run the documented migration preflight.
9. Users with legacy OAuth connections must disconnect and reconnect
