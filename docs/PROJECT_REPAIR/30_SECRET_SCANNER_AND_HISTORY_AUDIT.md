# Secret Scanner and History Audit — Phase 4E

## Scanner status

No Gitleaks, TruffleHog, detect-secrets, or Secretlint executable was installed. No scanner was installed in this phase; no vetted executable source or installation approval was available in this environment. Therefore there is no scanner version or dedicated scanner run to report.

## Checks actually performed

- Safe PowerShell parsing of local `.env`, `.env.integration.local`, `.env.example`, and `.neon` emitted only variable names, nonempty/placeholder traits, URL shape, and approximate length bands. It never emitted values. A similar metadata-only check found `.worktrees/next-16.4.6/.env` (1,027 bytes), but its variable names and contents were not inspected.
- `git check-ignore` confirmed `.env`, `.env.integration.local`, and `.neon` are ignored. `git log --all --name-status -- .env .env.integration.local .neon` and reachable object-path search found no such paths in reachable Git history.
- `git grep -I -l -E` heuristic scanned reachable commit trees for private-key headers, common GitHub/live-key/AWS-key shapes, and credential-bearing PostgreSQL URL patterns. Output contained paths and commit IDs only. It produced many hits in `.env.example`, CI workflow, Playwright configuration, test/offline scripts, and fixtures. These were not individually inspected and cannot all be classified as false positives from this pass.
- The scan included refs reachable from local and fetched remote branches, including the 12 local-only and seven feature-only commits. Tags were included insofar as commits are reachable by `--all`; detached worktree-only commits not reachable from those refs were not scanned by that command.

## Findings

- `CONFIRMED_SECRET` (local credential-like material): ignored `.env` and `.env.integration.local` contain non-placeholder database URLs, auth cookie secrets, AWS access/secret key values, and a test password. Provider validity is unknown. The paths are absent from reachable Git history, so no remote-history exposure for these specific files was found.
- `POSSIBLE_SECRET`: heuristic matches in tracked templates, config, workflows, test scripts, and fixtures; needs per-path and per-match review.
- `FALSE_POSITIVE`: not assigned to any hit without manual inspection. Example/template indicators exist in `.env.example`, but every historical hit remains unresolved.
- `NO_SECRET_FOUND_IN_REVIEWED_CONTENT`: only the specific absence of ignored env-file paths in reachable Git history is established. This label does not apply to the repository or the entire history.

## Limitations and remediation

No provider-side status was checked, no credential was rotated, and no complete file/history scanner completed. The detached `.worktrees/next-16.4.6` history was not exhaustively scanned. Obtain an approved dedicated scanner, configure redaction, scan current tracked/untracked/ignored files and all local/remote/tag/worktree histories, then review findings without displaying values. Verify the owner/provider status of each local credential; rotate any confirmed active or externally exposed value only after a replacement and consumer plan is ready. Do not publish until possible findings and candidate files are resolved.
