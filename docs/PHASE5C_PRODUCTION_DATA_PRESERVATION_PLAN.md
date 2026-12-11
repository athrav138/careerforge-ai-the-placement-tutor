# Phase 5C — Production Data Preservation and Reconciliation Plan

**Status:** DESIGN ONLY — no production connection or data changes. Counts come from Phase 5B live aggregates and historical sanitized seed verification; row-level mapping keys were not captured in Phase 5B.

## Preservation invariants

1. Keep all ten legacy Project primary keys. Never delete/recreate a project that has recommendations.
2. Keep all 25 ProjectRecommendation rows, their IDs, project/profile foreign keys, statuses, dates, URLs, summaries, and skill evidence unchanged. In particular preserve the 2 COMPLETED and 23 RECOMMENDED rows as-is; do not synthesize progress for the latter.
3. Preserve all 74 CareerRole rows, 222 Skill rows and 787 legacy `_CareerRoleRequiredSkills` pairs. Do not force counts to 69 or 496 by deleting existing rows.
4. Preserve all 39 legacy `_ProjectRequiredSkills` pairs and existing `Project.requiredSkills` arrays. Reconcile copies before any normalization; do not treat an array and a join row as interchangeable without verifying their values.
5. Never use cascading Project/Role/Skill deletes for catalog retirement. Deprecate or mark unmapped records while references exist.

## Legacy projects

Phase 5B established 10 rows with no canonicalKey column, all having a legacy careerRoleId; 25 recommendations reference those project rows. A historical report described them as matching the old seed fixture set, but Phase 5B did not collect production IDs/titles, so the following are candidate correspondences from `prisma/seed.mjs`, not verified row-level matches:

| Candidate seed ID | Seed title | Phase 5C classification |
| --- | --- | --- |
| project-data-analyst-sales-dashboard | Sales Performance Dashboard | Candidate legacy fixture; exact production ID/title not re-read |
| project-data-scientist-churn-model | Customer Churn Prediction | Candidate legacy fixture; canonical equivalence not established |
| project-data-engineer-etl-pipeline | Incremental ETL Pipeline | Candidate legacy fixture; canonical equivalence not established |
| project-full-stack-job-tracker | Job Application Tracker | Candidate legacy fixture; canonical equivalence not established |
| project-backend-api-platform | Secure REST API Platform | Candidate legacy fixture; canonical equivalence not established |
| project-frontend-accessible-dashboard | Accessible Analytics Dashboard | Candidate legacy fixture; canonical equivalence not established |
| project-ml-engineer-model-service | Model Inference Service | Candidate legacy fixture; canonical equivalence not established |
| project-cloud-engineer-deployment | Cloud Deployment Blueprint | Candidate legacy fixture; canonical equivalence not established |
| project-devops-ci-pipeline | Continuous Delivery Pipeline | Candidate legacy fixture; canonical equivalence not established |
| project-cybersecurity-security-audit | Web Security Audit Lab | Candidate legacy fixture; canonical equivalence not established |

Do not classify any candidate as an exact match from title similarity. Before mapping, a separately authorized read-only query should retrieve only Project.id, canonicalKey (after schema exists), title, description hash, role ID and role/skill link counts; aggregate recommendation counts grouped by project ID are sufficient to plan impact and avoid student attributes. Compare stable source references, dataset provenance, description/content, domain and role/skill mappings. No personal data or recommendation content is needed.

**Interim disposition for all ten:** preserve as legacy-only and block key assignment until their actual IDs and content have been reconciled. This is a safety classification under current evidence, not a final product decision that they can never match canonical projects.

Recommended disposition for each legacy row after review:

- **Exact canonical match:** keep its Project.id, set canonicalKey to the reviewed source key, and enrich in place only after an immutable before/after diff. This keeps all ProjectRecommendation FKs intact.
- **Equivalent but not provably identical:** require a signed-off mapping manifest from canonicalKey to existing Project.id; set key on that row only if unique and semantically accurate. Never auto-map on title alone.
- **Legacy-only:** keep the row and key NULL, identify it as legacy/deprecated through a non-destructive state if the app needs that distinction; leave recommendations accessible.
- **Duplicate/ambiguous:** retain every row and all recommendation links. Block canonical import of that key until the owner decides whether a separately designed redirect/alias model is needed. No merge/delete in the import.

`ProjectRole` has no live counterpart and the current knowledge-base migration creates it without a backfill. A reviewed migration should copy each non-NULL `Project.careerRoleId` to one ProjectRole row with `isPrimary=true`, preserve all IDs, verify 10/10 primary mappings, then permit additional secondary roles. Do not clear legacy careerRoleId during the transition. For all existing 39 project-skill relation pairs, copy and reconcile pair equality before changing or dropping any legacy representation.

## Roles

Phase 5B production count is 74; the canonical role source is 69. The historical `PRODUCTION_CAREER_ROLE_SEED_VERIFICATION.md` reports that the 74-row production set matched a 74-entry seed catalog consisting of the 69-role canonical dataset plus five extra titles, and lists these extra titles: Business Intelligence Analyst, Cloud Security Engineer, Robotics Software Engineer, Game Developer, FinTech Engineer. On that historical evidence, no role was reported as production-only relative to the full 74-entry seed catalog, and none of the 69 canonical titles was reported as repository-only. It reports 64 roles were inserted by the seed and ten earlier IDs retained. This is historical evidence, not a Phase 5B stable canonical-key/ID comparison; the five are extra relative to the canonical `roles.json`, not necessarily absent from all repository source.

Preserve the five non-canonical role records as legacy/extra roles with stable IDs and mappings. For the 69 canonical roles, use a reviewed mapping manifest keyed by canonical role key to existing CareerRole.id. Historical seed verification suggests canonical title/domain/description/skill mappings match for 64 added rows; current canonical identity and all 10 retained legacy rows still need key-level reconciliation. Do not create duplicate roles simply because canonicalKey is initially NULL.

The 787 `_CareerRoleRequiredSkills` mappings must remain intact. The pending Module 3 migration seeds RoleSkill from both `CareerRole.requiredSkills` arrays and the legacy join using UNION/DISTINCT, defaulting importance/proficiency and marking source `LEGACY_ROLE_MAPPING_UNVERIFIED`. Review the two sources for pair differences first; preserve the old join after migration until count-and-pair reconciliation is complete. Do not present the backfilled BASIC/IMPORTANT defaults as verified labor-market requirements.

## Skills

The live count is 222 versus 496 in the canonical skill file. The historical role-seed report says 177 existing rows have `seed-skill-` IDs and 45 pre-existing rows, but it does not provide a complete live name-to-canonical-key mapping. Therefore exact production-only and repository-only skill lists are **unknown** from the collected evidence.

Before import, obtain a privacy-safe schema/data manifest containing skill id, name, category and relation counts, then compare normalized names, documented aliases, known external IDs and parent/hierarchy data. Produce explicit one-to-one and many-to-one mapping decisions; flag duplicate normalized names and conflicting categories. Keep all old IDs because StudentSkill, SkillGap, Question, GitHub/LinkedIn evidence and project/role relationships may reference them. For exact matches, preserve existing IDs and attach canonical metadata. Create new rows only for canonical concepts not already represented. Never replace IDs or delete “extra” skills based only on count.

## ProjectRecommendation continuity

Before any canonical key assignment or project edit, capture a backup/export with the 25 recommendation IDs and their project IDs/status/progress fields under restricted handling; a DB-native recovery point is also required. The import must not upsert ProjectRecommendation. Validate all 25 source FKs before and after; assert statuses remain exactly 2 COMPLETED and 23 RECOMMENDED unless later authorized user activity changes them. A source project mapped to an existing project retains the existing primary key; recommendation rows are never reparented as part of the catalog import.

## Required owner decisions

- Confirm whether each legacy project stays visible and whether any exact/equivalent canonical mapping is acceptable.
- Decide how the five additional role titles should appear in catalog UI and source data.
- Approve role/skill alias and identity mappings after row-level read-only comparison.
- Decide long-term deprecation behavior for unmatched legacy catalog entries.
- Approve retention of archived job/notification tables separately; they are not disposable catalog data.

## Separate job/notification cleanup impact

This pending migration is unrelated to catalog support and should be postponed or changed to non-destructive deprecation after checking whether any other deployed branch has applied the file. Static search of current `src` found no references to JobApplication, JobOpportunity, JobRecommendation or Notification; this does not establish that currently deployed production code or external consumers no longer use them.

The migration takes ACCESS EXCLUSIVE locks on the four sources and archive tables. It checks source/archive column name, ordinal position, type, underlying type and nullability; checks for conflicting same-ID payloads; copies all source rows with SELECT * (no WHERE filter); verifies each source row has an identical archive payload; then drops the source tables in one explicit transaction. The 5/20/8 reported source counts are preserved as row payloads if all checks pass. JobApplication count is UNKNOWN and must be queried with COUNT(*) before any future decision; do not estimate it. The migration does not return that data to the application and therefore is not a feature-preserving change.

`CREATE TABLE ... LIKE ... INCLUDING ALL` recreates table properties and indexes, including primary/unique indexes, but PostgreSQL LIKE does not copy source foreign-key constraints. Thus the archive holds IDs and row values but does not preserve equivalent referential enforcement. A restore is technically possible from copied rows, but it requires a reviewed schema/constraint recreation plan and correct restore order. The source tables' indexes and constraints are removed with the source; archive indexes are separate copies. No explicit records are filtered out, but any pre-existing same-ID/different-payload archive row aborts the transaction. Archive tables remain after commit and their access/retention is not specified by the migration.

Recommended disposition: postpone the pending migration. If all deployed targets are proven not to have applied it, consider replacing its pending implementation with a reversible, documented deprecation that keeps source tables. If any target has applied it, do not rewrite that history; use a separate forward-only compatibility/recovery design. In either case require product-owner approval, JobApplication count, archive verification, external-consumer review and a restore drill.

No mapping was written, no data was imported, and no production query was run in Phase 5C.
