# Phase 5E.2 Batch A evidence completion

**Scope:** Offline review of the 25 Batch A decisions using repository source, local reconciliation manifests, and the previously collected Phase 5D/5E.1 evidence. **No production connection, database write, migration, owner decision, ID change, or relationship change was made.**

## 1. Executive summary

Batch A contains 3 Project candidates, 5 production-only CareerRoles, and 17 Skills. The project review is now better supported than the original Batch A wording implied: Phase 5E.1 records that Phase 5D retrieved each production description and that its normalized SHA-256 matches the corresponding legacy seed description. The actual production description text is not serialized in the evidence manifest; the matching legacy seed text is available locally. This establishes legacy-fixture provenance, not identity with the newer canonical projects.

All three proposed Project mappings remain uncertain. Their scope is related, but their difficulty, hours, required skills, role breadth, and/or outcomes differ. The recommendation is `DEFER_REVIEW` for each until the owner decides whether those differences are acceptable enrichment or define a different project.

The five CareerRoles have distinct domain labels and role-specific skill bundles in `prisma/seed.mjs`; the reconciliation found no exact canonical title/alias candidate. This supports retaining them as independent identities. The recommendation is `KEEP_PRODUCTION_ROLE` for each after confirming the intended role scope. All 17 Skill decisions remain individual: the Excel conflict should be deferred; broad terms, misspellings, composite entries, and unclassified records should not be silently mapped, split, or removed.

The Batch A workbook was not edited. All 25 owner decisions remain `PENDING_OWNER_REVIEW` with blank rationales. Production import and Phase 5F remain blocked.

## 2. Project-by-project comparison

The project comparison uses Phase 5E.1's `proposedCanonicalComparison` and `proposedCanonicalDefinition`, the corresponding legacy records in `prisma/seed.mjs`, and `proposedCanonicalLearningGuide` in `phase5e1-project-evidence.json`. The learning guide uses a common implementation/validation/README framework; it does not supply missing production-specific objectives.

| Production ID and candidate | Legacy evidence | Canonical evidence | Identity assessment and recommendation |
| --- | --- | --- | --- |
| `project-data-analyst-sales-dashboard` → `sales-dashboard` | Sales Performance Dashboard; Data Analyst; MEDIUM; 18 hours; Python, SQL, Power BI; skills Python, SQL, Statistics, Power BI. Description: transform raw sales data into a documented dashboard with business questions, SQL queries, and visual findings. Five recommendation rows and four project-skill links. | Sales Analytics Dashboard; ANALYTICS; BEGINNER; 25 hours; skills Excel, SQL, Data Visualization, Dashboard Development; outcomes Sales KPIs, interactive charts, trend analysis. Primary role Data Analyst, with Data Visualization Specialist, BI Developer, and Business Analyst also associated. | Same sales-dashboard theme and primary role; measured skill overlap 25%. Difficulty and hours differ, and canonical prerequisites/skills shift toward Excel and dashboard-specific skills. **Recommend `DEFER_REVIEW`.** |
| `project-data-engineer-etl-pipeline` → `etl-pipeline` | Incremental ETL Pipeline; Data Engineer; HARD; 26 hours; Python, PostgreSQL, Docker; skills Python, SQL, ETL, PostgreSQL. Description: containerized ingestion, validation, PostgreSQL loading, and run outcomes. Two recommendations and four project-skill links. | ETL Data Pipeline; DATA_ENGINEERING; INTERMEDIATE; 40 hours; skills Python, ETL, Pandas, PostgreSQL, Airflow; outcomes working pipeline, data warehouse, automated scheduling. Primary role Data Engineer, with ETL Developer, Analytics Engineer, Big Data Engineer, Database Engineer, and Database Developer also associated. | Same broad ETL domain and primary role; measured skill overlap 60%. Canonical scope adds warehouse and scheduled orchestration; difficulty and hours differ. **Recommend `DEFER_REVIEW`.** |
| `project-data-scientist-churn-model` → `customer-churn-analysis` | Customer Churn Prediction; Data Scientist; HARD; 28 hours; Python, Pandas, Scikit-learn; skills Python, Statistics, Machine Learning, Pandas, Scikit-learn. Description: build/evaluate a churn classifier with feature analysis, reproducible experiments, and a concise model report. Three recommendations and five project-skill links. | Customer Churn Analysis; DATA_SCIENCE; INTERMEDIATE; 40 hours; skills Python, Pandas, Scikit-learn, Statistics, Data Visualization; outcomes churn model, feature analysis, business recommendations. Primary role Data Scientist, with Data Analyst, Product Analyst, Statistical Analyst, and Applied Data Scientist also associated. | Strongest measured skill overlap at 80%; title, domain, and outcomes align. The canonical project adds business recommendations and visualization, while difficulty and hours differ. No stable legacy-ID-to-canonical-key mapping was found. **Recommend `DEFER_REVIEW`; the overlap alone does not establish identity.** |

For all three, `productionEvidence.productionDescriptionWasRetrievedInPhase5d` is true and `hashMatchesLegacySeed` is true. The hash comparison normalizes Unicode, case, and whitespace. This verifies that the retrieved production description matches the legacy fixture text; it does not prove that a newer canonical project is the same record. The current evidence lacks production-side learning objectives, deliverables, and a stable ID crosswalk. The production description text itself is represented by its hash rather than stored in the manifest.

## 3. Five CareerRole identity assessments

The local seed declares a role-specific skill bundle and a domain for each role. The row-level reconciliation records no exact canonical title or documented alternative-title match and marks production descriptions unavailable. The local role bundle supports a meaningful domain identity, but is not a substitute for an authoritative production description.

| Production role | Declared domain | Preserved role-skill links | Other recorded references | Assessment / recommended owner action |
| --- | --- | ---: | --- | --- |
| Business Intelligence Analyst | Data and Analytics | 6 | None in the inspected counters | Independent BI scope is supported by its six-skill bundle; no defensible exact canonical alternative documented. Recommend `KEEP_PRODUCTION_ROLE`. |
| Cloud Security Engineer | Cybersecurity | 5 | 1 CareerAnalysis; 2 resume targets | Security specialization is distinct from general Cloud Engineer or Cybersecurity Analyst. Recommend `KEEP_PRODUCTION_ROLE`. |
| FinTech Engineer | FinTech | 5 | None in the inspected counters | Financial technology domain is explicitly named and the bundle includes payment gateways, API, SQL, Java, and security skills. Recommend `KEEP_PRODUCTION_ROLE`. |
| Game Developer | Game Development | 5 | None in the inspected counters | Game-specific bundle includes C#, C++, Unity, algorithms, and test automation. Recommend `KEEP_PRODUCTION_ROLE`. |
| Robotics Software Engineer | Embedded and Robotics | 6 | None in the inspected counters | Robotics/embedded scope is explicit and distinct from Embedded Systems Engineer or IoT Engineer. Recommend `KEEP_PRODUCTION_ROLE`. |

These are owner recommendations, not recorded decisions. Confirm each role's intended scope before selecting `KEEP_PRODUCTION_ROLE`; do not map one to a superficially similar canonical role to reduce the production-only count. Preserve the five IDs and every linked pair.

## 4. Seventeen Skill identity assessments

The canonical comparisons below are candidates to investigate, not mappings. The current canonical catalog is `prisma/data/skills/skills.json`. A similar name is not sufficient to merge records, change categories, or split a production value.

| Production Skill | Category | Existing use in the Phase 5D snapshot | Local candidate evidence | Assessment / recommendation |
| --- | --- | --- | --- | --- |
| `python data anlaysis dsa oop` | GENERAL | No recorded links | Resembles a composite of Python, data analysis, DSA, and OOP; the catalog has separate keys for these concepts. | Meaning and source intent unknown; do not split. `DEFER_REVIEW`. |
| `excel` | CAREER | 1 role-skill link (Data Analyst) | Proposed key `excel`; exact normalized alias/key match, but canonical name is Microsoft Excel and category is DATA_ANALYTICS. Conflicts with the other Excel ID. | Defer together with the other Excel record. |
| `cloud` | CAREER | 3 role links; 2 project links | Catalog contains `cloud-computing`, `cloud-security`, provider skills, and other narrower concepts. | Too broad to select a canonical concept from the label alone; category also differs. Defer; retain ID and five links. |
| `apis` | CAREER | 1 role link; 1 project link; 1 professional-evidence reference | Catalog includes REST API Development, API Design, API Security, API Testing, and other API skills. | Ambiguous scope. Defer; retain ID and references. |
| `networking` | CAREER | 2 role links; 2 project links | Catalog includes Networking Fundamentals, Computer Networks, Network Administration, Network Security, and protocol-specific skills. | Ambiguous scope. Defer; retain ID and four links. |
| `security` | CAREER | 1 role link; 1 project link | Catalog has Information Security plus application, network, API, and cloud security skills. | Too broad for a safe one-to-one mapping. Defer; retain ID and two links. |
| `data anlaysis` | GENERAL | 1 StudentSkill; 1 professional-evidence reference | `Exploratory Data Analysis` is a possible narrower concept; the spelling and intended breadth are unresolved. | Verify source value and intent. Do not auto-correct. Defer. |
| `dsa` | GENERAL | 1 StudentSkill; 1 professional-evidence reference | Canonical catalog has separate Data Structures and Algorithms entries; no single DSA key was found. | Could be an abbreviation for a pair or a broader course concept. Do not split; defer. |
| `oops` | GENERAL | 1 StudentSkill; 1 professional-evidence reference | Canonical `oop` is Object-Oriented Programming and has aliases `oop` and `object oriented`; `oops` is not a listed alias. | Likely typo is not confirmed. Verify source; defer without changing stored spelling. |
| `vibe coding` | GENERAL | 1 StudentSkill; 1 professional-evidence reference | No exact canonical key or alias found. | Intent/taxonomy fit unknown. Defer; retain. |
| `ml basics` | GENERAL | 1 StudentSkill; 1 professional-evidence reference | `ml-fundamentals` / Machine Learning Fundamentals is the closest catalog concept. | Plausible candidate, but not exact and the stored category differs. Defer pending owner confirmation. |
| `seaborn` | GENERAL | 1 StudentSkill; 1 professional-evidence reference | No Seaborn entry found in the canonical skill catalog. | Library skill may be appropriate, but there is no existing canonical target. Keep pending; do not invent one in this phase. |
| `sckit learn` | GENERAL | 1 StudentSkill; 1 professional-evidence reference | Canonical `scikit-learn` lists alias `scikit learn`; production spelling is `sckit learn` (missing an `i`). | Likely typo, but not a normalized exact alias match; category differs. Defer pending source confirmation. |
| `arithmetic` | CAREER | 4 question links; 2 professional-evidence references | `prisma/seed.mjs` has a separate aptitude-skill map entry for `arithmetic`; no matching canonical entry in `skills.json`. | Preserve as aptitude-domain identity pending schema/owner policy. Do not force into catalog. |
| `reasoning` | CAREER | 5 question links; 1 professional-evidence reference | Separate aptitude-skill map entry exists in `prisma/seed.mjs`; no matching canonical entry in `skills.json`. | Preserve as aptitude-domain identity pending schema/owner policy. Do not force into catalog. |
| `fdsfds` | PROFESSIONAL | 2 professional-evidence references | No canonical candidate or recognizable meaning found. | Invalid-looking value; inspect source evidence with an authorized owner. Do not delete or rewrite. Defer. |
| `Microsoft Excel` | DATA_ANALYTICS | 6 role-skill links | Exact canonical name/category match to `excel`; however, both Excel production IDs propose that same canonical key. | Defer together with `excel`; preserve this ID and all six links. |

Relationship counts above come from the extracted reconciliation snapshot. They do not establish usage meaning or permit deleting records. In particular, the zero-link composite still remains an identified production row; zero counted links are not an owner decision.

## 5. Excel conflict analysis

Phase 5E.1's `phase5e1-excel-skill-analysis.json` identifies an unresolved collision:

- `cmuh4b9ye0002oe0wid11ubr9` is named `excel`, category CAREER, and links to Data Analyst once. Its proposed canonical key is `excel` by a normalized key/alias match, but the canonical category is DATA_ANALYTICS.
- `seed-skill-4172da3f-c5b2-48f7-adf1-2dc4c195c968` is named Microsoft Excel, category DATA_ANALYTICS, and links to six roles. It exactly matches the canonical name/category.
- Both rows propose the same canonical key. The two IDs have different formats and histories; format does not prove duplicate identity.
- The inspected manifest reports no StudentSkill, SkillGap, Question, GitHub, LinkedIn, professional-evidence, or project links for either Excel row. The Phase 5E.1 evidence says that row-level production fields such as descriptions, aliases, parentSkillId, and full association records are not available in this evidence package.

**Recommendation:** use `DEFER_REVIEW` for both Excel decisions. Preserve both production IDs and all seven role-skill associations. Do not merge or map both automatically. A future read-only, identity-verified inspection can retrieve only the missing fields and pair details required by the Phase 5E.1 evidence request.

## 6. Relationship preservation audit

The authoritative production snapshot remains: 10 Projects, 25 ProjectRecommendations (23 `RECOMMENDED`, 2 `COMPLETED`), 74 CareerRole IDs, 222 Skill IDs, 787 role-skill pairs, and 39 project-skill pairs. Batch A's three Projects reference 10 recommendations and 13 project-skill links in total. Its five roles each have 5–6 role-skill links; the two Excel Skill IDs together have 7 role-skill links. These are overlapping views of relationship rows and must not be added as if they were distinct global pairs.

The preservation policy continues to require original IDs, relationship endpoints, recommendation foreign keys, statuses, and timestamps to remain attached. The 2 completed recommendations must stay completed. Phase 5E.2 relationship decisions cover all 787 role-skill pairs and all 39 project-skill pairs; this report does not change those decisions.

## 7. Missing evidence register

1. **Projects:** stable ID crosswalk; actual production description text in the evidence package (the earlier retrieved text is represented by a matching hash); production learning objectives/deliverables; confirmation whether difficulty, hour, skill, and role differences are intentional enrichment.
2. **CareerRoles:** production descriptions and authoritative intended scope for the five roles; no exact canonical title/alias candidate is documented.
3. **Excel:** identity policy for two IDs sharing `excel`; production descriptions, aliases, parent IDs, and complete association pairs are absent from the current package.
4. **Broad Skills:** intended definitions for `cloud`, `apis`, `networking`, `security`, `data anlaysis`, `dsa`, `ml basics`, and `arithmetic`/`reasoning` across the canonical skill and aptitude taxonomies.
5. **Questionable entries:** source confirmation for `oops`, `sckit learn`, `data anlaysis`, `python data anlaysis dsa oop`, `vibe coding`, and `fdsfds`; no spelling repair or composite splitting is authorized here.
6. **Audit detail:** row-level association endpoints for any future decision that could affect meaning or identity. Aggregate counts are useful for preservation but cannot explain why a student or content row references a Skill.

## 8. Exact supported owner decision values

`scripts/build-phase5e-owner-review.mjs` defines the supported choices recorded in the Phase 5E register:

| Entity | Allowed values |
| --- | --- |
| PROJECT | `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_LEGACY`, `DEFER_REVIEW` |
| CAREER_ROLE | `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_ROLE`, `DEFER_REVIEW` |
| SKILL | `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, `DEFER_REVIEW` |

These are allowed owner-decision labels in the reconciliation package. The builder and validator do not apply them to production or implement migration semantics. `PENDING_OWNER_REVIEW` is the initial status, not an allowed final decision. A selected label therefore records owner direction only; it does not itself authorize import, merge, deletion, or ID replacement.

## 9. Recommended owner actions

- Defer all three Project mappings until the owner explicitly accepts the attribute differences or obtains additional evidence. Do not infer that hash equality means canonical identity.
- Retain all five production-only CareerRoles with their existing IDs and linked pairs if the owner confirms these are intended supported domains; do not map them to near-name roles.
- Defer both Excel Skills together and retain their two IDs and seven links until alias/identity policy is explicit.
- For Skills with an obvious catalog candidate (`ml basics`, `sckit learn`, `oops`, `data anlaysis`, or `dsa`), use the candidate only to guide evidence review; retain pending status until meaning and category are confirmed.
- Retain broad or unexplained Skills and all their links while the owner decides. No delete/merge/correction is recommended from aggregate evidence alone.

## 10. Validation and remaining blockers

- Batch A still contains exactly 25 distinct decisions; every row remains `PENDING_OWNER_REVIEW`; production IDs and decision IDs are unchanged.
- All production relationship counts remain accounted for by the Phase 5D/5E evidence; this task changed no source manifest or workbook CSV.
- Phase 5E and Phase 5E.1 integrity validators pass, and the Phase 5E.2 workbook validator confirms all 1,133 decisions remain present once, pending, and with resolvable evidence pointers.
- No Prisma client, production connection, migration, seed, or importer was run for this report.

**Phase status:** evidence completion for Batch A is complete at the local evidence level, with the missing fields above still unresolved. **Batch A is ready for manual owner review with limitations. Phase 5F remains blocked** until explicit decisions are recorded and validated, missing identity evidence is resolved where needed, and the separate migration-history, target-identity, backup/recovery, and production-safety prerequisites are met.

## Source artifacts

- `prisma/data/reconciliation/phase5e1-project-evidence.json` — project-by-project evidence and comparisons (`/records/0` through `/records/2`).
- `prisma/data/reconciliation/phase5e1-excel-skill-analysis.json` — both Excel records and missing evidence (`/records/0` and `/records/1`).
- `prisma/data/reconciliation/phase5d-roles.json` — production role records (`/productionRecords/17`, `/21`, `/36`, `/40`, `/61`).
- `prisma/data/reconciliation/phase5d-skills.json` — production Skill records and relationship counts.
- `prisma/data/reconciliation/phase5d-role-skill-relationships.json` — 787 preserved role-skill pairs.
- `prisma/data/reconciliation/phase5d-projects.json` and `phase5d-project-recommendations.json` — project IDs and 25 recommendation rows.
- `prisma/data/reconciliation/phase5e-project-decisions.json`, `phase5e-role-decisions.json`, and `phase5e-skill-decisions.json` — pending decisions and exact allowed values.
- `prisma/data/reconciliation/phase5e-owner-decision-register.json` — authoritative 1,133-decision register.
- `prisma/data/skills/skills.json` and `prisma/seed.mjs` — local canonical skill catalog, role bundles/domains, project seed text, and separate aptitude-skill map.
