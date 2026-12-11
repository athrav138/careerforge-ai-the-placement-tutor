# Batched Content Review — Phase 4G

## Current inventory and cumulative counts

Baseline at Phase 4G start: 227 changed/untracked paths (26 tracked modifications and 201 untracked), no staged paths. After adding reports 37–41, the refreshed register contains 232 paths (26 modified tracked and 206 untracked), no staged files. See [`24_FILE_REVIEW_REGISTER.csv`](24_FILE_REVIEW_REGISTER.csv).

| Count | Result |
|---|---:|
| Total paths after this phase's five reports | 232 |
| Fully reviewed current-inventory paths | 3 |
| Partially reviewed current-inventory paths | 2 |
| Awaiting review | 227 |
| Requiring further review/publication hold | 229 |
| Confirmed security findings in current candidate | 0 assessed for publication (candidate not defined); local ignored credentials remain confirmed present separately |

## Batch 1 — authentication, env template, and app configuration (8 files inspected)

| Path | Git status | Category / content and references | Security/completeness | Disposition / evidence |
|---|---|---|---|---|
| `src/lib/auth.ts` | Modified | Client Neon Auth initialization, `getSession` fetch, sign-out; references `/api/auth/me` and `@neon/auth/next`. | No embedded credential. Static content complete; runtime not checked. | `OWNER_REVIEW` for publication; source content reviewed, auth contract tests not rerun. |
| `src/lib/auth-server.ts` | Modified | Server Neon Auth config, cookie secret read from env, identity/profile linking and session user lookup; referenced by auth route and many protected endpoints. | No embedded value; existing profile linkage and non-fatal sync need runtime review. | `OWNER_REVIEW`; complete source read, runtime blocked. |
| `src/app/api/auth/[...path]/route.ts` | Modified | Exports GET/POST/PUT/PATCH/DELETE delegating to Neon Auth handler. | No secret. Static route read; provider behavior unverified. | `OWNER_REVIEW`; complete source read, no runtime evidence. |
| `.env.example` | Tracked unchanged | Template for app/test variable names with explicit example/placeholder values; used as local setup documentation. | No live credential identified in this template review. | `PRESERVE_LOCALLY` pending whole-project publication review; template content read. |
| `.gitignore` | Tracked unchanged | Ignores env files, build/test outputs, `.neon`; protects local credential files. | No credential. Rules are relevant and present. | `COMMIT` only if part of a reviewed candidate; file content reviewed. |
| `package.json` | Modified | App scripts and dependencies; includes `@neon/auth` and `better-call`; referenced by npm. | No secret. Dependency tree integrity not rechecked in this phase. | `OWNER_REVIEW`; content read; validation not rerun. |
| `next.config.mjs` | Modified | Deployment ID, server external packages, output tracing for export/project catalog. | No secret. Deployment behavior not exercised. | `OWNER_REVIEW`; content read; build not rerun. |
| `docs/NEON_SETUP.md` | Tracked unchanged | Setup and migration/auth warnings, references `.env.example`, Neon Auth, Vercel and migration docs. | No actual credential identified in inspected content. | `PRESERVE_LOCALLY`; complete file read in batch. |

Five of these eight files are in the current changed-path inventory: three auth source files are fully content/reference reviewed, while `package.json` and `next.config.mjs` are partially reviewed because a full dependency/config consumer audit remains. The three unchanged reference files do not reduce the pending changed-path count. No tests were run. No application changes were made. The remainder of the inventory and commit diffs remain pending.
