# Phase 5E — Migration Reconciliation Plan

**Prepared:** 2026-12-11  
**Target:** Neon `frosty-star-74114153` / `br-wild-violet-axlka2p6` (`neondb.public`)  
**Source Baseline:** Commit `b5834f7172e731847f91ebac4d97d9845530209d` (`main` = `origin/main` = Vercel Production)  
**Status:** DESIGN & RECONCILIATION SPECIFICATION ONLY — No `migrate resolve`, `migrate deploy`, DDL, or ledger edits executed.

---

## 1. Ledger Invariants to Preserve

- Production `_prisma_migrations` currently contains **18 rows**:
  - **16 finished rows** (`finished_at` non-null, `rolled_back_at` null), including `20261205140000_add_settings_preferences` (applied out-of-order at `2026-12-09T12:16:07.903Z`).
  - **2 rolled-back attempts** (`20260925210000_complete_student_profile` and `20260926153000_phase4_2_assessment_engine`, each followed by a resolved row with `applied_steps_count = 0`). **Do not delete or modify these historical rows.**

---

## 2. Phase 4 Historical Checksum Resolution (`20260926150140_phase4_assessment_engine`)

### Comparison Across Artifacts

| Artifact | SHA-256 | `ResumeAnalysis` Legacy Columns | `sectionScore` | 5 Arrays (`detectedSkills`, etc.) | `updatedAt` | Transaction |
| --- | --- | --- | --- | --- | --- | --- |
| **Original SQL (`4432e9b9`)** | `ba38ef984ee46bb5c86279fbdd8f61439b5d73a48e6aaad35015e52f9a35845c` (matches Neon ledger) | `DROP COLUMN` x7 | `INTEGER NOT NULL` (no default) | Nullable `TEXT[]` (no default) | `TIMESTAMP(3) NOT NULL` (no default) | Implicit |
| **Current SQL on `main` (`14b542dd`)** | `f53295f2dabe9658477dbdeefe341ff9dd395dd5345abb157dbdedcea1c9285f` | Retained (no `DROP COLUMN`) | `INTEGER` (nullable) | `TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[]` | Backfilled from `createdAt`, then `SET NOT NULL` | `BEGIN` / `COMMIT` |
| **Subsequent `20261205151000`** | `07624ee001e092eecb61735b1b0deb0468490ac0f112d1e3c4f36be138fa98ac` | Untouched | `DROP NOT NULL` | `SET DEFAULT ARRAY[]::TEXT[]`, backfill `NULL -> {}`, `SET NOT NULL` | Untouched | `BEGIN` / `COMMIT` |
| **Current `prisma/schema.prisma`** | — | Absent from Prisma model | `Int?` | `String[]` (required) | `DateTime @updatedAt` | — |
| **Live Neon `br-wild-violet-axlka2p6`** | Ledger = `ba38ef98...` | Absent (dropped Sep 26) | Nullable (`2` rows, `0` NULLs) | `NOT NULL DEFAULT ARRAY[]::text[]` (`0` NULLs) | `NOT NULL` (`2` rows) | — |

### Fresh-Database Replay Analysis

1. **If `4432e9b9` bytes were restored to `main`:**
   - On a **fresh empty database**, `init` → `4432e9b9` → `20261205151000` converges cleanly to the current `schema.prisma` (drops the 7 unused legacy columns, then `051510` relaxes `sectionScore` and adds `NOT NULL DEFAULT ARRAY[]::TEXT[]`).
   - **However**, on any **populated pre-Phase-4 database**, `4432e9b9` would **reintroduce destructive `DROP COLUMN` data loss** and fail with `NOT NULL` violations on `sectionScore`/`updatedAt`. It would also break the existing remediation contract tests in `tests/local/resume-analysis-migration-safety.spec.ts` and `tests/local/migration-remediation-contract.spec.ts`.
2. **If current `main` (`f53295f2`) is retained:**
   - Safe on both empty and populated databases; `20261205151000` converges `sectionScore` and the 5 arrays on all paths. (Fresh DBs retain the 7 ignored legacy columns unless a future forward migration explicitly drops them.)
   - On production (`br-wild-violet-axlka2p6`), `prisma migrate deploy` only deploys migrations absent from `_prisma_migrations`; it does not reject an already-applied historical checksum mismatch. Only `scripts/migration-preflight.mjs` blocks on `APPLIED_MIGRATION_CHECKSUM_MISMATCH`.

### Recommendation

- **Do NOT revert `20260926150140_phase4_assessment_engine/migration.sql` on `main` and do NOT edit `_prisma_migrations`.**
- Keep `ba38ef984ee46bb5c86279fbdd8f61439b5d73a48e6aaad35015e52f9a35845c` in production's `_prisma_migrations` intact as forensic proof of the Sep 26 execution.
- Record owner sign-off acknowledging that the 7 legacy columns were dropped on Sep 26 (`ba38ef98...`), with no pre-Sep-26 Neon backup available, and update `scripts/migration-preflight.mjs` (in a later authorized implementation phase) to recognize `ba38ef98...` as an explicitly owner-accepted legacy checksum for `20260926150140` on `frosty-star-74114153` once live `ResumeAnalysis` schema parity (`sectionScore` nullable, 5 arrays `NOT NULL DEFAULT ARRAY[]::text[]`) is verified.

---

## 3. Ordered Reconciliation Plan for the 10 History-Only Candidates

Execution of `prisma migrate resolve --applied <name>` is **STRICTLY DEFERRED** until independent backup verification, restore drill, and Phase 4 checksum sign-off are complete. When authorized, execute **one-by-one in strict dependency order below**, verifying the ledger row and live invariants after each step.

| Order | Migration & Deployed SHA-256 | Dependencies | Live DB Invariants & Data-Effect Verification | Preflight Checks Before `resolve --applied` | `resolve --applied`? | Unresolved Risks |
| --- | --- | --- | --- | --- | --- | --- |
| **1** | `20261018000000_neon_managed_auth`<br>`88464ed6f58d1ecb429bfc989c30574407fb7bcff2d8033fed9afae1c91904a9` | Prior applied migrations (`<= 20260928100000`) | `User.passwordHash` nullable (`2` NULLs); `User.neonAuthUserId` exists (`7` non-NULL); `User_neonAuthUserId_key` valid & unique (`0` duplicates). | Confirm `User` columns, nullability, and valid unique index; confirm `0` duplicate non-NULL `neonAuthUserId`. | **Yes** | Low (`User` table schema matches 100%). |
| **2** | `20261203120000_career_intelligence_knowledge_base`<br>`ffb20ec7d0327774e69e7632aa5f0ddee0d7d20fd6e0157372f24bb4a8199570` | Prior applied migrations | `Skill` (+4 cols, FK, idx), `CareerRole` (+10 cols, unique idx), `Project` (+11 cols, 2 idxs), `SkillRelation`, `RoleSkill`, `ProjectRole`, `LearningResource`, `DataSource`, `DatasetImport` all present. Note: `_LearningResourceSkills` superseded by `_LearningResourceToSkill` (step 8). | Verify column types/defaults/constraints on all 9 altered/created objects; verify `LearningResource = 0` (`DataSource = 0`, `DatasetImport = 0`). | **Yes** (paired in audit with step 8) | `_LearningResourceSkills` was replaced by `_LearningResourceToSkill`; provenance of exact intermediate DDL is unresolved, though 0 rows existed. |
| **3** | `20261203140000_module3_skill_gap_integrity`<br>`64296db448467c80fa38d9d29d252a4dd2c0195885b861246064d7800c918a7b` | **Requires Step 2** (`RoleSkill`) | `SkillGap.careerAnalysisId` exists; `SkillGap_careerAnalysisId_skillId_key` & FK exist; old `SkillGap_studentProfileId_careerRoleId_skillId_key` dropped; `RoleSkill` has **787** `LEGACY_ROLE_MAPPING_UNVERIFIED` rows (`2026-12-10 14:27:04.813`). | Confirm `SkillGap` indexes/FK; confirm `RoleSkill` count (`787`) matches `_CareerRoleRequiredSkills` (`787`) with `0` orphans. | **Yes** | Low (`SkillGap` currently has `0` rows). |
| **4** | `20261203143000_module3_declared_skill_levels`<br>`ff38faab9d601641dba9c0110eed43114949bcdeec79c7a230179e2634b178c0` | Prior applied migrations | `StudentSkill.level` `is_nullable = YES` (`57` rows, `0` NULLs). | Confirm `StudentSkill.level` nullability in `information_schema.columns`. | **Yes** | None. |
| **5** | `20261203144500_module3_skill_gap_scores`<br>`39c706b96ffc0ba8a982f2ea2cc44edc608041e8c2981bf01f6c42050b25a834` | `SkillGap` (`init`) | `SkillGap.currentScore`, `requiredScore`, `gapPoints` (`float8`, nullable) exist. | Confirm all 3 `float8` nullable columns exist on `SkillGap`. | **Yes** | None. |
| **6** | `20261203150000_module3_role_skill_thresholds`<br>`9235af530de6825d0c1de7cd99a6cc025771ad2b5b269ffd28483206d614f67a` | **Requires Steps 2 & 3** (`RoleSkill` + backfill) | `RoleSkill.requiredScore` (`float8`) exists; all **787** `BASIC` rows backfilled to `40`; `RoleSkill_requiredScore_range_check` CHECK constraint validated. | Confirm `RoleSkill_requiredScore_range_check` `convalidated=true`; confirm `0` rows have invalid/unexpected `requiredScore`. | **Yes** | None (`787/787` rows verified at `40`). |
| **7** | `20261205130000_add_student_query_indexes`<br>`7ce9127a7abfe06220b16d7eac774317de4e32d43563b1880937c2a28ce1fddc` | Base tables | All 5 non-unique btree indexes exist (`CareerAnalysis_profile_role_created_idx`, `LearningRoadmap_profile_role_status_updated_idx`, `Resume_profile_targetCareer_created_idx`, `ProjectRecommendation_profile_status_relevance_idx`, `AssessmentAttempt_profile_status_completed_idx`). | Run exact `pg_index` predicate/collation/opclass check (matching `migration-preflight.mjs` lines 149–202). | **Yes** | None (`indisvalid=true, indisready=true` verified). |
| **8** | `20261205150000_reconcile_learning_resource_skill_relation`<br>`cdb328e3d036cceabb651d3b30ae8745fb8febe14ea96dbffcd514e12ece6143` | **Requires Step 2** (`LearningResource`) | `_LearningResourceToSkill` (`A, B` TEXT NOT NULL), `_LearningResourceToSkill_AB_unique`, `_LearningResourceToSkill_B_index`, and both `CASCADE` FKs exist; `_LearningResourceSkills` absent (`0` rows). | Verify exact `A/B` column shapes, indexes, and `convalidated=true` FKs; document that `LearningResource = 0` so no link data was lost. | **Yes** (with provenance note) | Ambiguous how `_LearningResourceToSkill` was created (`051500` vs `db push`), though final schema & `0`-row state are verified. |
| **9** | `20261205151000_resume_analysis_legacy_compatibility`<br>`07624ee001e092eecb61735b1b0deb0468490ac0f112d1e3c4f36be138fa98ac` | **Requires Phase 4 decision** | `ResumeAnalysis.sectionScore` nullable (`2` rows, `0` NULLs); 5 arrays `NOT NULL DEFAULT ARRAY[]::text[]` (`0` NULLs). | Confirm `sectionScore` nullable and all 5 array defaults/NOT NULL constraints. | **Yes** (only after Phase 4 checksum sign-off) | Does *not* repair `20260926150140` checksum mismatch. |
| **10** | `20261210120000_github_portfolio_intelligence`<br>`4bd20e9e40636c99c9d231726aa4b7880c1a66d0b6d80bb9a19c236f6c8c9a0e` | Prior `GitHubConnection` & `GitHubRepository` | `GitHubConnection` (+5 cols, `2` rows), `GitHubRepository` (+11 cols + unique `(connectionId, repositoryId)`, `31` rows, `0` dupes), `GitHubFeaturedRepository` (table, 3 idxs, 2 `CASCADE` FKs, `0` rows). | Verify all columns/defaults, `0` duplicate `(connectionId, repositoryId)`, and valid FKs/indexes. | **Yes** | Low (schema matches 100%). |

---

## 4. Cleanup Migration Disposition (`20261205120000_remove_unlisted_job_and_notification_modules`)

- **Status:** **GENUINELY PENDING & BLOCKED** — **DO NOT** run `migrate resolve --applied` and **DO NOT** run `migrate deploy`.
- **Rationale:** Although `b5834f71` no longer uses `JobOpportunity`, `JobRecommendation`, `JobApplication`, or `Notification`, all 4 tables and **33 live rows** (`5 / 20 / 0 / 8`) remain in `neondb.public`. Keep this migration pending until the independent backup (`job-notification-33rows.sql`) is verified in a restore drill and the owner explicitly authorizes archiving/dropping or superseding these tables.
