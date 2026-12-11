# Full Commit Diff Review — Phase 4D

## Review status

The 19 commits were enumerated and subjects and changed-path summaries were recorded in [21_COMMIT_AND_BRANCH_RECONCILIATION.md](21_COMMIT_AND_BRANCH_RECONCILIATION.md). This phase did not complete full patch-by-patch content review of every commit. There are no test results from this phase. The previous 12+7 commit grouping is preserved below as a tracking register; each row's full diff review remains pending unless noted.

## Local-only commits (12)

| SHA | Subject | Diff review status | Publication |
|---|---|---|---|
| `79561861826322057582e73ae3d3bfc80435b250` | Stabilize schema-compatible career and project flows | Changed paths enumerated; full diff pending | PRESERVE; not approved |
| `d549ab2e0aa2e4a0eeca69167129218be0e8fdc8` | Add private resume processing pipeline | Paths enumerated; full diff and privacy review pending | PRESERVE; not approved |
| `4050e72db8533f9740babda61ee3bb2f07a46439` | Add settings preferences and personal data export | Paths enumerated; PDF/export/font review pending | PRESERVE; not approved |
| `a205e0d49e22acc042b1d40a8ecc4ffefc229530` | Add GitHub portfolio intelligence | Paths enumerated; OAuth/migration review pending | PRESERVE; not approved |
| `3b91ab502d0fef4d2fc16c9fdbd3ab869c320ab9` | Remove empty stray shell artifact | Deletion path identified; original blob content review pending | PRESERVE history; not approved |
| `bcfd2413117b19dad5a44244312f7908e563a056` | Harden resume ingestion workflows | Paths enumerated; complete diff pending | PRESERVE; not approved |
| `2d597db1a01b417379a70ff0092bf03a61a1b1bc` | Complete resume analysis UI and runtime config | Paths enumerated; complete diff pending | PRESERVE; not approved |
| `efeddbeb3eaa714bf8bcfd2837f80541c6ce85d6` | Expose verified account metadata in settings | Paths enumerated; auth runtime unverified | PRESERVE; not approved |
| `5cdb7975bf894f095dddfd84a873d27eeadebbb5` | Normalize legacy career analysis arrays | Paths enumerated; full diff pending | PRESERVE; not approved |
| `a976ba8f046ff33c9b479dcfeaac761a6de1b690` | Complete resume dashboard workflows | Paths enumerated; full diff pending | PRESERVE; not approved |
| `f2693203df4cd57a8f9e3dfa98fb69abe12eadf5` | Limit GitHub analytics to required fields | Paths enumerated; full diff pending | PRESERVE; not approved |
| `5b7865ca5aabfa147ef4282177877ebd11a9c652` | Expand resume and route validation coverage | Paths enumerated; tests not rerun in this phase | PRESERVE; not approved |

## Feature-only commits (7)

| SHA | Subject | Diff review status | Publication |
|---|---|---|---|
| `fa114ba47f0399d4f5deca2592967100cdc3165e` | Add safe aptitude submission diagnostics | Paths enumerated; full diff pending | PRESERVE; not approved |
| `42ab68517568356c90cecfabb4f9404511130ebf` | Add declared-skill career role recommendations | Paths enumerated; full diff pending | PRESERVE; not approved |
| `be2741096c2b01b3651a447e996e945efc77fef6` | Harden resume extraction quality handling | Paths enumerated; full diff pending | PRESERVE; not approved |
| `7ea65489b79ac6f314634a32f1c94cf5aaa1826a` | Enrich career project catalog with learning guides | Large catalog diff; provenance and full review pending | PRESERVE; not approved |
| `a0e142e25e6f8916d2137c5e17fa38de9386cdb2` | Show student name in dashboard sidebar | Paths enumerated; full diff pending | PRESERVE; not approved |
| `4b01bb5c92a914222fb27ca671bb314233211059` | Remove email change option from settings | Paths enumerated; full diff pending | PRESERVE; not approved |
| `b5834f7172e731847f91ebac4d97d9845530209d` | Publish read-only student portfolios | Paths enumerated; full diff pending | PRESERVE; not approved |

No merge conflicts have been tested because integration was not attempted. Keep all commits. Order for eventual integration follows ancestry: local-main commits 1–12, then feature-only commits 1–7; validate the selected complete set before fast-forwarding `main`. No history rewrite or force-push.
