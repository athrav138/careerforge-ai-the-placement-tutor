# Git Divergence and Reconciliation

## Verified graph after fetch

`git fetch --prune origin` succeeded. Remote refs: `origin/main` and `origin/HEAD` at `aa77c739943592285bbdbf1c227cfe8a8ddcb1ce`; `origin/codex/careerforge-code-only` at `b5834f7172e731847f91ebac4d97d9845530209d`. Local `main` is `5b7865c` and active `codex/careerforge-code-only` is `b5834f7`.

The merge base of local main and origin/main is `aa77c739943592285bbdbf1c227cfe8a8ddcb1ce`. The local main has 12 commits not on origin/main and origin/main has zero commits not on local main. The feature branch is seven commits beyond local main and 19 commits beyond origin/main. It currently matches its remote tracking ref.

## Commit-level reconciliation

| Side | Commits | Decision |
|---|---:|---|
| Local main beyond origin/main | 12 | Unique commits are present in the active feature branch ancestry. They include resume, settings, GitHub, route-validation and other implementation work. Preserve; do not reset. |
| Feature branch beyond local main | 7 | Active feature commits are already on matching remote feature branch. They are not yet on main. Review the individual diffs and publication scope before merging. |
| Origin main beyond local main | 0 | No remote-only main commits at this fetched snapshot. |

No conflicting merge or in-progress operation was found. Local and remote main can be reconciled as a fast-forward to the feature head at the graph level, but not safely published based only on graph shape: current uncommitted changes and 178 untracked items remain unclassified at content level, including potentially sensitive reconciliation data and a nested worktree modification. Therefore neither local main nor remote main was advanced.

## Branches and worktrees

| Ref/worktree | State | Decision |
|---|---|---|
| `main` / `origin/main` | Local main ahead 12; remote main at merge base | Preserve; no update yet. |
| `codex/careerforge-code-only` / matching remote | Seven commits beyond local main; worktree has extensive local changes | Required active branch; preserve. |
| `origin/HEAD` | Points to `origin/main` | Preserve. |
| `D:/Mega Project/careerforge-ai-phase4.14-worktree` | Detached at `69abdc4`; `git worktree list` marks prunable because gitdir target is missing | Do not prune without investigating directory and gitdir metadata. |
| `.worktrees/next-16.4.6` | Detached at `430e435`; appears as modified gitlink in main worktree | Preserve and inspect contents before any cleanup. |

No local or remote branches were deleted. No tags were listed. No commits were created, no push occurred, and no force push/rewrite was attempted. Next reconciliation requires file-level classification and secret/privacy review, followed by focused validation and a reviewed fast-forward of main to the chosen complete commit set.
