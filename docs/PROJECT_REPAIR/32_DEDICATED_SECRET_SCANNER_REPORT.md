# Dedicated Secret Scanner Report — Phase 4F

## Result: scanner not installed or executed

No preinstalled Gitleaks or TruffleHog command was available. The official Gitleaks project describes release binaries as an installation method ([Gitleaks repository](https://github.com/gitleaks/gitleaks)). A download of the Windows x64 v8.30.1 archive was attempted from the official GitHub release into `.tools/gitleaks/` (local-only, untracked). The transfer yielded 783,826 bytes and no usable checksum file; the downloaded file's SHA-256 was `5148f42c07a05dcacd57548da344240312224f09012526c5093b6a8c6079d1a4`. A release checksum reference found during research reported `d29144deff3a68aa93ced33dddf84b7fdc26070add4aa0f4513094c8332afc4e`; the hashes do not match. The transfer is incomplete/untrusted. It was not extracted or executed.

The installer/package catalog attempt did not return a usable result. No scanner version was run and no Gitleaks JSON report exists. The downloaded archive remains quarantined locally under `.tools/gitleaks/`; it is not part of any publication candidate. Do not execute it. Once a complete official asset and checksum can be retrieved and verified from an authoritative source, retry installation outside production dependencies.

## Existing heuristic scan (not a dedicated scan)

Previously, a path-only `git grep -I -l -E` scan searched reachable Git commits for private-key headers and common GitHub/live-key/AWS/PostgreSQL credential patterns. It emitted paths/commit IDs only, not secret values, and produced many candidates in `.env.example`, workflow, Playwright, test, and script files. Candidate findings were not fully reviewed. A separate safe parse identified ignored local `.env` and `.env.integration.local` values by variable name and coarse structure only. Those values are credential-like; validity is unknown.

## Coverage and omissions

No dedicated scan was completed on current tracked files, the modified/untracked file set, ignored env files, reachable history, tags, or either detached worktree. The heuristic history scan covered commits reachable from `--all` at its run time, but omitted any detached-only objects and did not provide provider-aware classification. The 783 KB archive is excluded from scanning because it failed integrity validation. Complete scan and manual disposition of all findings remain required.
