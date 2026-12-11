# Commit and Branch Reconciliation — Phase 4C

Origin was fetched before this review. The refs still show `origin/main` at `aa77c739943592285bbdbf1c227cfe8a8ddcb1ce`, local `main` at `5b7865ca5aabfa147ef4282177877ebd11a9c652`, and active `codex/careerforge-code-only` at `b5834f7172e731847f91ebac4d97d9845530209d`. The feature branch still matches its remote. Merge base is `aa77c739943592285bbdbf1c227cfe8a8ddcb1ce`.

## Local-main-only commits (12)

All 12 commits are ancestors of the active feature branch. Changed-path summaries were read from `git log --name-status`; no cherry-pick or duplicate was detected as a separate graph commit. Subject review:

| SHA | Subject | Review result |
|---|---|---|
| `7956186` | Stabilize schema-compatible career and project flows | Broad production-schema compatibility change with route/service tests. Preserve; behavior and tests need candidate rerun. |
| `d549ab2` | Add private resume processing pipeline | Resume extraction/storage/function pipeline; preserve. Sensitive-data handling and validations require focused review. |
| `4050e72` | Add settings preferences and personal data export | Adds export, PDF reporting, font assets/license and settings. Preserve; export privacy and asset licensing need review. |
| `a205e0d` | Add GitHub portfolio intelligence | GitHub OAuth/sync/schema/migration surface. Preserve; OAuth secret handling and migration safety need review. |
| `3b91ab5` | Remove empty stray shell artifact | Deletes path `console.log(d.text.slice(0`. Historical blob was not yet scanned; preserve history and verify before publication. |
| `bcfd241` | Harden resume ingestion workflows | Resume routes, extraction and persistence; preserve; regression/build rerun required. |
| `2d597db` | Complete resume analysis UI and runtime config | UI/config update; preserve; candidate validation required. |
| `efeddbe` | Expose verified account metadata in settings | Auth/account display code; runtime auth remains unverified. |
| `5cdb797` | Normalize legacy career analysis arrays | Compatibility changes; preserve and regression-test. |
| `a976ba8` | Complete resume dashboard workflows | UI/API workflow changes; preserve; regression-test. |
| `f269320` | Limit GitHub analytics to required fields | Data minimization change; preserve; review alongside GitHub API. |
| `5b7865c` | Expand resume and route validation coverage | Tests and route coverage; preserve. |

## Feature-only commits (7)

| SHA | Subject | Review result |
|---|---|---|
| `fa114ba` | Add safe aptitude submission diagnostics | Source/tests; preserve and test. |
| `42ab685` | Add declared-skill career role recommendations | Source/tests; preserve and test. |
| `be27410` | Harden resume extraction quality handling | Source/tests; preserve and test. |
| `7ea6548` | Enrich career project catalog with learning guides | Large catalog/guide data and UI/source; preserve, provenance and regression review required. |
| `a0e142e` | Show student name in dashboard sidebar | Source/test; preserve and test. |
| `4b01bb5` | Remove email change option from settings | Source/test; preserve and test. |
| `b5834f7` | Publish read-only student portfolios | Public portfolio code/tests; preserve and test. |

Remote-only commits: none at the fetched snapshot. The graph permits a fast-forward from origin/main to the active feature HEAD, but uncommitted changes and the secret/privacy/content audit prevent publication. No main ref was moved, no commit was rewritten, and no branch was deleted.

## Worktrees

- Main checkout: active branch at `b5834f7`; modified and untracked content remains.
- `D:/Mega Project/careerforge-ai-phase4.14-worktree`: Git reports detached HEAD `69abdc4` and `prunable`, but the directory does not exist; `git -C` fails with path-not-found. Its registered Git metadata points to a missing location. No prune/recovery action was attempted.
- `.worktrees/next-16.4.6`: detached at `430e435`; `git status` reports modified `next-env.d.ts`. Preserve it. No branch/unique-commit or dependency analysis sufficient to remove this worktree was completed.

## Integration decision

Preserve all 19 commits. Do not fast-forward/push `main` until historical secret scanning, worktree investigation, complete publication-file review, and tests on the exact candidate have succeeded. No integration conflicts have been observed because no merge was attempted.
