# Phase 5B — Live Schema Compatibility

**Inspection:** 10 December 2026, 12:34 Asia/Kolkata (07:04 UTC).  
**Database:** neondb / neondb_owner, PostgreSQL 18.7.  
**Method:** SQL catalog and aggregate SELECTs in a read-only transaction, followed by rollback. No student-level values or migration log contents were read. Console branch identity is owner-supplied; see [identity and backup report](PHASE5B_NEON_IDENTITY_AND_BACKUP_REPORT.md).

## 1. Migration ledger

Production has **18 ledger rows**: 16 successful applied records and two rolled-back attempts. The two retry migrations are 20260925210000_complete_student_profile and 20260926153000_phase4_2_assessment_engine. There are no unfinished, currently failed or production-only migration names. Raw logs were not retrieved.

The repository has 27 migration directories: **16 applied, 11 pending**, with one checksum mismatch. The pending migrations are:

1. 20261018000000_neon_managed_auth
2. 20261203120000_career_intelligence_knowledge_base
3. 20261203140000_module3_skill_gap_integrity
4. 20261203143000_module3_declared_skill_levels
5. 20261203144500_module3_skill_gap_scores
6. 20261203150000_module3_role_skill_thresholds
7. 20261205120000_remove_unlisted_job_and_notification_modules
8. 20261205130000_add_student_query_indexes
9. 20261205150000_reconcile_learning_resource_skill_relation
10. 20261205151000_resume_analysis_legacy_compatibility
11. 20261210120000_github_portfolio_intelligence

The production ledger includes 20261205140000_add_settings_preferences even though earlier timestamped migrations remain pending. This is out-of-order history. Prisma's next deployment cannot be presumed safe from directory order alone; migration preconditions and the applied settings migration must be reconciled first.

## 2. Checksum mismatch

The mismatch remains for 20260926150140_phase4_assessment_engine. Production ledger checksum: ba38ef984ee46bb5c86279fbdd8f61439b5d73a48e6aaad35015e52f9a35845c. SHA-256 of the repository migration SQL: f53295f2dabe9658477dbdeefe341ff9dd395dd5345abb157dbdedcea1c9285f.

This means the checked-in SQL is not byte-identical to the SQL Prisma recorded when it applied the migration. The current production schema confirms the effect relevant to ResumeAnalysis: legacy score/feedback columns are absent, while sectionScore and updatedAt exist. Do not edit the ledger, rewrite the migration, or deploy this history until the applied SQL and current schema have been reconciled through a reviewed forward-only plan.

## 3. Live table inventory

The detailed live catalog query inspected the following application tables and joins. “Absent” means no table was found in public; it does not imply that an equivalent feature is absent elsewhere.

| Table / relation | Live result | Compatibility notes |
| --- | --- | --- |
| Project | Present, legacy columns only | id, title, description, difficulty, domain, technologies, requiredSkills, estimatedDuration, careerRoleId, createdAt, updatedAt. No canonicalKey, category, shortDescription, learning outcomes, prerequisites, portfolio value, source/verification metadata or repository/docs/dataset URLs. |
| ProjectRole | Absent | Multi-role project association unavailable. Legacy Project.careerRoleId is populated for all 10 projects. |
| CareerRole | Present, base fields only | id, title, domain, description, requiredSkills, createdAt, updatedAt. Enrichment/canonical metadata absent. |
| Skill | Present, base fields only | id, name, category, createdAt. aliases, description, technical flag and parent relation absent. |
| _CareerRoleRequiredSkills | Present | Legacy A/B relation with foreign keys and uniqueness; 787 rows. |
| RoleSkill | Absent | No richer requirement strength/proficiency records. |
| ProjectRecommendation | Present | Existing status and progress/evidence fields, with unique studentProfileId/projectId index. 25 rows exist. |
| DataSource / DatasetImport | Absent | Provenance/import ledger writes cannot work. |
| LearningResource / SkillRelation / _LearningResourceToSkill | Absent | Curated resource and prerequisite graph storage unavailable. |
| JobApplication / JobOpportunity / JobRecommendation / Notification | Present | These live tables are not represented by the current Prisma schema. Preserve them; a whole-schema diff that drops them is unsafe. |

Other prioritized workflow tables were checked for compatibility using the Phase 5A live-schema evidence and the Phase 5B aggregate queries. Those checks are listed separately below so they are not misrepresented as a new exhaustive DDL diff:

| Table | Verified live shape/result | Difference or limitation |
| --- | --- | --- |
| StudentProfile | Core profile fields, targetCareerId, targetDomain and profile collections exist. | mentorTone, recommendationFrequency and portfolioVisibility are absent. |
| StudentSkill | studentProfileId, skillId, level, yearsOfExperience and timestamps exist; level is NOT NULL. 57 rows, zero NULL level values. | Prisma nullable declaration is looser than production. Active writers must continue supplying UNASSESSED or another valid value. |
| CareerAnalysis | role/profile IDs, match percentage, nullable matched/missing/recommendation arrays and timestamps exist. 26 rows; all three arrays are non-NULL. | Analysis count is live aggregate; no individual data was read. |
| SkillGap | Legacy current-state fields and unique student/profile/role/skill key exist. | careerAnalysisId and numeric current/required/gap score columns are absent. |
| ResumeAnalysis | sectionScore is NOT NULL; matched/missing/detected skills, keywords, recommendations and atsScore are available. 2 rows; zero NULL sectionScore. | Legacy contentScore, feedback, keywordScore, overallScore, readabilityScore, skillsScore and structureScore are absent. Repository Prisma permits sectionScore NULL, so writers need a non-NULL value until compatibility migration is reviewed. |
| JobOpportunity / JobRecommendation / Notification | Tables present with 5 / 20 / 8 rows. | Pending cleanup migration will archive then drop source tables; see risk report. |

The 9 December compatibility audit reported these same StudentProfile, StudentSkill, CareerAnalysis, SkillGap and ResumeAnalysis constraints. Phase 5B's fresh query independently confirmed aggregate row/null facts where stated, while the complete column descriptions in that prior audit remain a cross-check rather than a new full constraint-by-constraint dump.

## 4. Catalog counts and integrity

| Production metric | Live result |
| --- | ---: |
| Projects | 10 |
| Project difficulty | HARD 5; MEDIUM 5 |
| Project careerRoleId populated | 10/10 |
| Project canonical keys | Column absent; coverage/duplicates cannot be queried |
| Project-role join rows | ProjectRole absent |
| CareerRole | 74 |
| Skill | 222 |
| Legacy role-skill links | 787 |
| Legacy project-skill links | 39 |
| ProjectRecommendation | 25: RECOMMENDED 23; COMPLETED 2 |
| JobOpportunity / JobRecommendation / Notification | 5 / 20 / 8 |

Integrity queries found zero orphan endpoints in legacy Project-Skill, CareerRole-Skill and StudentSkill-Skill relationships. ResumeAnalysis had 0/2 NULL sectionScore rows; StudentSkill had 0/57 NULL levels; CareerAnalysis had 0/26 NULL values across each of matchedSkills, missingSkills and recommendations.

Repository reference catalog (local files, not database values): 179 projects, 179 structured guides, 69 roles, 496 skills, 399 project-role links. Production therefore does not contain the canonical project catalog. Production has five more roles but 274 fewer skills than the repository reference. These catalogs need explicit ID/key reconciliation before seeding.

## 5. Pending migration risk review

The migration 20261205120000_remove_unlisted_job_and_notification_modules creates archive tables, takes ACCESS EXCLUSIVE locks, checks archive schemas and payload conflicts, copies all rows, checks copied rows, then drops JobApplication, JobRecommendation, JobOpportunity and Notification before commit. It is transactional and retains copied data in archive tables if it completes, but application-visible source tables disappear. Current live counts are 5 JobOpportunity, 20 JobRecommendation and 8 Notification; JobApplication count was not captured in this inspection. Any lock timeout/conflict aborts the transaction. Do not apply until archive access, retention, restore procedure, downstream references and user-facing product decision have been reviewed.

The GitHub Portfolio Intelligence migration is additive SQL, but its GitHubConnection and GitHubRepository prerequisites are not present in the Phase 5B target-table inventory/result. Its application readiness is therefore unverified; it must not be deployed based solely on its additive description.

Other pending migration SQL was reviewed offline (not executed):

| Migration(s) | Operation and data effect to account for |
| --- | --- |
| 20261018000000_neon_managed_auth | Makes User.passwordHash nullable and adds a unique Neon auth ID index. Existing password values are retained. |
| 20261203120000_career_intelligence_knowledge_base | Adds catalog columns and creates role/skill, project/role, resource, source and import tables/relations. No explicit row deletion/update in this file, but uniqueness/FK creation can fail on conflicts or inconsistent legacy IDs. |
| 20261203140000_module3_skill_gap_integrity | Adds SkillGap.careerAnalysisId, inserts role-skill mappings from legacy data, updates existing SkillGap association, drops the old unique index and creates a new snapshot key/FK. This transforms existing relationship semantics and requires checking duplicate/mapping outcomes first. |
| 20261203143000_module3_declared_skill_levels | Drops NOT NULL on StudentSkill.level. Schema relaxation; no row update. |
| 20261203144500_module3_skill_gap_scores | Adds numeric score columns. No existing row rewrite found in SQL. |
| 20261203150000_module3_role_skill_thresholds | Adds requiredScore and backfills RoleSkill values. Review backfill assumptions and NULL outcomes. |
| 20261205130000_add_student_query_indexes | Adds indexes; no row-content change. Verify migration guards and index-build locking/cost on production volume. |
| 20261205150000_reconcile_learning_resource_skill_relation | Reconciles/copies relation rows and can drop the legacy _LearningResourceSkills table. Verify source/target equality and that the old relation exists; with LearningResource absent in this production schema, prerequisite assumptions are unresolved. |
| 20261205151000_resume_analysis_legacy_compatibility | Makes sectionScore nullable, backfills NULL arrays with empty arrays, then sets those arrays NOT NULL. Live inspection found zero NULL sectionScore values across 2 rows; array NULL counts should be confirmed before applying, as this update changes existing values. |
| 20261210120000_github_portfolio_intelligence | Adds columns, indexes and GitHubFeaturedRepository with cascading foreign keys. Requires GitHubConnection and GitHubRepository tables, which were not verified in the Phase 5B result. |

The cleanup migration is the only pending script here that explicitly drops whole application tables. However, other migrations also perform data updates, replace uniqueness semantics, or drop a legacy relation table. Resolve out-of-order history and validate every precondition, row transformation, constraint, and backup/restore path before any deployment. None of these pending migrations ran during this inspection.

## 6. Readiness

**Live inspection: PASS WITH LIMITATIONS.**  
**Whole-schema compatibility: NOT READY.**  
**Production migration or catalog import: NOT READY.**

The production schema cannot accept the current hardened catalog importer. The importer needs DataSource, DatasetImport, RoleSkill, SkillRelation, ProjectRole, LearningResource and the catalog enrichment columns. It would also hit pre-existing-key collisions and must preserve 25 project recommendations on the 10 legacy projects. No import, migration or write was attempted.
