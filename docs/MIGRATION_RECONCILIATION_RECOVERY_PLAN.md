# Migration Reconciliation and Recovery Plan

**Prepared:** 2026-12-09  
**Decision:** **BLOCK migration deployment**  
**Scope:** Read-only reconciliation of the Neon target configured locally, migration files, migration ledger evidence, physical schema, and archive dependencies. No migration, ledger edit, archive write, restore, Vercel change, or remote-resource change was performed.

## Executive decision

Neon connectivity and PostgreSQL authentication have been verified in the prior read-only preflight. The target's migration ledger has 15 of 26 migrations applied, 11 pending, and no failed rows. Deployment remains blocked by an applied checksum mismatch for `20260926150140_phase4_assessment_engine`, a physical `ResumeAnalysis` nullability mismatch, and the absence of a Neon-managed recovery point from before that migration.

The archive migration's live foreign-key dependency graph is now known and its drop order is consistent with the currently observed foreign keys. However, the nested worktree contains application code that still uses the tables scheduled for archival and deletion. Confirm which checkout is the actual deployment source before deciding to remove those runtime tables.

The Vercel Production deployment commit and required environment-variable names have been inspected, but the variable values were not revealed, so the exact database/Auth endpoint mapping remains unverified. Neon Auth's production settings include the confirmed site origin and require email verification by code. Authenticated production signup, login, session persistence, and logout have not been tested.

The production `User` table physically has nullable `passwordHash`, `neonAuthUserId`, and a valid unique index on `neonAuthUserId`. The `20261018000000_neon_managed_auth` migration is not recorded as applied in `_prisma_migrations`. This shows the current auth columns are present, but does not authorize changing migration history or deploying the pending migration sequence.

## 1. Phase 4 migration: exact difference and current state

The original SQL was read from local Git history at commit `8fb4fa0df91b` and compared with the checked-in file at [`prisma/migrations/20260926150140_phase4_assessment_engine/migration.sql`](../prisma/migrations/20260926150140_phase4_assessment_engine/migration.sql).

### Original SQL recorded in Neon

The ledger checksum is:

`ba38ef984ee46bb5c86279fbdd8f61439b5d73a48e6aaad35015e52f9a35845c`

The original migration:

- Dropped `contentScore`, `feedback`, `keywordScore`, `overallScore`, `readabilityScore`, `skillsScore`, and `structureScore`.
- Added `sectionScore INTEGER NOT NULL` and `updatedAt TIMESTAMP(3) NOT NULL` without defaults. On a populated `ResumeAnalysis` table, those additions could fail.
- Added the new list columns as nullable arrays.

### Current checked-in SQL

The current file checksum is:

`f53295f2dabe9658477dbdeefe341ff9dd395dd5345abb157dbdedcea1c9285f`

The corrected file:

- Retains the seven legacy columns rather than dropping them.
- Adds the list columns as `NOT NULL` with empty-array defaults.
- Adds `sectionScore` as nullable.
- Adds `updatedAt` nullable, backfills it from `createdAt`, and then sets it `NOT NULL`.
- Wraps the migration in `BEGIN` / `COMMIT`.

These are substantive SQL differences. The current file is not the SQL whose checksum the database records. Do not edit the migration ledger, mark the migration resolved, or change the historical file to hide the discrepancy. [`MIGRATION_HISTORY_COMPATIBILITY_STRATEGY.md`](./MIGRATION_HISTORY_COMPATIBILITY_STRATEGY.md) documents the repository's checksum policy.

### Physical `ResumeAnalysis` evidence

The read-only physical inspection found:

- Two `ResumeAnalysis` rows.
- All seven legacy fields absent.
- `sectionScore` physically `NOT NULL`; current Prisma expects it nullable.
- The five list columns physically nullable; both existing rows have zero SQL-NULL values in those columns.
- `updatedAt` has zero NULL values.

A fresh read-only query in Neon Console on 2026-12-09 directly checked `information_schema.columns`: all seven legacy fields were absent, and the table still contained two rows. The query returned only column-presence flags and the row count; it did not read user field values or modify data.

The two non-NULL `sectionScore` values do not remove the schema mismatch. The pending [`20261205151000_resume_analysis_legacy_compatibility` migration](../prisma/migrations/20261205151000_resume_analysis_legacy_compatibility/migration.sql) would relax `sectionScore` and normalize arrays, but the historical checksum blocker must be handled through a separately reviewed recovery process before any migration run.

The dropped legacy values may be recoverable, but no backup or restore point was independently verified. Do not infer their recoverability from the current row count or from disposable fixtures.

## 2. ResumeAnalysis recovery decision tree

Neon's documentation describes creating isolated branches from a current or earlier point in the branch history window. This is a recovery option, not evidence that the required point still exists: [Neon branching and point-in-time recovery](https://neon.com/docs/introduction/branching).

### Neon Console inventory checked 2026-12-09

The authenticated Neon Console showed the `CareerForge-AI` project and its default `production` branch. Its Backup & Restore page reported:

- A **6-hour history window**, with the earliest restorable time displayed as **2026-12-09 06:13 (GMT+05:30)**.
- **One snapshot**, named `before-neon-auth-app-integration-2026-10-18`, marked as created about two months earlier and **never expiring**.
- The project branch list showed five branches. The current production branch was associated with Git branch `main` at commit `2c853955fe52a64319ce477a06c4c48d01007a89`. Other visible entries were recent preview or archived branches, including the October 18 auth-restore verification branch; none was visibly dated before September 26.

The 6-hour history window is far later than the Phase 4 migration applied on 2026-09-26. The sole snapshot is explicitly dated 2026-10-18, also after Phase 4. Therefore **the visible Neon PITR history and snapshot do not provide a pre-Phase-4 recovery source**. No restore was attempted and no branch was created. This does not rule out an independent export or backup outside the Neon Console; none has been verified.

The project name and production branch are visible in Neon, but the exact mapping from this branch to the Vercel Production environment has not been verified.

### Independent backup-source checks on 2026-12-09

The following read-only searches found no verified pre-migration database backup:

- **Local files:** prior searches of the repository, common user folders, and `D:\Mega Project` found no recognized database dump. The project ZIP was inspected by listing entry names only; after excluding dependency trees, the nested worktree, and Prisma migration paths, no backup, dump, or SQL export candidate remained. Nothing was extracted.
- **Google Drive:** searches for `CareerForge`, `pg_dump`, `backup`, and `postgres` returned no relevant database dump or export. The visible Bin contained no database backup candidate.
- **OneDrive:** while signed in, searches across accessible files for `CareerForge`, `pg_dump`, `postgres`, `sql`, and `backup` found no database dump or export. The only `backup` result was an unrelated OneDrive getting-started PDF; the Recycle bin was empty.
- **GitHub Actions:** the accessible repository history contains 40 workflow runs, with the oldest dated 2026-10-18. The listed workflows are build/test, Neon Auth bootstrap/build checks, and Neon PR-branch lifecycle; none is a database-backup workflow. The sampled earliest build and auth-bootstrap runs each had zero artifacts. No pre-2026-09-26 run or artifact was found.

These checks do **not** cover other developers' machines or independently retained Neon exports outside the Console. Those sources remain unverified; the absence of a match in the searched locations is not proof that the legacy values are permanently lost.

### If a point before the original migration is available

1. In the Neon Console or authorized Neon API, verify the project, branch, database, restore-history window, and a point strictly before the migration's recorded `applied_at` time. Record evidence without exposing credentials.
2. Create an isolated recovery branch from that point. Do not rewind or overwrite the active branch.
3. On that isolated branch, inspect `ResumeAnalysis` schema and locate the two rows by stable `id` / `resumeId`. Confirm all seven old fields and their values exist; record counts and a non-sensitive comparison digest, not raw user data.
4. Compare the recovered values with the current two rows and establish an owner-approved handling choice:
   - retain the legacy values in a dedicated recovery/archive table; or
   - add legacy columns through a new forward-only migration if the live schema must retain them.
5. Never map old scores to `sectionScore`; the measures have different semantics. Do not write recovered values into the active branch until the owner approves the exact target schema, mapping, backup point, and write set.

### If the point is unavailable

The visible Neon-managed history does not contain a pre-Phase-4 point, and the local, Google Drive, OneDrive, and accessible GitHub Actions checks above found no candidate. Other developer machines and independent Neon exports have not been checked. Search only owner-approved sources for the affected records. If those sources are exhausted without a backup, document the legacy values as unrecoverable from verified sources and obtain explicit data-owner acceptance before proceeding with any migration-history repair. Preserve the two current rows. No claim that the old values are recoverable is justified yet.

### Forward schema target, subject to owner approval

The current Prisma contract expects `sectionScore` nullable and the five list fields required. A forward compatibility operation would need to:

- preserve the current `ResumeAnalysis` rows and values;
- keep `sectionScore` nullable (do not derive it from a legacy component score);
- normalize SQL-NULL list values only if the product contract confirms NULL means “no items”;
- set empty-array defaults and `NOT NULL` on those list columns;
- reconcile migration history without bypassing the checksum guard.

This is a target-state description, not authorization or executable SQL. The exact approved path must account for the original applied checksum and any verified recovered legacy data.

## 3. Archive migration: live foreign keys, data, and runtime references

The read-only catalog query found the four source tables present and these foreign keys:

- `JobApplication.jobId` → `JobOpportunity.id` (`ON DELETE CASCADE`)
- `JobRecommendation.jobId` → `JobOpportunity.id` (`ON DELETE CASCADE`)
- `JobApplication.studentProfileId` → `StudentProfile.id` (`ON DELETE CASCADE`)
- `JobRecommendation.studentProfileId` → `StudentProfile.id` (`ON DELETE CASCADE`)
- `Notification.studentProfileId` → `StudentProfile.id` (`ON DELETE CASCADE`)

No other foreign keys referencing or originating from those four source tables were returned. The current cleanup order drops `JobApplication` and `JobRecommendation` before `JobOpportunity`, then drops `Notification`; that order is consistent with the observed job-to-opportunity references. This is current catalog evidence only and must be rechecked against the exact target immediately before any approved deployment.

The prior preflight counted **5 `JobOpportunity`, 20 `JobRecommendation`, 0 `JobApplication`, and 8 `Notification` rows** (33 total). The four archive tables were absent, so no archived payloads were available to compare. No source rows have been changed.

The current [`20261205120000_remove_unlisted_job_and_notification_modules` migration](../prisma/migrations/20261205120000_remove_unlisted_job_and_notification_modules/migration.sql):

- runs in a transaction and locks all source/archive tables;
- checks exact column shape and aborts on same-ID/different-payload conflicts using full-row JSON comparisons;
- copies source rows, tolerates only same-ID conflicts that passed the equality check, and verifies every source payload before dropping sources;
- drops source tables without `CASCADE`, so an unanticipated external FK dependency fails rather than silently deleting its dependent table.

`CREATE TABLE ... LIKE ... INCLUDING ALL` preserves column and index properties but does not recreate foreign-key relationships on archive tables. The migration therefore preserves the original relationship IDs as column values, not as enforced links in the archive. Decide whether archives need explicit relationship documentation or FK constraints before treating them as a long-term queryable archive.

### Application-code references

- The main checkout's `src/` and `prisma/schema.prisma` had no matches for `jobOpportunity`, `jobRecommendation`, `jobApplication`, or `notification` during the targeted search.
- The preserved nested worktree does contain active Prisma calls for all these models, including [job routes](../.worktrees/next-16.4.6/src/app/api/jobs/route.ts), [application routes](../.worktrees/next-16.4.6/src/app/api/applications/route.ts), [notification routes](../.worktrees/next-16.4.6/src/app/api/notifications/route.ts), and [action-center queries](../.worktrees/next-16.4.6/src/lib/action-center.ts).

The nested worktree is user-owned and was not modified. Before archiving/dropping these tables, confirm whether that worktree is a deployment candidate. If it is, the migration would break those routes unless the feature is removed or redirected first. The main-checkout search alone does not establish which code Vercel deploys.

### Disposable rollback evidence

[`MIGRATION_REMEDIATION_DESIGN.md`](./MIGRATION_REMEDIATION_DESIGN.md) records disposable PostgreSQL 18.6 / Prisma 5.22 tests for the corrected cleanup SQL: same-ID payload conflicts aborted; a dependent object blocking a source drop rolled back archive inserts and retained sources; after resolving the dependency, retry completed and preserved rows. These tests are not a Neon rehearsal and do not replace a clone matching the current target's schema and ledger.

## 4. Remaining 11 migrations: ordered review gates

The target preflight reported these 11 pending migrations, in Prisma timestamp order. No migration was executed during this review.

1. **`20261018000000_neon_managed_auth`** — makes `User.passwordHash` nullable, adds `neonAuthUserId`, and creates its unique index. Verify auth identity mapping and uniqueness before deployment.
2. **`20261203120000_career_intelligence_knowledge_base`** — extends `Skill`, `CareerRole`, and `Project`; creates knowledge-base, role-skill, resource, source, import, and relation tables. It creates `_LearningResourceSkills`; the current Prisma implicit relation expects `_LearningResourceToSkill`, so relation reconciliation is a required dependency.
3. **`20261203140000_module3_skill_gap_integrity`** — adds `SkillGap.careerAnalysisId`, backfills `RoleSkill` from legacy mappings, associates existing gaps with the latest analysis where possible, and replaces a uniqueness index / adds an FK. Validate backfill counts, uniqueness, and unmatched legacy rows.
4. **`20261203143000_module3_declared_skill_levels`** — makes `StudentSkill.level` nullable. Confirm the application handles ungraded declared skills.
5. **`20261203144500_module3_skill_gap_scores`** — adds nullable score columns to `SkillGap`. Confirm API/schema consumers and expected score semantics.
6. **`20261203150000_module3_role_skill_thresholds`** — adds and backfills `RoleSkill.requiredScore` from proficiency labels and adds a 0–100 check. Count unknown labels that map to NULL and verify intended thresholds.
7. **`20261205120000_remove_unlisted_job_and_notification_modules`** — archive and drop migration; see Section 3. It depends on a code/deployment decision as well as schema and payload checks.
8. **`20261205130000_add_student_query_indexes`** — creates and validates five query indexes. Check exact index definitions and validity on the target before relying on the correction.
9. **`20261205140000_add_settings_preferences`** — adds three defaulted settings to `StudentProfile`. Confirm defaults match current product behavior.
10. **`20261205150000_reconcile_learning_resource_skill_relation`** — validates/copies the old resource-skill join table to Prisma's expected table, validates indexes/FKs, then drops the old relation. Compare pair counts and orphan handling on the exact target.
11. **`20261205151000_resume_analysis_legacy_compatibility`** — makes `sectionScore` nullable and normalizes list arrays; see Sections 1–2. Do not treat it as a repair for the historical checksum mismatch.

The [remediation design](./MIGRATION_REMEDIATION_DESIGN.md) describes prior disposable tests and known migration-specific hazards. For the real target, review the exact ledger state, preconditions, data effects, failure behavior, and postconditions for each file against a target-matched disposable branch. Do not infer safety from a fresh-database migration run.

## 5. Deployment gates

Keep deployment blocked until all gates below pass:

1. **Target identity:** independently verify Neon project, branch, database, and endpoint; separately verify that Vercel Production points to the same intended target. Do not print or store secret values in the report.
2. **Deployment artifact:** in Vercel, verify the linked repository, production branch, root directory/build settings, and exact deployed commit SHA. Compare that SHA's application code, Prisma schema, and migration files with the reviewed source. Do not infer the deployed commit from the local checkout or a preview deployment.
3. **Recovery point:** the Neon Console check found no pre-Phase-4 point in its current history window or snapshot list. Local files, Google Drive, OneDrive, and accessible GitHub Actions history yielded no candidate. Check the remaining owner-approved sources, including other developer machines and independent Neon exports, and verify any candidate can be restored in isolation. Record its restore identifier/time and evidence. A documentation page, later snapshot, or successful connection is not recovery evidence for the dropped fields.
4. **ResumeAnalysis decision:** verify recovered legacy values or formally accept that they cannot be recovered; define the exact approved target schema and preservation method.
5. **Archive and code scope:** repeat the live FK and source/archive count checks; verify archive conflicts and full-row reconciliation on an isolated clone; establish whether the nested worktree is deployable and remove/replace table reads before any source-table drop if needed.
6. **Pending-sequence rehearsal:** apply the exact 11-file sequence to a disposable database cloned from the target state. Capture before/after counts, schema, constraints, indexes, relation pairs, and failure/rollback results.
7. **History strategy:** obtain owner/database-operator approval for the applied-checksum mismatch and exact recovery procedure. Do not use `prisma migrate resolve`, edit `_prisma_migrations`, or rewrite historical SQL as a shortcut.
8. **Separate production authorization:** only after all previous gates, obtain explicit approval naming the exact target and migration set. Production auth smoke tests and deployment checks are separate gates; authenticated production flows remain unverified.

## Evidence boundaries

- **Verified in prior read-only preflight:** Neon connectivity/authentication, 15 applied / 11 pending / 0 failed ledger rows, checksum mismatch, source/archive counts, and physical `ResumeAnalysis` shape.
- **Verified in this review:** original-versus-current Phase 4 SQL differences from local Git history; current archive FK catalog graph in a PostgreSQL `READ ONLY` transaction; main-checkout versus nested-worktree code references.
- **Verified in Neon Console:** current production branch history begins 2026-12-09 06:13 (GMT+05:30); one non-expiring snapshot is dated 2026-10-18; neither reaches before the 2026-09-26 Phase 4 migration. The branch list shows current production on `main` at `2c853955fe52a64319ce477a06c4c48d01007a89`.
- **Verified in Vercel:** the `careerforgeai` Production deployment is on `main` at `2c853955fe52a64319ce477a06c4c48d01007a89`; the expected database, Neon Auth, cookie-secret, and site-origin variable names are present. Values were not inspected, so the actual endpoint/secret values remain unverified.
- **Verified in Neon Auth settings:** email/password signup and sign-in are enabled, signup verification is required by code, an email provider is configured, and `https://careerforge-ai-the-placement-tutor.vercel.app` is a trusted redirect domain.
- **Verified by direct Neon read-only query:** `User.neonAuthUserId` exists, `User.passwordHash` is nullable, and `User_neonAuthUserId_key` is valid and unique. The `20261018000000_neon_managed_auth` ledger entry is not marked applied. No user rows or values were queried.
- **Code change in this checkout:** registration now has an email-code verification and resend step for signups that do not establish a session. This change has not been deployed and has not been exercised against a real account.
- **Verified by direct Neon read-only query:** all seven legacy `ResumeAnalysis` columns are absent and the table contains two rows; no row values were retrieved.
- **Verified in this recovery search:** after excluding dependency trees, the nested worktree, and Prisma migration paths, the scanned local project ZIP contained no backup/dump/SQL candidate; targeted Google Drive and signed-in OneDrive searches and their Bin/Recycle bin checks found no relevant export; accessible GitHub Actions history begins 2026-10-18, with no backup workflow or artifacts in the sampled earliest runs.
- **Not verified:** other developers' machines, independent Neon exports outside the Console, whether the Vercel variable values target this exact Neon branch, actual archive payloads, authenticated production flows, or the exact post-migration schema on a target-matched clone.
- **No production mutation:** no migration, SQL write, ledger edit, branch creation, restore, or Vercel change was performed.
