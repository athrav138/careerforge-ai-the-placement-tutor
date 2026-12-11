# Production Career Role Seed Verification

Date: 2026-12-09 (Asia/Kolkata)

## Target confirmation

- Local configuration reported `NEON_BRANCH=production` and `NEON_BRANCH_ID=br-wild-violet-axlka2p6`.
- A read-only query to the configured database returned database `neondb`, schema `public`, and Neon branch ID `br-wild-violet-axlka2p6`. The configured and live branch IDs matched.
- The existing Neon Console record in `MIGRATION_RECONCILIATION_RECOVERY_PLAN.md` identifies the default `production` branch with Git branch `main` at commit `2c853955fe52a64319ce477a06c4c48d01007a89`.
- No connection credentials were recorded here.

## Before and after counts

| Data | Before | After | Evidence |
| --- | ---: | ---: | --- |
| CareerRole rows | 10 | 74 | Before count is reconstructed from the pre-seed plan (10 preserved, 64 to add) and the final count (74); after count was queried directly. |
| Skill rows | 45 | 222 | Before count is derived from the final count minus 177 rows with IDs created by this seed. The pre-seed run did not separately query the total. |
| Role-skill links | 43 | 787 | The 43 preserved links match the original seed definition for the 10 original roles; the 744 links for added roles were checked against the catalog. After count was queried directly. |

The earlier dry run did not save a complete database snapshot. Therefore, the skill and link baselines above are derived from the successful insert totals and current rows, not independent pre-write count queries.

## Catalog and preservation checks

- The local catalog contains 74 roles: the 69-role canonical dataset and five additional titles.
- The post-seed database contains 74 roles. The 64 new role IDs use the expected seed IDs.
- All 64 new roles match the local catalog's title, domain, description, and full skill mapping set. Their 744 links match exactly.
- The 10 original role IDs remain present. Their current mappings match all 43 skill links in the original `HEAD:prisma/seed.mjs` seed definition.
- The seed writes only inserted missing skills, inserted missing roles, and inserted links for those new role IDs. It contains no update or delete operation for existing roles or mappings.
- The database contains 222 skills, including 177 rows created with the `seed-skill-` ID prefix. A case-insensitive duplicate-name check returned zero. All 74 roles have mappings.
- Final read-only database query: 74 roles, 222 skills, 787 role-skill links, and zero roles without links.

## Preserved execution log summary

Pre-seed dry run:

```text
Career-role seed plan: 74 catalog entries, 10 existing rows preserved, 64 rows to add.
Additional role titles outside the 69-role dataset: Business Intelligence Analyst, Cloud Security Engineer, Robotics Software Engineer, Game Developer, FinTech Engineer
Would add: Mobile Developer, Business Analyst, AI Engineer, Security Analyst, Penetration Tester, SOC Analyst, Security Engineer, Site Reliability Engineer, QA Engineer, Network Engineer, System Administrator, Embedded Developer, AI Researcher, Data Visualization Specialist, API Developer, Database Administrator, IoT Engineer, System Architect, Technical Writer, Software Engineer, Application Developer, Software Architect, Android Developer, iOS Developer, Flutter Developer, React Native Developer, BI Developer, Product Analyst, Statistical Analyst, Applied Data Scientist, ETL Developer, Analytics Engineer, Big Data Engineer, Applied AI Engineer, Generative AI Engineer, AI Application Developer, MLOps Engineer, NLP Engineer, Computer Vision Engineer, Deep Learning Engineer, Information Security Analyst, Vulnerability Assessment Analyst, Application Security Engineer, Cloud Architect, Cloud Developer, Platform Engineer, Infrastructure Engineer, Network Administrator, Network Security Engineer, Linux System Administrator, Database Developer, Database Engineer, Software Test Engineer, Automation Test Engineer, Performance Test Engineer, Embedded Systems Engineer, IoT Developer, Blockchain Developer, AR/VR Developer, Business Intelligence Analyst, Cloud Security Engineer, Robotics Software Engineer, Game Developer, FinTech Engineer
Would add 177 missing canonical Skill rows.
```

Failed write attempts (all returned non-zero and rolled back):

```text
P2022: Skill.aliases does not exist in the current database.
P2022: CareerRole.alternativeTitles does not exist in the current database.
P2028: Transaction not found after the sequential insert attempt exceeded the interactive transaction lifetime.
```

After each failure, a read-only dry run continued to show 10 existing rows and 64 rows to add. No migration was run.

Successful role-only seed:

```text
Career-role seed plan: 74 catalog entries, 10 existing rows preserved, 64 rows to add.
Added 64 CareerRole rows; preserved 10 existing rows and their IDs and mappings.
```

The final read-only checks confirmed the counts and catalog relationships above.

Sanitized final query result:

```json
{
  "branch_config": "production",
  "branch_id_matches_live_database": true,
  "role_count": 74,
  "skill_count": 222,
  "seeded_skill_count": 177,
  "role_skill_mappings": 787,
  "roles_without_mappings": 0,
  "new_roles_matching_catalog": 64,
  "new_role_mappings_matching_catalog": 744,
  "original_roles_matching_original_seed_ids_and_mappings": 10,
  "duplicate_skill_names": 0
}
```

## Separate database status

This verification covers the career-role seed only. The migration checksum discrepancy, pending migrations, and independent backup concern recorded in `MIGRATION_RECONCILIATION_RECOVERY_PLAN.md` remain unresolved. No migration was executed as part of this seed or verification.
