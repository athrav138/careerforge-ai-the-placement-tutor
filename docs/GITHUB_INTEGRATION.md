# GitHub Portfolio Intelligence — Integration Guide

## Overview

`/dashboard/github` connects a student's GitHub account via OAuth, synchronizes
their profile and **all** accessible repositories, and powers portfolio
analytics, featured-project curation, and CareerForge skill/readiness evidence.

## OAuth setup (required for Connect)

1. Create an OAuth App at <https://github.com/settings/developers>.
2. Set the **Authorization callback URL** to
   `https://<your-domain>/api/github/callback` (must match `GITHUB_OAUTH_REDIRECT_URI` if set).
3. Configure env vars (never commit values):

   | Variable | Purpose |
   |---|---|
   | `GITHUB_CLIENT_ID` | OAuth App client id |
   | `GITHUB_CLIENT_SECRET` | OAuth App client secret |
   | `GITHUB_OAUTH_REDIRECT_URI` | Optional; defaults to `<origin>/api/github/callback` |
   | `GITHUB_TOKEN_ENCRYPTION_KEY` | base64 32-byte key; encrypts stored tokens at rest (AES-256-GCM) |

4. Requested scopes: `read:user repo`. `repo` is required to list private,
   collaborator, and organization repositories via `/user/repos?visibility=all`.
   The UI discloses this before redirect. Revoke anytime via GitHub → Settings →
   Applications → CareerForge.

If `GITHUB_CLIENT_ID`/`GITHUB_CLIENT_SECRET` are absent, `/api/github/connect`
returns `503 OAUTH_NOT_CONFIGURED` and the dashboard shows a configuration
notice instead of a connect button.

## Connection flow

- `GET /api/github/connect` — session check → signed httpOnly state cookie →
  302 to `github.com/login/oauth/authorize`.
- `GET /api/github/callback` — verifies state (HMAC + 10-minute expiry),
  exchanges `code` server-side, stores the AES-256-GCM-encrypted token on
  `GitHubConnection`, redirects to `/dashboard/github?connected=1`.
- The dashboard then calls `POST /api/github/sync`, which decrypts the token
  server-side and runs synchronization. Tokens are never returned by any API,
  never logged, and never included in exports.

`POST /api/github/sync` also still accepts the legacy `{ accessToken, username }`
body for token-based connects.

## API endpoints

| Endpoint | Responsibility |
|---|---|
| `GET /api/github/status` | Connection + sync status, feature-capability flags |
| `GET /api/github/connect` | Begin OAuth (redirect) |
| `GET /api/github/callback` | Complete OAuth |
| `POST /api/github/sync` | Resync from stored token (or legacy token body) |
| `POST /api/github/disconnect` | Best-effort GitHub token revocation + delete connection (cascades) |
| `GET /api/github/profile` | Profile snapshot, organizations, metrics, skills |
| `GET /api/github/repositories` | Paginated/filtered/sorted synced repo list (`page`, `pageSize`, `q`, `visibility`, `sort`, `language`, `topic`, `forked`, `archived`) |
| `GET /api/github/repositories/[id]` | Repo detail + live README/commits/contributors/releases + transparent quality evaluation |
| `GET /api/github/featured` | Manual featured list + auto-recommendations with reasons |
| `PATCH /api/github/featured` | `pin` / `unpin` / `primary` / `update` / `reorder` |
| `GET /api/github/analytics` | Language byte composition, repo stats, quality, career relevance |
| `GET /api/github/activity` | Push-timestamp activity windows (no fabricated streaks) |
| `GET /api/github/skills` | Skill evidence grouped by confidence + career alignment |

All endpoints resolve the student from the Neon Auth session — client-supplied
IDs are never trusted for ownership.

## Synchronization

- `src/lib/github-sync.ts` fetches `/user`, `/user/orgs`, and **all** pages of
  `/user/repos?visibility=all&affiliation=owner,collaborator,organization_member`.
- Repositories are **upserted** on `(connectionId, repositoryId)`; rows are only
  deleted after a *complete* listing, and featured rows are always preserved.
- Enrichment (languages + README) is bounded: 40 repos per sync, concurrency 4,
  non-forks/recent pushes first, 7-day freshness. Remaining repos enrich on the
  next sync → status `PARTIAL`.
- Rate limits: `Retry-After`/`X-RateLimit-Reset` honored with bounded retries;
  exhaustion marks sync `PARTIAL`/`AUTH_ERROR` without deleting data.
- Revoked/expired tokens surface as `AUTH_ERROR` → UI prompts reconnect.

## Database

Existing tables (`GitHubConnection`, `GitHubRepository`, `GitHubSkillEvidence`)
are reused. Migration `20261210120000_github_portfolio_intelligence` adds:

- `GitHubConnection`: `profileSnapshot` (JSONB), `syncStatus`, `syncError`,
  `syncStartedAt`, `totalRepositories`.
- `GitHubRepository`: `licenseName`, `isFork`, `isArchived`, `watchers`,
  `openIssues`, `defaultBranch`, `ownerLogin`, `homepageUrl`, `readmeUrl`,
  `diskUsage`, `enrichedAt`; unique `(connectionId, repositoryId)`.
- New `GitHubFeaturedRepository` (pin/primary/category/note/position).

**Production status:** the migration is checked in but **not applied** to
production. `src/lib/github-schema.ts` probes capabilities per process; without
the migration the module degrades gracefully — sync stores the legacy column
set, featured endpoints return `503 FEATURE_UNAVAILABLE`, and extended filters
are hidden. Apply via the normal authorized migration process only.

## Placement readiness

GitHub feeds the existing shared readiness calculation only: connection +
repository/README/skill-evidence counts through `calculateGitHubReadiness`
(7% weight, unchanged). No duplicate formula exists.

## Known limitations

- Commit-level activity requires per-repo detail views (bounded live calls).
- Contribution graphs/streaks are not fetched — activity uses push timestamps.
- Private-repo fields appear only with the `repo` OAuth scope.
- Background/scheduled sync does not exist; sync is user-initiated.

## Testing

- `npm run test:local` — includes `tests/local/github-portfolio.spec.ts`
  (README analysis, project scoring) and `github-token-crypto.spec.ts`.
- Manual checklist: connect a real GitHub account → verify profile fields,
  sync >100-repo pagination (if applicable), filters/search/sort, repo detail
  live data, pin/unpin/primary (post-migration), disconnect revocation.
