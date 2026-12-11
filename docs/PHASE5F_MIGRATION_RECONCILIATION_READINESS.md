# Phase 5F — Migration Reconciliation Readiness

**Date:** 2026-12-11  
**Target:** Neon `frosty-star-74114153` / `br-wild-violet-axlka2p6` (`neondb.public`)  
**Baseline:** `b5834f7172e731847f91ebac4d97d9845530209d` (`main` = `origin/main`)  
**Ledger:** `18` rows (`16` finished, `2` rolled-back attempts `20260925210000` & `20260926153000` preserved)

---

## Ten History-Only Reconciliation Candidates (Revalidated)

All 10 candidates have **Missing** ledger status in `_prisma_migrations`, valid live indexes (`indisvalid = true, indisready = true`), and validated live constraints (`convalidated = true`). None were resolved during Phase 5F.

| Seq | Migration | Exact Deployed SQL SHA-256 | Preceding Deps | Live DB Effects, Constraints, Indexes & Data Invariants | Ambiguous / Incomplete Evidence | Eligible? (Gated on Restore Drill & Owner Sign-Off) |
| --- | --- | --- | --- | --- | --- | --- |
| **1** | `20261018000000_neon_managed_auth` | `88464ed6f58d1ecb429bfc989c30574407fb7bcff2d8033fed9afae1c91904a9` | Applied `<= 092810` | `User.passwordHash` nullable (`2` NULLs); `User.neonAuthUserId` present (`7` non-NULL, `0` dupes); `User_neonAuthUserId_key` valid & unique. | None. | **Eligible** (after recovery gate) |
| **2** | `20261203120000_career_intelligence_knowledge_base` | `ffb20ec7d0327774e69e7632aa5f0ddee0d7d20fd6e0157372f24bb4a8199570` | Applied `<= 092810` | `Skill` (+4 cols, FK, idx), `CareerRole` (+10 cols, unique idx), `Project` (+11 cols, 2 idxs), `SkillRelation`, `RoleSkill`, `ProjectRole`, `LearningResource`, `DataSource`, `DatasetImport` all present (`0` rows except `RoleSkill`). | `_LearningResourceSkills` absent (superseded by `_LearningResourceToSkill` in #8). | **Eligible** (paired with #8) |
| **3** | `20261203140000_module3_skill_gap_integrity` | `64296db448467c80fa38d9d29d252a4dd2c0195885b861246064d7800c918a7b` | **#2** (`RoleSkill`) | `SkillGap.careerAnalysisId`, `SkillGap_careerAnalysisId_skillId_key`, `SkillGap_careerAnalysisId_fkey` present; old unique idx dropped; `SkillGap = 0`; `RoleSkill = 787` (`LEGACY_ROLE_MAPPING_UNVERIFIED`, `787/787` match `_CareerRoleRequiredSkills`). | None. | **Eligible** (after #2) |
| **4** | `20261203143000_module3_declared_skill_levels` | `ff38faab9d601641dba9c0110eed43114949bcdeec79c7a230179e2634b178c0` | Applied `init` | `StudentSkill.level` `is_nullable = YES` (`57` rows, `0` NULLs). | None. | **Eligible** |
| **5** | `20261203144500_module3_skill_gap_scores` | `39c706b96ffc0ba8a982f2ea2cc44edc608041e8c2981bf01f6c42050b25a834` | Applied `init` | `SkillGap.currentScore`, `requiredScore`, `gapPoints` (`float8`, nullable) present (`0` rows). | None. | **Eligible** |
| **6** | `20261203150000_module3_role_skill_thresholds` | `9235af530de6825d0c1de7cd99a6cc025771ad2b5b269ffd28483206d614f67a` | **#2 & #3** | `RoleSkill.requiredScore` (`float8`) present; `787/787` `BASIC` rows = `40` (`0` non-40); `RoleSkill_requiredScore_range_check` validated. | None. | **Eligible** (after #2 & #3) |
| **7** | `20261205130000_add_student_query_indexes` | `7ce9127a7abfe06220b16d7eac774317de4e32d43563b1880937c2a28ce1fddc` | Base tables | All 5 btree indexes (`CareerAnalysis_profile_role_created_idx`, `LearningRoadmap_profile_role_status_updated_idx`, `Resume_profile_targetCareer_created_idx`, `ProjectRecommendation_profile_status_relevance_idx`, `AssessmentAttempt_profile_status_completed_idx`) valid & ready. | None. | **Eligible** |
| **8** | `20261205150000_reconcile_learning_resource_skill_relation` | `cdb328e3d036cceabb651d3b30ae8745fb8febe14ea96dbffcd514e12ece6143` | **#2** (`LearningResource`) | `_LearningResourceToSkill` (`A, B` TEXT NOT NULL), unique AB, idx B, 2 `CASCADE` FKs present (`0` rows); `_LearningResourceSkills` absent; `LearningResource = 0` rows. | Exact creation mechanism (`051500` vs `db push`) unprovable from OIDs, but `0` rows existed. | **Eligible** (after #2) |
| **9** | `20261205151000_resume_analysis_legacy_compatibility` | `07624ee001e092eecb61735b1b0deb0468490ac0f112d1e3c4f36be138fa98ac` | **Phase 4 decision** | `ResumeAnalysis.sectionScore` nullable (`2` rows, `0` NULLs); 5 arrays `NOT NULL DEFAULT ARRAY[]::text[]` (`0` NULLs). | Blocked only by Phase 4 owner sign-off. | **Eligible** (after Phase 4 sign-off) |
| **10** | `20261210120000_github_portfolio_intelligence` | `4bd20e9e40636c99c9d231726aa4b7880c1a66d0b6d80bb9a19c236f6c8c9a0e` | Applied `0927120540` | `GitHubConnection` (+5 cols, `2` rows), `GitHubRepository` (+11 cols + unique `(connectionId, repositoryId)`, `31` rows, `0` dupes), `GitHubFeaturedRepository` (table, 3 idxs, 2 FKs, `0` rows). | None. | **Eligible** |

### 33-Record Cleanup Migration (`20261205120000_remove_unlisted_job_and_notification_modules`)
- **Deployed SHA-256:** `00f63b6c8f602b1ffef333fde8f5b76d11ae0ef66869762c742d7a9d42bf2e45`.
- **Status:** **BLOCKED / GENUINELY PENDING** — `JobOpportunity` (`5`), `JobRecommendation` (`20`), `JobApplication` (`0`), and `Notification` (`8`) remain intact and backed up in `job-notification-33rows.sql`. Do not run until live restore drill passes and owner approves archiving/dropping.
