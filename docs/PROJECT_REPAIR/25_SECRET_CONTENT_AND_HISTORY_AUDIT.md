# Secret Content and Git History Audit — Phase 4D

## Tools and scope

No installed `gitleaks`, `trufflehog`, `detect-secrets`, or `secretlint` command was found. A safe local PowerShell pass inspected environment-variable names and coarse value traits and did not print values. A filename-only scan was not treated as a content audit. A `git grep -I -l` scan of reachable commits searched common private-key, GitHub token, live API key, AWS access-key, and credential-bearing PostgreSQL URL shapes and emitted paths only.

The historical heuristic produced many matches in `.env.example`, GitHub workflow, Playwright config, offline test scripts, and test files. These are `POSSIBLE_SECRET` until individually reviewed; many likely represent variable references, placeholders, or test fixtures. No matched values were printed. There was no dedicated scanner with entropy/provider-aware validation, so this is not a complete assurance scan.

## Findings

| Path | Category | Classification | Tracking/exposure | Remediation |
|---|---|---|---|---|
| `.env` | Database URL, Neon auth cookie secret, AWS access/secret keys, storage endpoint/config | `CONFIRMED_SECRET` (non-placeholder credential-like values; validity not tested) | Ignored local file, absent as a path in reachable Git tree/history; local-only exposure in this workspace is confirmed. | Keep out of Git. Validate provenance/ownership privately and rotate any value that is valid or has been exposed outside the local workstation. Do not paste values into tickets or reports. |
| `.env.integration.local` | Database URLs, auth cookie secret, test password | `CONFIRMED_SECRET` (non-placeholder credential-like values; validity not tested) | Ignored local file, absent as a path in reachable Git tree/history; local-only exposure in this workspace is confirmed. | Keep out of Git. Verify intended isolated target and account privately; rotate if valid/exposed. |
| `.worktrees/next-16.4.6/.env` | Environment file, 1,027 bytes | `POSSIBLE_SECRET`; values not reviewed in this pass | Local detached worktree; Git history path not observed. | Inspect key names/value types safely; ensure ignored/untracked and not copied into publication. |
| `.env.example` | Credential-shaped templates and URLs | `POSSIBLE_SECRET`; placeholder indications present | Tracked template; heuristic scan also matches historical copies. | Review each value as a template; replace realistic-looking values with explicit placeholders if any are usable credentials. |
| `.vscode/mcp.json`, `.vscode/settings.json`, `.vscode/tasks.json`, `.neon` | Endpoint/project/editor configuration | `POSSIBLE_SECRET` pending content/source review | MCP/settings untracked; `.neon` ignored; tasks modified and tracked diff. | Inspect for embedded tokens, local paths and production-specific commands before candidate selection. |
| Reachable Git history | Private key/token/AWS/PostgreSQL URI heuristic | `POSSIBLE_SECRET` matches, concentrated in templates/config/test scripts | 12 local-main-only and seven feature-only commits are on reachable local/remote refs; broad heuristic paths emitted but not manually resolved one by one. | Review match paths/commits manually; do not declare history clean until all matches are classified with a provider-aware scanner or equivalent. |

The `.env`, `.env.integration.local`, and `.neon` paths were not found in reachable Git history. No confirmed secret-in-history finding is established. The deleted historical path `console.log(d.text.slice(0` remains to be inspected as a blob. No credential rotation was executed. Secret values are intentionally omitted.

## Limitations

Ignored files are not part of the current Git diff; they remain local sensitive material. This audit does not establish credential validity, who else can access the workstation, whether credentials were copied elsewhere, or complete absence of secrets in all content/history. Publication remains `NOT_READY` pending full file review and resolution of possible historical/config matches.
