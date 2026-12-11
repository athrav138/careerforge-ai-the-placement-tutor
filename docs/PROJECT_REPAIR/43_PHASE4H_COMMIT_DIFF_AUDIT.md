# Phase 4H Commit Diff Audit

## Refreshed graph

- `origin/main`: `aa77c739943592285bbdbf1c227cfe8a8ddcb1ce`.
- Local `main`: `5b7865ca5aabfa147ef4282177877ebd11a9c652`, 12 commits ahead of origin/main; no remote-only commits.
- Active `codex/careerforge-code-only`: `b5834f7172e731847f91ebac4d97d9845530209d`, seven commits beyond local main and equal to its upstream.
- Merge base remains origin/main. No changes to history and no conflicts tested.

### Complete divergence inventory

| Commit | Range | Full diff status |
|---|---|---|
| `79561861826322057582e73ae3d3bfc80435b250` | local main only | Outstanding; initial combined patch output was truncated, so not counted. |
| `d549ab2e0aa2e4a0eeca69167129218be0e8fdc8` | local main only | Outstanding. |
| `4050e72db8533f9740babda61ee3bb2f07a46439` | local main only | Outstanding. |
| `a205e0d49e22acc042b1d40a8ecc4ffefc229530` | local main only | Outstanding. |
| `3b91ab502d0fef4d2fc16c9fdbd3ab869c320ab9` | local main only | Fully reviewed. |
| `bcfd2413117b19dad5a44244312f7908e563a056` | local main only | Outstanding. |
| `2d597db1a01b417379a70ff0092bf03a61a1b1bc` | local main only | Outstanding. |
| `efeddbeb3eaa714bf8bcfd2837f80541c6ce85d6` | local main only | Fully reviewed. |
| `5cdb7975bf894f095dddfd84a873d27eeadebbb5` | local main only | Fully reviewed. |
| `a976ba8f046ff33c9b479dcfeaac761a6de1b690` | local main only | Outstanding. |
| `f2693203df4cd57a8f9e3dfa98fb69abe12eadf5` | local main only | Fully reviewed. |
| `5b7865ca5aabfa147ef4282177877ebd11a9c652` | local main only | Fully reviewed. |
| `fa114ba47f0399d4f5deca2592967100cdc3165e` | feature only | Fully reviewed. |
| `42ab68517568356c90cecfabb4f9404511130ebf` | feature only | Fully reviewed. |
| `be2741096c2b01b3651a447e996e945efc77fef6` | feature only | Fully reviewed. |
| `7ea65489b79ac6f314634a32f1c94cf5aaa1826a` | feature only | Outstanding. |
| `a0e142e25e6f8916d2137c5e17fa38de9386cdb2` | feature only | Fully reviewed. |
| `4b01bb5c92a914222fb27ca671bb314233211059` | feature only | Fully reviewed. |
| `b5834f7172e731847f91ebac4d97d9845530209d` | feature only | Fully reviewed. |

The inventory is 12 local-main-only and seven feature-only commits. Eleven full diffs are reviewed; eight remain outstanding.

## Commit audit progress

The 12 local-main-only and seven feature-only commit IDs remain those enumerated in reports 21 and 26. Phase 4H inspected full patches for eleven commits using `git show --format=fuller --no-ext-diff --no-renames`. **11/19 fully reviewed; 8/19 remain outstanding.** Commit subjects and changed-path summaries are not counted as review evidence.

### Full-diff reviews completed

| Commit | Review evidence and dependency notes | Assessment |
|---|---|---|
| `fa114ba47f0399d4f5deca2592967100cdc3165e` | Entire four-file patch read: aptitude submit route, attempt locking/finalization helpers, safe diagnostics, and tests. Adds request ID and stage-tagged logging; diagnostic helper redacts URL/token/password/answer/email patterns and allowlists scalar Prisma metadata. | Unique, internally complete. Redaction tests are included but not run in this phase. No confirmed credential. Preserve. Integrated publish safety not established. |
| `42ab68517568356c90cecfabb4f9404511130ebf` | Entire seven-file patch read: normalized declared-skill matching, server query with schema fallback, overview model/wiring, display links, fixtures, and tests. Recommendations exclude the current role, require overlap, and cap at three. | Unique feature; depends on skill normalization and dashboard overview integration. Tests not run. No confirmed credential. Preserve. Integrated publish safety not established. |
| `be2741096c2b01b3651a447e996e945efc77fef6` | Entire three-file patch read: extraction quality logic moved to `resume-quality`, compatibility API re-export retained, copied Uint8Array used for PDF parsing, validation flow retained. | Unique refactor and compatibility fix. Consumers rely on re-export. No config/migration changes. Tests not run. Preserve; integration validation pending. |
| `a0e142e25e6f8916d2137c5e17fa38de9386cdb2` | Entire three-file patch read: sidebar adds Neon Auth session fallback, pure identity resolver, and tests. App profile name/email take precedence, then auth identity, then email prefix. | Unique UI resilience. Depends on auth client session behavior. No confirmed secret. Tests not run; preserve; integrated safety pending. |
| `4b01bb5c92a914222fb27ca671bb314233211059` | Entire two-file patch read: removes email-change handler/UI and adds a static regression test. Password and preference settings remain. | Unique removal of unsupported provider flow. No security weakening observed. Test not run; preserve; integrated safety pending. |
| `f2693203df4cd57a8f9e3dfa98fb69abe12eadf5` | Entire two-route patch read: replaces broad target-career include with narrow selects for title and skill names in GitHub analytics/skills routes. | Unique query narrowing and data minimization. GitHub route security requires separate full review. No credential value. Preserve; validation pending. |
| `efeddbeb3eaa714bf8bcfd2837f80541c6ce85d6` | Entire two-file patch read: adds verified-email and account-created metadata to the safe user/client projection. Existing identity-linking logic is unchanged in this commit. | Unique authenticated metadata exposure; consumer/privacy integration review still required. No credential value. Preserve; validation pending. |
| `5cdb7975bf894f095dddfd84a873d27eeadebbb5` | Entire two-file patch read: null-normalizes legacy `matchedSkills` and `missingSkills` arrays in placement preparation and readiness. | Unique compatibility handling. Null is represented as empty arrays. Tests not run; preserve; integration validation pending. |
| `3b91ab502d0fef4d2fc16c9fdbd3ab869c320ab9` | Entire one-file patch read: deletes a zero-byte file whose literal path is `console.log(d.text.slice(0`. | Empty artifact deletion; no source/runtime effect observed. Historical commit and file remain preserved in history. No further action taken. |
| `5b7865ca5aabfa147ef4282177877ebd11a9c652` | Entire five-file patch read: adds resume API/dashboard authentication assertions; adds detailed ATS/legacy compatibility tests; expands PDF metadata, multi-page, scan/size, quality, and upload processor tests. | Test-only commit, unique. Code changes are assertions/fixtures only; no app source, config, schema, or dependency change. Tests not run in this phase; preserve; publication still depends on reviewed implementation and test execution. |
| `b5834f7172e731847f91ebac4d97d9845530209d` | Entire nine-file patch read: adds authenticated share-state endpoint, dashboard link controls, public page, public-only profile/project query, HTTP(S) URL filter, settings copy, export PDF wording, and source tests. | Unique public-sharing feature. Public query is gated by `portfolioVisibility=PUBLIC` and excludes email, phone, resumes, and private learning records; links are protocol-filtered and public page is noindex. Anyone with profile ID can access while public. No result cap was observed on completed project evidence; size follows completed project count. Tests not run. Preserve; integration/privacy review and validation remain before approval. |

These eleven commits occur in ancestry leading to local `main` and the feature branch. Individual diff review does not establish integration validity. They are classified **diff reviewed, preserved, not publication-approved**.

### Outstanding full diffs

The following eight commits still require full patch review: `7956186`, `d549ab2`, `4050e72`, `a205e0d`, `bcfd241`, `2d597db`, `a976ba8`, and `7ea6548`. They include schema compatibility and persistence, resume processing, personal-data export/PDF, GitHub OAuth/portfolio, a large project guide/data addition, and resume UI/workflow. These categories are triage only, not review evidence.

No commit was merged, cherry-picked, rebased, rewritten, staged, or deleted. Full secret-scanning coverage is still unavailable, so the reviewed diffs are not cleared for publication on secret exposure grounds. The remaining eight patches and historical secret candidates still require review.
