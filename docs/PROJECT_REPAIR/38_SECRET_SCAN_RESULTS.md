# Secret Scan Results — Phase 4G

## Scope and result

No dedicated secret scan ran in Phase 4G because the scanner install did not complete and the direct artifact failed checksum validation. Do not interpret this as a clean scan.

Previously completed local checks remain limited to safe environment key/value-trait inspection and path-only heuristic scanning of reachable Git commits. Local `.env` and `.env.integration.local` contain credential-like values and remain `CONFIRMED_SECRET` as values present locally; their validity/exposure are unknown. These ignored paths were not found in reachable Git history. Heuristic history matches in templates, CI/workflow, Playwright, tests, and scripts remain `POSSIBLE_SECRET`; no match has been classified false positive without per-content review. The incomplete scanner ZIP is not scanned or executed.

## Required scan scope still open

Current tracked, modified tracked, untracked, ignored environment/config files; local/remote refs; 12 main-only and seven feature-only commits; tags; both detached worktree histories. No detached-worktree history scan has completed. No repository-wide `NO_SECRET_FOUND_IN_REVIEWED_CONTENT` or secret-free claim is made. Preserve the unresolved findings and scan once a verified executable is available.
