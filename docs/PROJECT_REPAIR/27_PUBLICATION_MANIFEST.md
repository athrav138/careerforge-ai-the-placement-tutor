# Publication Manifest — Phase 4D

## Decision: no publication candidate

The exact verified publication set is empty. No file or commit is approved for staging in this phase. This is deliberate because the review register has unresolved content across the working tree, secret audit has possible historical/configuration matches, and the complete commit diffs have not been reviewed.

## Preserve, do not discard

- All 12 local-main-only commits listed in `26_FULL_COMMIT_DIFF_REVIEW.md`.
- All seven feature-only commits listed there.
- All 26 modified tracked paths and 186 untracked files from the current snapshot.
- Both detached worktree records, including the missing-path/prunable registration and the nested Next worktree with modified `next-env.d.ts`.
- Ignored local `.env`, `.env.integration.local`, and `.neon` files remain local; never stage them.

## Explicit exclusions pending review

`.vscode/mcp.json`, `.vscode/settings.json`, `.vscode/tasks.json` changes; all unreviewed catalog and reconciliation datasets; inspection result files and SQL; `.agents/skills/neon*/`; unknown zero-byte artifacts; nested worktree gitlink; ignored env/config files; and any history/config/test path returned by the heuristic scanner.

## Validation and dependencies

No publication files were staged, so staged-diff review and candidate validation are not applicable. No tests, lint, typecheck, Prisma check, dependency audit, or production build ran in Phase 4D. Once a manifest is fully reviewed, tests must run on that exact candidate, then only its allowlisted files/commits may be staged and reviewed. Production DB mutation and deployment remain out of scope.
