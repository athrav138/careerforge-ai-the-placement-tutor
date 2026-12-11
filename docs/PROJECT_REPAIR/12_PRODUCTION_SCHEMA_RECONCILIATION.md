# Production Schema Reconciliation

## Read-only findings

Prior production inspection found 53 base tables, 74 foreign keys, 50 primary keys, 369 checks, and 203 indexes. There were no invalid indexes, triggers, or database functions. Production has 16 successful unique migration records; the repository contains 27 migrations (11 locally pending), including an out-of-order settings migration. An earlier attempted migration and its retry are recorded as rolled back.

The applied checksum for `20260926150140_phase4_assessment_engine` is `ba38ef984ee46bb5c86279fbdd8f61439b5d73a48e6aaad35015e52f9a35845c`, while the current local file hashes to `f53295f2dabe9658477dbdeefe341ff9dd395dd5345abb157dbdedcea1c9285f`. Do not edit the ledger or use `migrate resolve` to conceal the mismatch. The documented reconciliation is restore the exact historical applied bytes in repository history, if reviewed, and put any intended behavior in a new forward migration; assess the fresh-database implications first.

Application schema/catalog drift and legacy data compatibility remain. The existing 10 projects and 25 recommendations, as well as role-skill data, require preservation. The destructive cleanup migration must remain unapplied until archive completeness, dependencies, compatibility, and recovery are proven. Exact column-by-column reconciliation and row transformations are still pending; no migration was run.

Next gate: take a fresh read-only schema snapshot, map each pending migration to actual objects and records, resolve migration ordering/history, validate application query compatibility and owner identity decisions, then prepare reviewed forward-only migrations with preflight, before-images, lock estimates, and postflight reconciliation.
