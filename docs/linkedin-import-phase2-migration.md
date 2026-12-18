# Phase 2 LinkedIn import migration

> **Historical migration proposal:** This document records the proposed state at the time it was written. It is not a current deployment instruction or source of migration status. Preserve the migration history; consult the checked-in SQL and current migration ledger before any separately authorized database work. The current application has no LinkedIn import module.

Migration file: `20261213120000_linkedin_import_provenance`.

## Proposed additive changes

- `LinkedInProfile`: current designation, industry, image URL placeholder, import source/reference, review timestamp, evidence confidence, last-import timestamp, and import/API connection statuses. Its `updatedAt` column already exists and is deliberately not re-added.
- `LinkedInSkill`: source type/reference, user-review timestamp, verified flag, evidence type/confidence, and `updatedAt`.
- `LinkedInExperience`: employment type, responsibilities, skills used, the same provenance fields, and `updatedAt`.
- `LinkedInEducation`: grade, activities, description, the same provenance fields, and `updatedAt`.
- Existing profile and child rows are retained. Historical source fields default to `LEGACY_UNKNOWN`; historical import status, evidence type, and API connection status default to `UNKNOWN`; `verified` defaults to `false`. Existing profile URLs are copied to provenance reference columns where present, but that reference does not establish who supplied the data. Review timestamps and evidence confidence remain null because the old rows do not prove either value.
- New manual imports explicitly write `USER_SUBMITTED` and `SELF_REPORTED` values. The application records review timestamps only after the user reviews the import preview and submits it.

No column or table is dropped, no IDs or relations change, and the migration does not alter authentication or any other module. The migration file has **not** been applied to a database.

## Production compatibility

The SQL is additive and supports the current application schema once applied. Existing app versions do not select the new columns, so they can continue operating after the additive migration. The Phase 2 application code selects and writes the new fields and therefore must not be deployed before the migration is applied.

Before production use, validate the migration against a Neon branch with production-like schema and data. Confirm migration lock duration and the row count affected by the provenance backfill. Take the normal deployment backup/restore precautions and apply the migration before deploying the Phase 2 app. This repository audit did not inspect production row counts or run a Neon branch migration, so production deployment is not yet cleared.

## Required pre-migration checks

Do not apply this migration until all of the following are recorded for the exact target branch:

1. Confirm the project, branch, database, and schema identity using the authorized deployment controls. Do not rely on a URL shape or local environment file alone.
2. Confirm the target migration ledger and compare the live `LinkedInProfile`, `LinkedInSkill`, `LinkedInExperience`, and `LinkedInEducation` columns with the migration's expected starting schema.
3. Take a provider-supported restore point or backup, confirm that it completed, and identify the recovery owner and restore procedure. A backup that has not been checked is not a rollback plan.
4. Record row counts for all four LinkedIn tables, null and non-null profile URL counts, and current migration status. Retain these values for post-migration comparison.
5. Apply the migration to a disposable branch with representative data first. Measure execution time and locks, verify the provenance defaults and URL backfills, and exercise the matching application build against the resulting schema.
6. Confirm a deployment window and a plan to keep the old application from writing during any schema recovery.

## Post-migration verification

After an authorized deployment, verify the migration ledger and compare table row counts with the recorded pre-migration values. Confirm that each prior row remains present, that no existing LinkedIn profile or child data changed, and that historical source/import/evidence/API status defaults are `LEGACY_UNKNOWN`, `UNKNOWN`, `UNKNOWN`, and `UNKNOWN`, with `verified = false`. For rows with a profile URL, verify the expected source-reference backfill. Check that review timestamps and evidence confidence remain null unless the application records them after user review. Finally, exercise authenticated profile reads and a small, owner-authorized import before enabling wider traffic.

## Rollback and forward repair

This migration is additive and contains no table or column drops. Rolling back by dropping its new columns would permanently remove provenance and profile details written after deployment, including current designation, industry, employment type, responsibilities, skills used, education grade, activities, descriptions, review timestamps, and evidence metadata. Do not use a schema rollback that drops these columns unless a verified restore plan accounts for every post-migration write.

If verification fails, pause the application rollout and preserve the new columns. Prefer a forward repair: capture the failed state and migration history, take a fresh restore point, prepare a new additive migration that corrects the specific discrepancy without discarding values, test it on a disposable branch, then re-run the post-migration checks. If restoration is required, use the recorded provider restore procedure and reconcile writes made after the restore point before reopening traffic. Never edit this migration after it has been applied to any shared environment.
