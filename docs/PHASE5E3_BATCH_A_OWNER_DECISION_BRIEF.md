# Phase 5E.3 — Batch A owner decision brief

**Purpose:** Prepare the 25 Batch A owner choices using the Phase 5E.2 evidence. This brief recommends review actions; it does not record a decision for the owner or authorize reconciliation execution.

**Status:** All 25 decisions remain `PENDING_OWNER_REVIEW`; all 1,133 package decisions remain pending. No production database connection, writes, migrations, imports, merges, or deletions were performed. Historical Phase 5D, 5E, and 5E.1 evidence was not edited.

## Executive summary

Batch A contains 3 Projects, 5 CareerRoles, and 17 Skills. No proposed mapping should be auto-approved. The three project rows have production description hash evidence confirming provenance from the legacy seed, but their canonical identity remains a domain judgment because scope, outcomes, difficulty, time, skills, and role breadth differ. The five roles have separate seeded domains and skill bundles, supporting retention as production identities. The 17 Skill rows include an unresolved two-ID Excel collision, broad concepts, possible misspellings, a composite-looking label, aptitude concepts, and an unexplained value.

Recommended owner actions:

- **Defer (3):** all project mappings.
- **Retain as independent role (5):** recommend `KEEP_PRODUCTION_ROLE`, subject to the owner's confirmation of intended scope.
- **Defer together (2):** both Excel Skills until their identity/alias policy is decided.
- **Defer for meaning or category evidence (15):** all other production-only Skills. Some have plausible catalog neighbors, but none should be rewritten or split from aggregate evidence.

The existing Batch A CSV is sufficient as the decision worksheet: it has each ID, pending field, blank rationale, evidence pointer, and preservation count. This brief adds decision-by-decision pros, cons, uncertainty, allowed choices, and consequences; no second worksheet is needed.

## Decision model: supported values and actual effects

The exact value sets below are defined by `scripts/build-phase5e-owner-review.mjs` and copied into the Phase 5E decision register. `scripts/validate-phase5e-owner-review.mjs` checks that decisions start pending and that recommendations belong to the allowed set. The validator does not execute a decision.

| Entity | Exact supported values | What the repository implements today |
| --- | --- | --- |
| PROJECT | `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_LEGACY`, `DEFER_REVIEW` | Values are recorded as owner-review choices. No importer/migration effect is implemented by these values. An approval is not a production write. `KEEP_LEGACY` expresses retention intent; it does not run a retention migration. |
| CAREER_ROLE | `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_ROLE`, `DEFER_REVIEW` | Values are review labels only. `KEEP_PRODUCTION_ROLE` expresses that the production identity should remain; the package does not execute that action. |
| SKILL | `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, `DEFER_REVIEW` | Values are review labels only. `KEEP_PRODUCTION_SKILL` expresses that the production identity should remain; the package does not execute that action. |

`PENDING_OWNER_REVIEW` is an initial status, not a final decision value. The code does not define a state transition, FK rewrite, merge, deletion, conflict-resolution procedure, or operational effect for `APPROVE_MAPPING`, `REJECT_MAPPING`, or `DEFER_REVIEW`. Do not interpret any of them as permission to write production. The global preservation policy still requires original IDs and relationship endpoints to remain intact.

Each item below repeats its exact allowed set for convenient review. For every item, the owner fields are intentionally unchanged: **Owner decision:** `PENDING_OWNER_REVIEW`; **Owner rationale:** blank.

## A. Projects — domain judgment (3)

### 1. Sales Performance Dashboard

- **Decision ID:** `P5E-PROJECT-project-data-analyst-sales-dashboard`
- **Production ID / name:** `project-data-analyst-sales-dashboard` / Sales Performance Dashboard
- **Proposed identity:** `sales-dashboard` / Sales Analytics Dashboard
- **Supporting evidence:** Phase 5E.1 says the Phase 5D production description was retrieved and its normalized hash matches the legacy seed fixture. Both concern sales dashboards and the primary role is Data Analyst. Five recommendations and four project-skill links are counted. The canonical outputs are Sales KPIs, interactive charts, and trend analysis.
- **Evidence against identity:** Legacy item is MEDIUM and 18 hours; canonical is BEGINNER and 25 hours. Legacy skills are Python, SQL, Statistics, and Power BI; canonical skills are Excel, SQL, Data Visualization, and Dashboard Development. Reported skill overlap is 25%. The canonical project also associates three additional roles, and the outcomes do not establish the same brief.
- **Uncertainty:** Hash equality answers provenance, not canonical identity. No stable legacy ID-to-canonical key crosswalk exists. The manifest stores the production description hash, while the legacy seed text is available locally; production-specific learning objectives are not captured.
- **Relationship impact:** Preserve Project ID, 5 recommendation references/statuses/timestamps, and 4 Project-Skill links.
- **Exact allowed values:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_LEGACY`, `DEFER_REVIEW`.
- **Recommended action:** `DEFER_REVIEW` pending owner judgment on whether the differences are acceptable enrichment or a different learning experience.
- **Current owner fields:** `PENDING_OWNER_REVIEW`; rationale blank.
- **Decision effect:** Recording the label would express owner intent only; the repository does not apply it to a database.
- **Evidence:** `phase5e1-project-evidence.json#/records/0`; `phase5e-project-decisions.json` record for this decision; legacy seed in `prisma/seed.mjs`.

### 2. Incremental ETL Pipeline

- **Decision ID:** `P5E-PROJECT-project-data-engineer-etl-pipeline`
- **Production ID / name:** `project-data-engineer-etl-pipeline` / Incremental ETL Pipeline
- **Proposed identity:** `etl-pipeline` / ETL Data Pipeline
- **Supporting evidence:** Retrieved production description hash matches the legacy seed. Both concern ETL and use Data Engineer as primary role. Five canonical outcomes concern a working pipeline, warehouse, and automated scheduling. Two recommendations and four project-skill links are counted.
- **Evidence against identity:** Legacy is HARD and 26 hours; canonical is INTERMEDIATE and 40 hours. Legacy skills emphasize Python, SQL, ETL, PostgreSQL, and Docker; canonical skills include Python, ETL, Pandas, PostgreSQL, and Airflow. Reported overlap is 60%. The canonical role list is broader and introduces a warehouse/scheduling scope not explicit in the seed description.
- **Uncertainty:** Provenance is supported; identity is not. No stable crosswalk exists, and the available production-specific learning objectives/deliverables are missing.
- **Relationship impact:** Preserve Project ID, 2 recommendation references/statuses/timestamps, and 4 Project-Skill links.
- **Exact allowed values:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_LEGACY`, `DEFER_REVIEW`.
- **Recommended action:** `DEFER_REVIEW` until the owner accepts or rejects the scope and difficulty change.
- **Current owner fields:** `PENDING_OWNER_REVIEW`; rationale blank.
- **Decision effect:** Owner-review label only; no migration/import behavior exists for it.
- **Evidence:** `phase5e1-project-evidence.json#/records/1`; matching Phase 5E Project decision; legacy seed in `prisma/seed.mjs`.

### 3. Customer Churn Prediction

- **Decision ID:** `P5E-PROJECT-project-data-scientist-churn-model`
- **Production ID / name:** `project-data-scientist-churn-model` / Customer Churn Prediction
- **Proposed identity:** `customer-churn-analysis` / Customer Churn Analysis
- **Supporting evidence:** Retrieved production description hash matches the legacy seed. Names, churn domain, and Data Scientist primary role align. This is the strongest of the three on skill overlap at 80%. Canonical outcomes include a churn model and feature analysis. Three recommendations and five project-skill links are counted.
- **Evidence against identity:** Legacy is HARD and 28 hours; canonical is INTERMEDIATE and 40 hours. Legacy brief promises reproducible experiments and a concise model report; canonical adds business recommendations and Data Visualization. Canonical role associations are broader. No stable ID crosswalk exists.
- **Uncertainty:** Strong thematic evidence still does not show the same learning experience. The evidence does not establish whether added outcomes, role breadth, and changed difficulty are enrichment or a different project.
- **Relationship impact:** Preserve Project ID, 3 recommendation references/statuses/timestamps, and 5 Project-Skill links.
- **Exact allowed values:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_LEGACY`, `DEFER_REVIEW`.
- **Recommended action:** `DEFER_REVIEW`; 80% overlap is not enough to infer equivalence.
- **Current owner fields:** `PENDING_OWNER_REVIEW`; rationale blank.
- **Decision effect:** Owner-review label only; no production action follows from it.
- **Evidence:** `phase5e1-project-evidence.json#/records/2`; matching Phase 5E Project decision; legacy seed in `prisma/seed.mjs`.

## B. CareerRoles — retain distinct identities (5)

The five role records have no exact canonical title or documented alias candidate, and their production descriptions are unavailable in the extracted role manifest. `prisma/seed.mjs` nevertheless declares each as a named role with an explicit domain and tailored skill bundle. That is positive evidence for a legitimate independent role, not proof of current business requirements. The recommended `KEEP_PRODUCTION_ROLE` remains an owner choice.

### 4. Business Intelligence Analyst

- **Decision ID / production ID:** `P5E-ROLE-seed-business-intelligence-analyst` / `seed-business-intelligence-analyst`
- **Proposed identity:** None; production-only.
- **Supporting evidence:** Domain Data and Analytics; seed bundle is SQL, Power BI, Data Modeling, Microsoft Excel, Tableau, and Data Visualization; 6 role-skill links.
- **Evidence against a forced mapping:** No exact canonical title or documented alternative-title match. No production description is in the role manifest.
- **Uncertainty:** Owner must confirm scope and whether the role should remain supported.
- **Relationship impact:** Preserve role ID and all 6 pairs; no other references reported in the snapshot.
- **Exact allowed values:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_ROLE`, `DEFER_REVIEW`.
- **Recommended action:** `KEEP_PRODUCTION_ROLE` after scope confirmation; do not map to BI Developer or Business Analyst based on title similarity.
- **Current owner fields:** `PENDING_OWNER_REVIEW`; rationale blank.
- **Decision effect:** The choice expresses retention intent; no code applies it.
- **Evidence:** `phase5e-role-decisions.json#/records/17`; corresponding Phase 5D role; role bundle in `prisma/seed.mjs`.

### 5. Cloud Security Engineer

- **Decision ID / production ID:** `P5E-ROLE-seed-cloud-security-engineer` / `seed-cloud-security-engineer`
- **Proposed identity:** None; production-only.
- **Supporting evidence:** Domain Cybersecurity; skill bundle includes Information Security, Cloud Security, Networking Fundamentals, Linux, and Identity and Access Management; 5 role-skill links.
- **Evidence against a forced mapping:** No exact title/alias candidate. General Cloud Engineer or Cybersecurity Analyst would not capture the explicit cloud-security specialization. Production description unavailable.
- **Uncertainty:** Confirm the role's intended scope; one CareerAnalysis and two resume-target references are counted.
- **Relationship impact:** Preserve role ID, 5 role-skill pairs, CareerAnalysis reference, and 2 resume-target references.
- **Exact allowed values:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_ROLE`, `DEFER_REVIEW`.
- **Recommended action:** `KEEP_PRODUCTION_ROLE` after owner scope confirmation.
- **Current owner fields:** `PENDING_OWNER_REVIEW`; rationale blank.
- **Decision effect:** Retention intent only; no database effect implemented.
- **Evidence:** `phase5e-role-decisions.json#/records/21`; corresponding Phase 5D role; seed bundle in `prisma/seed.mjs`.

### 6. FinTech Engineer

- **Decision ID / production ID:** `P5E-ROLE-seed-fintech-engineer` / `seed-fintech-engineer`
- **Proposed identity:** None; production-only.
- **Supporting evidence:** Domain FinTech; seed bundle includes Java, REST API Development, SQL, Information Security, and Payment Gateways; 5 role-skill links.
- **Evidence against a forced mapping:** No exact title or alias candidate. A generic backend role would not prove the same financial-domain scope. Production description unavailable.
- **Uncertainty:** Confirm intended role scope; no other references were counted in the snapshot.
- **Relationship impact:** Preserve role ID and all 5 pairs.
- **Exact allowed values:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_ROLE`, `DEFER_REVIEW`.
- **Recommended action:** `KEEP_PRODUCTION_ROLE` after owner scope confirmation.
- **Current owner fields:** `PENDING_OWNER_REVIEW`; rationale blank.
- **Decision effect:** Retention intent only; no code applies it.
- **Evidence:** `phase5e-role-decisions.json#/records/36`; corresponding Phase 5D role; seed bundle in `prisma/seed.mjs`.

### 7. Game Developer

- **Decision ID / production ID:** `P5E-ROLE-seed-game-developer` / `seed-game-developer`
- **Proposed identity:** None; production-only.
- **Supporting evidence:** Domain Game Development; seed bundle includes C#, C++, Unity, Algorithms, and Test Automation; 5 role-skill links.
- **Evidence against a forced mapping:** No exact title/alias candidate. No production description is in the role manifest.
- **Uncertainty:** Confirm intended role scope; no other references were counted in the snapshot.
- **Relationship impact:** Preserve role ID and all 5 pairs.
- **Exact allowed values:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_ROLE`, `DEFER_REVIEW`.
- **Recommended action:** `KEEP_PRODUCTION_ROLE` after owner scope confirmation.
- **Current owner fields:** `PENDING_OWNER_REVIEW`; rationale blank.
- **Decision effect:** Retention intent only; no code applies it.
- **Evidence:** `phase5e-role-decisions.json#/records/40`; corresponding Phase 5D role; seed bundle in `prisma/seed.mjs`.

### 8. Robotics Software Engineer

- **Decision ID / production ID:** `P5E-ROLE-seed-robotics-software-engineer` / `seed-robotics-software-engineer`
- **Proposed identity:** None; production-only.
- **Supporting evidence:** Domain Embedded and Robotics; skill bundle includes Python, C++, Robotics, Embedded Systems, Computer Vision, and Linux; 6 role-skill links.
- **Evidence against a forced mapping:** No exact title/alias candidate. Embedded Systems Engineer or IoT Engineer are neighboring but not equivalent by evidence. Production description unavailable.
- **Uncertainty:** Confirm intended scope; no other references were counted in the snapshot.
- **Relationship impact:** Preserve role ID and all 6 pairs.
- **Exact allowed values:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_ROLE`, `DEFER_REVIEW`.
- **Recommended action:** `KEEP_PRODUCTION_ROLE` after owner scope confirmation.
- **Current owner fields:** `PENDING_OWNER_REVIEW`; rationale blank.
- **Decision effect:** Retention intent only; no code applies it.
- **Evidence:** `phase5e-role-decisions.json#/records/61`; corresponding Phase 5D role; seed bundle in `prisma/seed.mjs`.

## C. Skills — conflict, domain judgment, and unverified input (17)

For all Skills below, exact allowed values are `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, and `DEFER_REVIEW`. Owner decision remains `PENDING_OWNER_REVIEW`; rationale remains blank. The “implementation effect” for each is the same: the package records a review label only; it does not change a Skill row or association.

### 9. `python data anlaysis dsa oop` — composite-looking input

- **Decision ID / production ID:** `P5E-SKILL-cmuh37vd90003basocg5ehkmw` / `cmuh37vd90003basocg5ehkmw`; category GENERAL; no canonical key proposed.
- **Supporting evidence:** Label contains recognizable Python, data analysis, DSA, and OOP-like fragments.
- **Evidence against a mapping:** The canonical catalog stores these as different skills; no exact name, alias, or key match. No downstream references are counted.
- **Uncertainty / impact:** It may be a multi-skill phrase, user-entered text, or one intended skill; zero links does not authorize deletion. Preserve the ID.
- **Recommended action:** `DEFER_REVIEW`; seek source intent. Do not split the row.
- **Evidence:** `phase5e-skill-decisions.json#/records/0`; Phase 5D Skill row; `prisma/data/skills/skills.json`.

### 10. `excel` — first side of Excel collision

- **Decision ID / production ID:** `P5E-SKILL-cmuh4b9ye0002oe0wid11ubr9` / `cmuh4b9ye0002oe0wid11ubr9`; category CAREER; proposed key `excel` / Microsoft Excel (DATA_ANALYTICS).
- **Supporting evidence:** Normalized alias/key match; one role link, to Data Analyst.
- **Evidence against a mapping:** Stored category differs from canonical category. A second production ID proposes the same canonical key and has an exact name/category match.
- **Uncertainty / impact:** Alias, duplicate identity, and distinct-concept interpretations remain possible. Preserve the ID and its one role-skill link.
- **Recommended action:** `DEFER_REVIEW` together with the other Excel decision.
- **Evidence:** `phase5e1-excel-skill-analysis.json#/records/0`; `phase5e-skill-decisions.json#/records/3`.

### 11. `cloud` — broad term

- **Decision ID / production ID:** `P5E-SKILL-cmuh4bs8c000goe0wbife4425` / same; category CAREER; no canonical key proposed.
- **Supporting evidence:** Catalog includes `cloud-computing`, `cloud-security`, and provider-specific AWS/Azure/GCP skills.
- **Evidence against a mapping:** The term does not identify which cloud concept; candidate categories/meanings differ. No exact match was found.
- **Uncertainty / impact:** 3 role links and 2 project links depend on this Skill. Preserve all 5.
- **Recommended action:** `DEFER_REVIEW`; require a definition and link-context review.
- **Evidence:** `phase5e-skill-decisions.json#/records/12`; `prisma/data/skills/skills.json`.

### 12. `apis` — broad term

- **Decision ID / production ID:** `P5E-SKILL-cmuh4c1m9000moe0wtk7dmhoc` / same; category CAREER; no canonical key proposed.
- **Supporting evidence:** Catalog has REST API Development, API Design, API Security, API Testing, and related concepts.
- **Evidence against a mapping:** No evidence selects one of those meanings; no exact match was found.
- **Uncertainty / impact:** Preserve 1 role link, 1 project link, and 1 professional-evidence reference.
- **Recommended action:** `DEFER_REVIEW` pending intended definition.
- **Evidence:** `phase5e-skill-decisions.json#/records/16`; `prisma/data/skills/skills.json`.

### 13. `networking` — broad term

- **Decision ID / production ID:** `P5E-SKILL-cmuh4cj9i000yoe0w4dowf5qp` / same; category CAREER; no canonical key proposed.
- **Supporting evidence:** Catalog has Networking Fundamentals, Computer Networks, Network Administration, Network Security, and protocol-level entries.
- **Evidence against a mapping:** These are not interchangeable; no exact match was found.
- **Uncertainty / impact:** Preserve 2 role links and 2 project links.
- **Recommended action:** `DEFER_REVIEW` pending definition and relationship context.
- **Evidence:** `phase5e-skill-decisions.json#/records/21`; `prisma/data/skills/skills.json`.

### 14. `security` — broad term

- **Decision ID / production ID:** `P5E-SKILL-cmuh4cvw50016oe0whqq52eyl` / same; category CAREER; no canonical key proposed.
- **Supporting evidence:** Catalog has Information Security and narrower API, network, application, and cloud security entries.
- **Evidence against a mapping:** The production label gives no scope; no exact match was found.
- **Uncertainty / impact:** Preserve 1 role link and 1 project link.
- **Recommended action:** `DEFER_REVIEW` pending scope confirmation.
- **Evidence:** `phase5e-skill-decisions.json#/records/24`; `prisma/data/skills/skills.json`.

### 15. `data anlaysis` — misspelled/broad term

- **Decision ID / production ID:** `P5E-SKILL-cmuh5473i0037nikgge55pexn` / same; category GENERAL; no canonical key proposed.
- **Supporting evidence:** `Exploratory Data Analysis` (`eda`) is a possible narrower catalog neighbor.
- **Evidence against a mapping:** It is misspelled and may mean a broader concept than exploratory analysis; no exact alias match.
- **Uncertainty / impact:** Preserve 1 StudentSkill and 1 professional-evidence reference.
- **Recommended action:** `DEFER_REVIEW`; confirm original entry intent before correcting spelling or mapping.
- **Evidence:** `phase5e-skill-decisions.json#/records/25`; `prisma/data/skills/skills.json`.

### 16. `dsa` — abbreviation with multiple concepts

- **Decision ID / production ID:** `P5E-SKILL-cmuh5483c003anikgbv0jxstw` / same; category GENERAL; no canonical key proposed.
- **Supporting evidence:** Catalog has distinct `data-structures` and `algorithms` entries.
- **Evidence against a mapping:** No single DSA key or evidence for choosing one or both concepts.
- **Uncertainty / impact:** Preserve 1 StudentSkill and 1 professional-evidence reference. Do not split.
- **Recommended action:** `DEFER_REVIEW` until the abbreviation's intended meaning is confirmed.
- **Evidence:** `phase5e-skill-decisions.json#/records/26`; `prisma/data/skills/skills.json`.

### 17. `oops` — possible typo, unverified

- **Decision ID / production ID:** `P5E-SKILL-cmuh54934003dnikgwl2gm6fc` / same; category GENERAL; no canonical key proposed.
- **Supporting evidence:** Catalog has Object-Oriented Programming (`oop`) with aliases `oop` and `object oriented`.
- **Evidence against a mapping:** `oops` is not a listed alias; spelling alone does not establish intent.
- **Uncertainty / impact:** Preserve 1 StudentSkill and 1 professional-evidence reference.
- **Recommended action:** `DEFER_REVIEW` pending source confirmation; do not rewrite to OOP.
- **Evidence:** `phase5e-skill-decisions.json#/records/27`; `prisma/data/skills/skills.json`.

### 18. `vibe coding` — taxonomy question

- **Decision ID / production ID:** `P5E-SKILL-cmuh549yt003gnikgml8x48x2` / same; category GENERAL; no canonical key proposed.
- **Supporting evidence:** The source value is present as a production Skill.
- **Evidence against a mapping:** No exact canonical key or alias was found; its inclusion as a skill is a product-taxonomy judgment.
- **Uncertainty / impact:** Preserve 1 StudentSkill and 1 professional-evidence reference.
- **Recommended action:** `DEFER_REVIEW` until the owner confirms whether it belongs in this taxonomy.
- **Evidence:** `phase5e-skill-decisions.json#/records/28`; `prisma/data/skills/skills.json`.

### 19. `ml basics` — plausible catalog neighbor

- **Decision ID / production ID:** `P5E-SKILL-cmuh54c54003mnikgyxoluejg` / same; category GENERAL; no canonical key proposed.
- **Supporting evidence:** `ml-fundamentals` / Machine Learning Fundamentals is the closest named catalog concept.
- **Evidence against a mapping:** No exact alias match; production category differs from canonical AI_ML category.
- **Uncertainty / impact:** Preserve 1 StudentSkill and 1 professional-evidence reference.
- **Recommended action:** `DEFER_REVIEW` pending confirmation that fundamentals is the intended scope.
- **Evidence:** `phase5e-skill-decisions.json#/records/30`; `prisma/data/skills/skills.json`.

### 20. `seaborn` — catalog gap

- **Decision ID / production ID:** `P5E-SKILL-cmuh54fwt003ynikgsab5bejk` / same; category GENERAL; no canonical key proposed.
- **Supporting evidence:** It is a recognizable Python visualization library name, but no Seaborn entry exists in the current canonical catalog.
- **Evidence against a mapping:** No current canonical target or alias is available.
- **Uncertainty / impact:** Preserve 1 StudentSkill and 1 professional-evidence reference.
- **Recommended action:** `DEFER_REVIEW`; do not create a canonical record in this phase.
- **Evidence:** `phase5e-skill-decisions.json#/records/32`; `prisma/data/skills/skills.json`.

### 21. `sckit learn` — likely misspelling, not exact alias

- **Decision ID / production ID:** `P5E-SKILL-cmuh54h7a0041nikgrujyz8z5` / same; category GENERAL; no canonical key proposed.
- **Supporting evidence:** Canonical Scikit-learn (`scikit-learn`) has alias `scikit learn`; intended term may be the library.
- **Evidence against a mapping:** Stored value is `sckit learn`, which is not the listed alias, and category differs from canonical DATA_SCIENCE.
- **Uncertainty / impact:** Preserve 1 StudentSkill and 1 professional-evidence reference; verify source spelling and intent.
- **Recommended action:** `DEFER_REVIEW`; do not auto-correct.
- **Evidence:** `phase5e-skill-decisions.json#/records/33`; `prisma/data/skills/skills.json`.

### 22. `arithmetic` — aptitude taxonomy

- **Decision ID / production ID:** `P5E-SKILL-cmuiiu91400172cxncp0lb7l2` / same; category CAREER; no canonical key proposed.
- **Supporting evidence:** `prisma/seed.mjs` separately declares `arithmetic` in `aptitudeSkills`; 4 question links and 2 professional-evidence references are counted.
- **Evidence against a mapping:** No matching canonical entry exists in `prisma/data/skills/skills.json`; the separate aptitude map indicates a different taxonomy context.
- **Uncertainty / impact:** Preserve all 4 question links and both professional-evidence references.
- **Recommended action:** `DEFER_REVIEW` until owner confirms whether aptitude concepts should stay outside the canonical Skill catalog or have a deliberate mapping.
- **Evidence:** `phase5e-skill-decisions.json#/records/34`; `prisma/seed.mjs`; `prisma/data/skills/skills.json`.

### 23. `reasoning` — aptitude taxonomy

- **Decision ID / production ID:** `P5E-SKILL-cmuiiucoo001a2cxnkq9ovqzd` / same; category CAREER; no canonical key proposed.
- **Supporting evidence:** `prisma/seed.mjs` separately declares `reasoning` in `aptitudeSkills`; 5 question links and 1 professional-evidence reference are counted.
- **Evidence against a mapping:** No matching canonical catalog entry; no reason to force an aptitude concept into a different Skill identity.
- **Uncertainty / impact:** Preserve all 5 question links and the professional-evidence reference.
- **Recommended action:** `DEFER_REVIEW` pending taxonomy policy.
- **Evidence:** `phase5e-skill-decisions.json#/records/36`; `prisma/seed.mjs`; `prisma/data/skills/skills.json`.

### 24. `fdsfds` — potentially invalid value

- **Decision ID / production ID:** `P5E-SKILL-cmuyfro8b0003v2o1mubs6rp2` / same; category PROFESSIONAL; no canonical key proposed.
- **Supporting evidence:** The row has 2 professional-evidence references.
- **Evidence against a mapping:** No recognizable meaning, exact canonical match, or alias is documented.
- **Uncertainty / impact:** The source value may be invalid, but evidence does not identify the two references' semantics. Preserve ID and both references; do not delete or rename.
- **Recommended action:** `DEFER_REVIEW` and request authorized source-context review.
- **Evidence:** `phase5e-skill-decisions.json#/records/42`; corresponding Phase 5D Skill row.

### 25. `Microsoft Excel` — exact candidate, blocked by shared key

- **Decision ID / production ID:** `P5E-SKILL-seed-skill-4172da3f-c5b2-48f7-adf1-2dc4c195c968` / same; category DATA_ANALYTICS; proposed key `excel`.
- **Supporting evidence:** Exact normalized name and exact category match the canonical Microsoft Excel Skill; six role-skill links.
- **Evidence against immediate approval:** The other production ID `cmuh4b9ye0002oe0wid11ubr9` also proposes `excel`, but has a different category and a different role link. The repository has not specified whether two production IDs can remain aliases of one canonical concept or how their IDs/FKs would be handled.
- **Uncertainty / impact:** This row has the strongest isolated name/category evidence, but the pairwise collision prevents a safe independent approval. Preserve its ID and all six role links.
- **Recommended action:** `DEFER_REVIEW` together with the other Excel row; decide the identity/alias policy before mapping either.
- **Evidence:** `phase5e1-excel-skill-analysis.json#/records/1`; `phase5e-skill-decisions.json#/records/87`.

## Recommendation classification

| Review class | Decisions | Summary |
| --- | --- | --- |
| Strong isolated canonical evidence, but conflict-blocked | Microsoft Excel Skill (Decision 25) | Exact name/category match, but shares a proposed key with Decision 10. Defer both. |
| Conflicting identity evidence | Both Excel Skills (Decisions 10 and 25) | Alias/name/category/usage differences require an explicit identity policy. |
| Owner domain judgment | Three Projects (Decisions 1–3) | Provenance is established; canonical project equivalence is not. |
| Retention supported, owner scope confirmation required | Five CareerRoles (Decisions 4–8) | Explicit domains and skill bundles support independent identities; production descriptions are absent. |
| Additional meaning/category evidence required | `cloud`, `apis`, `networking`, `security`, `data anlaysis`, `dsa`, `oops`, `ml basics`, `sckit learn` | Catalog neighbors exist, but intent or category is unresolved. |
| Taxonomy, composite, or input validity question | `python data anlaysis dsa oop`, `vibe coding`, `seaborn`, `arithmetic`, `reasoning`, `fdsfds` | Do not split, add, delete, or map without source/policy evidence. |

No row is recommended for automatic approval. “Strong isolated canonical evidence” is not equivalent to an approved owner decision.

## Preservation requirements and impact

The verified snapshot contains 10 Projects, 25 ProjectRecommendations (23 `RECOMMENDED`, 2 `COMPLETED`), 74 CareerRole IDs, 222 Skill IDs, 787 role-skill pairs, and 39 project-skill pairs. Preserve every original ID and relationship endpoint. Keep all 25 recommendation IDs, original Project FKs, statuses, and timestamps; both completed rows must remain completed. The three Batch A Projects account for 10 recommendations and 13 project-skill links. The five Batch A roles and two Excel Skills reference role-skill pairs; these are overlapping views of the same global relation set, not counts to sum into a new total.

## Questions for the owner

1. For each project, are the learning outcomes, skills, level, hours, and expanded role targets acceptable enrichment, or is the canonical record a different project?
2. Should each of the five named CareerRoles remain independently supported with its production ID? Their distinct domains are present in seed declarations, but current production descriptions are not in the manifest.
3. For the two Excel Skills, is the intended policy one canonical concept with two retained production aliases, two distinct concepts, or another explicit treatment? What rule should govern existing ID/FK preservation?
4. What were the intended meanings of `cloud`, `apis`, `networking`, `security`, `data anlaysis`, `dsa`, `oops`, `vibe coding`, `ml basics`, and `sckit learn`?
5. Are `arithmetic` and `reasoning` aptitude-only concepts or should a documented policy relate them to the canonical Skill catalog?
6. What source records explain `fdsfds`, and is the composite-looking `python data anlaysis dsa oop` a label or a bundle?

## Validation and blockers

- Batch A has 25 unique decision IDs, all present in the authoritative Phase 5E register once.
- All 25 decision statuses remain `PENDING_OWNER_REVIEW`; all rationale fields remain blank.
- All recommendations in this brief use allowed values for their entity types. No new enum or unsupported action was introduced.
- The 1,133-decision workbook remains unchanged and validated; original Phase 5D/5E/5E.1 manifests remain unchanged.
- Phase 5E, Phase 5E.1, and Phase 5E.2 validators passed in this review context. No database connection or write occurred.

Remaining blockers include owner decisions for all batches, unresolved evidence/identity conflicts, target branch identity and backup/recovery prerequisites, and a separately reviewed migration/import plan. **Phase 5F is still blocked.** Batch A is ready for manual owner approval with the uncertainties above visible; this brief does not approve anything for the owner.

## Evidence files reviewed

- `docs/PHASE5E2_BATCH_A_EVIDENCE_COMPLETION.md`
- `prisma/data/reconciliation/owner-review/batch-a-high-impact-decisions.csv`
- `prisma/data/reconciliation/phase5d-projects.json`
- `prisma/data/reconciliation/phase5d-project-recommendations.json`
- `prisma/data/reconciliation/phase5d-roles.json`
- `prisma/data/reconciliation/phase5d-skills.json`
- `prisma/data/reconciliation/phase5d-role-skill-relationships.json`
- `prisma/data/reconciliation/phase5e-project-decisions.json`
- `prisma/data/reconciliation/phase5e-role-decisions.json`
- `prisma/data/reconciliation/phase5e-skill-decisions.json`
- `prisma/data/reconciliation/phase5e-owner-decision-register.json`
- `prisma/data/reconciliation/phase5e1-project-evidence.json`
- `prisma/data/reconciliation/phase5e1-excel-skill-analysis.json`
- `scripts/build-phase5e-owner-review.mjs`, `scripts/validate-phase5e-owner-review.mjs`
- `prisma/seed.mjs`, `prisma/data/projects/projects.json`, `prisma/data/projects/project-learning-guides.v1.json`, `prisma/data/skills/skills.json`
