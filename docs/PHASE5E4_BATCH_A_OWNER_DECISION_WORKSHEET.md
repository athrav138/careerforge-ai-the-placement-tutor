# Phase 5E.4 — Batch A owner decision worksheet

**Prepared:** 2026-12-10

**Status:** Owner-approved Batch A decisions recorded: 25 `DEFER_REVIEW` entries with individual rationales. No production action is authorized.

## Instructions and safeguards

The project owner alone chooses decisions. In a direct owner instruction in this session, the owner explicitly approved `DEFER_REVIEW` for all 25 Batch A entries and approved the accompanying individual rationales. Those values and rationales are recorded below. The proposed-decision document still labels itself an unapproved draft; this update relies on the later explicit owner instruction, not on the draft status or any assistant recommendation. `UNDECIDED` is a worksheet placeholder, not a supported final decision value.

The 25 recorded decision IDs, entity types, and `DEFER_REVIEW` values were checked against `prisma/data/reconciliation/phase5e-{project,role,skill}-decisions.json`; each rationale was transferred from the owner-approved proposal table. Confirm that no source ID or relationship is discarded or detached. The current builder/validator does not enforce rationale requirements. Recording these choices in this worksheet does not authorize a database write or migration.

The reconciliation code defines allowed labels and initial pending fields. It does not implement database effects or a state transition for any of these choices. Effects described below are the intended meaning of the owner's label in a future plan, not an operation performed by current code.

## Group A — Three Project mappings

### Supported choices and consequences (applies to each Project below)

| Choice | Intended consequence if the owner selects it | Current implementation effect |
| --- | --- | --- |
| `APPROVE_MAPPING` | Owner accepts the proposed canonical identity for future reconciliation planning. The mapping and any ID/FK handling still require a separately reviewed plan. | Records an owner label only; no mapping is applied. |
| `REJECT_MAPPING` | Owner rejects this proposed canonical identity. It does not itself specify a replacement identity or final disposition. | Records an owner label only; source row and relationships are unchanged. |
| `KEEP_LEGACY` | Owner wants this Project retained as a legacy identity without this proposed mapping. Preserve its original ID and references. | Records retention intent only; no data operation runs. |
| `DEFER_REVIEW` | Owner postpones the decision until additional review or evidence. | Records a deferral label only; no data operation runs. |

### A1. Sales Performance Dashboard

- **Decision ID:** `P5E-PROJECT-project-data-analyst-sales-dashboard`
- **Entity / production ID:** PROJECT / `project-data-analyst-sales-dashboard`
- **Proposed canonical identity:** `sales-dashboard` — Sales Analytics Dashboard.
- **Evidence summary:** Legacy seed description hash matches the retrieved production description after normalization. Same broad sales-dashboard topic and Data Analyst primary role; 25% skill overlap. Legacy: MEDIUM, 18 hours, Python/SQL/Statistics/Power BI. Canonical: BEGINNER, 25 hours, Excel/SQL/Data Visualization/Dashboard Development; outcomes are Sales KPIs, interactive charts, and trend analysis. Five recommendations and four Project-Skill links.
- **Recommended action:** `DEFER_REVIEW`; provenance does not establish canonical identity, and scope/skills/level differ.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_LEGACY`, `DEFER_REVIEW` (see the consequences above).
- **Preservation requirement:** Keep this Project ID, all 5 recommendations with their original foreign keys/statuses/timestamps, and all 4 Project-Skill links.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** The matching normalized description hash supports legacy-fixture provenance, not canonical project identity. The legacy and canonical records differ in difficulty, estimated hours, skill set, and stated outcomes, with only 25% skill overlap. Obtain owner review of learning outcomes and scope before accepting or rejecting the proposed mapping. Preserve the production Project ID, all five recommendation references and their original foreign keys/statuses/timestamps, and all four Project-Skill links.
- **Evidence:** `phase5e1-project-evidence.json#/records/0`; `phase5e-project-decisions.json` matching Decision ID; legacy definition in `prisma/seed.mjs`.

### A2. Incremental ETL Pipeline

- **Decision ID:** `P5E-PROJECT-project-data-engineer-etl-pipeline`
- **Entity / production ID:** PROJECT / `project-data-engineer-etl-pipeline`
- **Proposed canonical identity:** `etl-pipeline` — ETL Data Pipeline.
- **Evidence summary:** Legacy seed description hash matches the retrieved production description after normalization. Both address ETL with Data Engineer as primary role; 60% skill overlap. Legacy: HARD, 26 hours, Python/SQL/ETL/PostgreSQL (Docker technology). Canonical: INTERMEDIATE, 40 hours, Python/ETL/Pandas/PostgreSQL/Airflow; outcomes include a working pipeline, warehouse, and automated scheduling. Two recommendations and four Project-Skill links.
- **Recommended action:** `DEFER_REVIEW`; decide whether warehouse/scheduling scope and difficulty/hour changes are acceptable enrichment.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_LEGACY`, `DEFER_REVIEW` (see the consequences above).
- **Preservation requirement:** Keep this Project ID, both recommendations with original foreign keys/statuses/timestamps, and all 4 Project-Skill links.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** The matching normalized description hash supports legacy-fixture provenance, not canonical project identity. Although both records concern ETL and have 60% skill overlap, they differ in difficulty, estimated hours, technology coverage, and the canonical project's warehouse and scheduling outcomes. Owner review is needed to determine whether these differences are acceptable enrichment or a different learning experience. Preserve the production Project ID, both recommendation references and their original foreign keys/statuses/timestamps, and all four Project-Skill links.
- **Evidence:** `phase5e1-project-evidence.json#/records/1`; `phase5e-project-decisions.json` matching Decision ID; legacy definition in `prisma/seed.mjs`.

### A3. Customer Churn Prediction

- **Decision ID:** `P5E-PROJECT-project-data-scientist-churn-model`
- **Entity / production ID:** PROJECT / `project-data-scientist-churn-model`
- **Proposed canonical identity:** `customer-churn-analysis` — Customer Churn Analysis.
- **Evidence summary:** Legacy seed description hash matches the retrieved production description after normalization. Topic and Data Scientist primary role align; this candidate has the strongest skill overlap at 80%. Legacy: HARD, 28 hours, Python/Statistics/Machine Learning/Pandas/Scikit-learn. Canonical: INTERMEDIATE, 40 hours, Python/Pandas/Scikit-learn/Statistics/Data Visualization; canonical outcomes add business recommendations. Three recommendations and five Project-Skill links.
- **Recommended action:** `DEFER_REVIEW`; high overlap does not settle whether the outcome and difficulty changes represent the same learning experience.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_LEGACY`, `DEFER_REVIEW` (see the consequences above).
- **Preservation requirement:** Keep this Project ID, all 3 recommendations with their original foreign keys/statuses/timestamps, and all 5 Project-Skill links.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** The matching normalized description hash supports legacy-fixture provenance, not canonical project identity. The 80% skill overlap and similar topic are useful evidence, but the records differ in difficulty, estimated hours, and stated outcomes. Owner review is needed before concluding they represent the same learning experience. Preserve the production Project ID, all three recommendation references and their original foreign keys/statuses/timestamps, and all five Project-Skill links.
- **Evidence:** `phase5e1-project-evidence.json#/records/2`; `phase5e-project-decisions.json` matching Decision ID; legacy definition in `prisma/seed.mjs`.

## Group B — Five production-only CareerRoles

### Supported choices and consequences (applies to each CareerRole below)

| Choice | Intended consequence if the owner selects it | Current implementation effect |
| --- | --- | --- |
| `APPROVE_MAPPING` | Owner accepts the proposed canonical identity for future planning. These five records currently have no proposed canonical identity, so this choice has no target unless further evidence supplies one. | Records an owner label only; no mapping is applied. |
| `REJECT_MAPPING` | Owner rejects a proposed mapping. It does not specify a replacement or disposition. | Records an owner label only; no data operation runs. |
| `KEEP_PRODUCTION_ROLE` | Owner wants the independent production CareerRole retained with its ID and links. | Records retention intent only; no data operation runs. |
| `DEFER_REVIEW` | Owner postpones the decision. | Records a deferral label only; no data operation runs. |

### B1. Business Intelligence Analyst

- **Decision ID:** `P5E-ROLE-seed-business-intelligence-analyst`
- **Entity / production ID:** CAREER_ROLE / `seed-business-intelligence-analyst`
- **Proposed canonical identity:** None; classified production-only.
- **Evidence summary:** Seed declares Data and Analytics domain and a six-skill BI bundle: SQL, Power BI, Data Modeling, Microsoft Excel, Tableau, Data Visualization. Reconciliation found no exact title/alias candidate; production description is unavailable in the extracted role manifest.
- **Recommended action:** `KEEP_PRODUCTION_ROLE` after owner confirms the role is intended to remain supported. Do not map to BI Developer or Business Analyst from title similarity alone.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_ROLE`, `DEFER_REVIEW` (see consequences above).
- **Preservation requirement:** Preserve role ID and all 6 role-skill links.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** The role is classified as production-only and has no established canonical target. The six-skill BI bundle supports a distinct role concept, but the extracted production description is unavailable and owner confirmation of intended support is still needed. Do not map it to BI Developer or Business Analyst based on title similarity. Preserve the production CareerRole ID and all six role-skill links.
- **Evidence:** `phase5e-role-decisions.json#/records/17`; corresponding Phase 5D role; `prisma/seed.mjs`.

### B2. Cloud Security Engineer

- **Decision ID:** `P5E-ROLE-seed-cloud-security-engineer`
- **Entity / production ID:** CAREER_ROLE / `seed-cloud-security-engineer`
- **Proposed canonical identity:** None; classified production-only.
- **Evidence summary:** Seed declares Cybersecurity domain and a five-skill bundle: Information Security, Cloud Security, Networking Fundamentals, Linux, and Identity and Access Management. No exact title/alias candidate; production description unavailable.
- **Recommended action:** `KEEP_PRODUCTION_ROLE` after scope confirmation; a general Cloud Engineer or Cybersecurity Analyst label does not establish equivalence.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_ROLE`, `DEFER_REVIEW` (see consequences above).
- **Preservation requirement:** Preserve role ID, 5 role-skill links, 1 CareerAnalysis reference, and 2 resume-target references.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** The role is classified as production-only and has no established canonical target. Its Cybersecurity domain and five-skill cloud-security bundle support a distinct role concept, but the extracted production description is unavailable and owner confirmation is needed. Do not map it to Cloud Engineer or Cybersecurity Analyst based on broad similarity. Preserve the production CareerRole ID, all five role-skill links, one CareerAnalysis reference, and two resume-target references.
- **Evidence:** `phase5e-role-decisions.json#/records/21`; corresponding Phase 5D role; `prisma/seed.mjs`.

### B3. FinTech Engineer

- **Decision ID:** `P5E-ROLE-seed-fintech-engineer`
- **Entity / production ID:** CAREER_ROLE / `seed-fintech-engineer`
- **Proposed canonical identity:** None; classified production-only.
- **Evidence summary:** Seed declares FinTech domain and a five-skill bundle: Java, REST API Development, SQL, Information Security, and Payment Gateways. No exact title/alias candidate; production description unavailable.
- **Recommended action:** `KEEP_PRODUCTION_ROLE` after owner confirms intended scope; a generic backend title is not evidence of equivalence.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_ROLE`, `DEFER_REVIEW` (see consequences above).
- **Preservation requirement:** Preserve role ID and all 5 role-skill links.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** The role is classified as production-only and has no established canonical target. Its FinTech domain and five-skill bundle, including payment gateways and information security, suggest a distinct specialization. Owner confirmation of intended scope is needed before retaining it as a supported independent role. Preserve the production CareerRole ID and all five role-skill links.
- **Evidence:** `phase5e-role-decisions.json#/records/36`; corresponding Phase 5D role; `prisma/seed.mjs`.

### B4. Game Developer

- **Decision ID:** `P5E-ROLE-seed-game-developer`
- **Entity / production ID:** CAREER_ROLE / `seed-game-developer`
- **Proposed canonical identity:** None; classified production-only.
- **Evidence summary:** Seed declares Game Development domain and a five-skill bundle: C#, C++, Unity, Algorithms, and Test Automation. No exact title/alias candidate; production description unavailable.
- **Recommended action:** `KEEP_PRODUCTION_ROLE` after owner confirms intended scope.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_ROLE`, `DEFER_REVIEW` (see consequences above).
- **Preservation requirement:** Preserve role ID and all 5 role-skill links.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** The role is classified as production-only and has no established canonical target. Its Game Development domain and C#, C++, Unity, algorithms, and test-automation skill bundle support a distinct role concept, but owner confirmation of intended scope is still needed. Preserve the production CareerRole ID and all five role-skill links.
- **Evidence:** `phase5e-role-decisions.json#/records/40`; corresponding Phase 5D role; `prisma/seed.mjs`.

### B5. Robotics Software Engineer

- **Decision ID:** `P5E-ROLE-seed-robotics-software-engineer`
- **Entity / production ID:** CAREER_ROLE / `seed-robotics-software-engineer`
- **Proposed canonical identity:** None; classified production-only.
- **Evidence summary:** Seed declares Embedded and Robotics domain and a six-skill bundle: Python, C++, Robotics, Embedded Systems, Computer Vision, and Linux. No exact title/alias candidate; production description unavailable.
- **Recommended action:** `KEEP_PRODUCTION_ROLE` after owner confirms intended scope; Embedded Systems Engineer or IoT Engineer is not established as equivalent.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_ROLE`, `DEFER_REVIEW` (see consequences above).
- **Preservation requirement:** Preserve role ID and all 6 role-skill links.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** The role is classified as production-only and has no established canonical target. Its Embedded and Robotics domain and six-skill bundle suggest a distinct specialization. Owner confirmation is needed before retaining it as a supported independent role. Do not map it to Embedded Systems Engineer or IoT Engineer based on adjacent subject matter. Preserve the production CareerRole ID and all six role-skill links.
- **Evidence:** `phase5e-role-decisions.json#/records/61`; corresponding Phase 5D role; `prisma/seed.mjs`.

## Group C — Two conflicting Excel Skill records

### Supported choices and consequences (applies to each Excel Skill below)

| Choice | Intended consequence if the owner selects it | Current implementation effect |
| --- | --- | --- |
| `APPROVE_MAPPING` | Owner accepts the proposed `excel` identity for future planning. The decision model does not specify whether two production IDs can both map to one canonical Skill or how their IDs/foreign keys would be retained. | Records an owner label only; no mapping or merge is applied. |
| `REJECT_MAPPING` | Owner rejects this row's proposed canonical mapping. It does not itself decide whether this row is retained separately or how the collision is resolved. | Records an owner label only; no data operation runs. |
| `KEEP_PRODUCTION_SKILL` | Owner wants this production Skill retained independently with its ID and references. | Records retention intent only; no data operation runs. |
| `DEFER_REVIEW` | Owner postpones both conflicting identity decisions until an identity/alias policy and any missing evidence are resolved. | Records a deferral label only; no data operation runs. |

**Joint trade-off:** The first row is a low-confidence alias/key match with a CAREER category and one Data Analyst link. The second is an exact name/category match with six role links. Both propose the same canonical key. The current model has no explicit alias/duplicate-identity choice or rule for many production IDs mapping to one canonical Skill. Do not decide one row independently of the other.

### C1. `excel`

- **Decision ID:** `P5E-SKILL-cmuh4b9ye0002oe0wid11ubr9`
- **Entity / production ID:** SKILL / `cmuh4b9ye0002oe0wid11ubr9`; category CAREER.
- **Proposed canonical identity:** `excel` — Microsoft Excel (canonical category DATA_ANALYTICS); alias/key match only.
- **Evidence summary:** One role-skill link to Data Analyst; no other counted links. The other production ID proposes the same canonical key.
- **Recommended action:** `DEFER_REVIEW` jointly with C2.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, `DEFER_REVIEW` (see consequences above).
- **Preservation requirement:** Preserve this Skill ID and its one role-skill link.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** This CAREER-category record has a low-confidence proposed alias/key match to canonical `excel`, with one Data Analyst role-skill link. A second production Skill record proposes the same canonical key but has a different category and stronger exact-name/category evidence. The decision model cannot represent the required joint alias/duplicate-identity policy. Defer together with the second Excel record. Preserve this production Skill ID and its one role-skill link.
- **Evidence:** `phase5e1-excel-skill-analysis.json#/records/0`; `phase5e-skill-decisions.json#/records/3`.

### C2. `Microsoft Excel`

- **Decision ID:** `P5E-SKILL-seed-skill-4172da3f-c5b2-48f7-adf1-2dc4c195c968`
- **Entity / production ID:** SKILL / `seed-skill-4172da3f-c5b2-48f7-adf1-2dc4c195c968`; category DATA_ANALYTICS.
- **Proposed canonical identity:** `excel` — Microsoft Excel; exact name/category match.
- **Evidence summary:** Six role-skill links; exact canonical name/category match. Still shares the key with C1, whose category and use differ.
- **Recommended action:** `DEFER_REVIEW` jointly with C1 despite the stronger isolated match.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, `DEFER_REVIEW` (see consequences above).
- **Preservation requirement:** Preserve this Skill ID and all 6 role-skill links.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** This DATA_ANALYTICS-category record exactly matches the canonical Microsoft Excel name/category and has six role-skill links, but another production Skill record also proposes canonical key `excel`. The stronger isolated match does not resolve whether the two production IDs are aliases or distinct concepts, and the decision model has no alias/merge operation. Defer jointly with the first Excel record. Preserve this production Skill ID and all six role-skill links.
- **Evidence:** `phase5e1-excel-skill-analysis.json#/records/1`; `phase5e-skill-decisions.json#/records/87`.

## Group D — Remaining fifteen Skill decisions

### Supported choices and consequences (applies to each Skill below)

| Choice | Intended consequence if the owner selects it | Current implementation effect |
| --- | --- | --- |
| `APPROVE_MAPPING` | Owner accepts the proposed canonical identity for future planning. For production-only entries without a proposed key, there is no target to approve; additional evidence would be needed first. | Records an owner label only; no mapping is applied. |
| `REJECT_MAPPING` | Owner rejects a proposed candidate. It does not specify a replacement or disposition for an unmapped row. | Records an owner label only; no data operation runs. |
| `KEEP_PRODUCTION_SKILL` | Owner wants the production Skill retained with its original ID and relationships. | Records retention intent only; no data operation runs. |
| `DEFER_REVIEW` | Owner postpones the decision until meaning, category, taxonomy, or source evidence is clarified. | Records a deferral label only; no data operation runs. |

### D1. `python data anlaysis dsa oop` — composite-looking value

- **Decision ID / production ID:** `P5E-SKILL-cmuh37vd90003basocg5ehkmw` / `cmuh37vd90003basocg5ehkmw`; GENERAL.
- **Proposed identity:** None; production-only.
- **Evidence summary:** Label appears to combine Python, data analysis, DSA, and OOP-like terms. No exact canonical name/key; no recorded relationship counts.
- **Recommended action:** `DEFER_REVIEW`; find source intent; do not split or delete.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, `DEFER_REVIEW` (see Group D consequences).
- **Preservation impact:** Keep the production Skill ID even though counted links are zero.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** The label appears composite, combining Python, data analysis, DSA, and OOP-like terms, with no established canonical target. Source intent is unclear. Do not split, rename, or delete it based on the label alone. Preserve the production Skill ID.
- **Evidence:** `phase5e-skill-decisions.json#/records/0`; Phase 5D Skill manifest; canonical `skills.json`.

### D2. `cloud` — broad term

- **Decision ID / production ID:** `P5E-SKILL-cmuh4bs8c000goe0wbife4425` / `cmuh4bs8c000goe0wbife4425`; CAREER.
- **Proposed identity:** None. Catalog neighbors include Cloud Computing, Cloud Security, and provider-specific skills; no unambiguous target.
- **Evidence summary:** No exact match; 3 role links and 2 project links.
- **Recommended action:** `DEFER_REVIEW`; confirm concept and category before mapping.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, `DEFER_REVIEW` (see Group D consequences).
- **Preservation impact:** Keep Skill ID and all 5 links.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** `cloud` is too broad to identify one canonical concept among Cloud Computing, Cloud Security, and provider-specific skills. Five existing role/project links make an unsupported mapping consequential. Confirm intended meaning and category before mapping. Preserve the production Skill ID and all five links.
- **Evidence:** `phase5e-skill-decisions.json#/records/12`; `prisma/data/skills/skills.json`.

### D3. `apis` — broad term

- **Decision ID / production ID:** `P5E-SKILL-cmuh4c1m9000moe0wtk7dmhoc` / same; CAREER.
- **Proposed identity:** None. Catalog has several API-specific concepts; none is established as the intended scope.
- **Evidence summary:** No exact match; 1 role link, 1 project link, and 1 professional-evidence reference.
- **Recommended action:** `DEFER_REVIEW`; confirm intended API skill.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, `DEFER_REVIEW` (see Group D consequences).
- **Preservation impact:** Preserve Skill ID and all 3 references.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** `apis` is broad and the evidence does not identify which API-specific concept is intended. Existing role, project, and professional-evidence references must not be reassigned without that clarification. Preserve the production Skill ID and all three references.
- **Evidence:** `phase5e-skill-decisions.json#/records/16`; `prisma/data/skills/skills.json`.

### D4. `networking` — broad term

- **Decision ID / production ID:** `P5E-SKILL-cmuh4cj9i000yoe0w4dowf5qp` / same; CAREER.
- **Proposed identity:** None. Catalog neighbors include Networking Fundamentals, Computer Networks, Network Administration, and Network Security.
- **Evidence summary:** No exact match; 2 role links and 2 project links.
- **Recommended action:** `DEFER_REVIEW`; require intended scope.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, `DEFER_REVIEW` (see Group D consequences).
- **Preservation impact:** Preserve Skill ID and all 4 links.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** `networking` could refer to Networking Fundamentals, Computer Networks, Network Administration, or Network Security. The current evidence does not establish the intended scope. Preserve the production Skill ID and all four role/project links.
- **Evidence:** `phase5e-skill-decisions.json#/records/21`; `prisma/data/skills/skills.json`.

### D5. `security` — broad term

- **Decision ID / production ID:** `P5E-SKILL-cmuh4cvw50016oe0whqq52eyl` / same; CAREER.
- **Proposed identity:** None. Catalog includes Information Security and narrower API, network, application, and cloud security concepts.
- **Evidence summary:** No exact match; 1 role link and 1 project link.
- **Recommended action:** `DEFER_REVIEW`; require intended scope.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, `DEFER_REVIEW` (see Group D consequences).
- **Preservation impact:** Preserve Skill ID and both links.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** `security` is broad and could refer to Information Security or a narrower API, network, application, or cloud security concept. Confirm intended scope before mapping. Preserve the production Skill ID and both existing links.
- **Evidence:** `phase5e-skill-decisions.json#/records/24`; `prisma/data/skills/skills.json`.

### D6. `data anlaysis` — misspelled and broad

- **Decision ID / production ID:** `P5E-SKILL-cmuh5473i0037nikgge55pexn` / same; GENERAL.
- **Proposed identity:** None. Exploratory Data Analysis is a possible narrower catalog neighbor, not an established match.
- **Evidence summary:** No exact match; 1 StudentSkill and 1 professional-evidence reference.
- **Recommended action:** `DEFER_REVIEW`; verify source spelling and meaning.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, `DEFER_REVIEW` (see Group D consequences).
- **Preservation impact:** Preserve Skill ID and both references; do not silently correct spelling.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** `data anlaysis` is misspelled and broad. Exploratory Data Analysis is only a possible narrower neighbor, not an established identity. Confirm source meaning and spelling; do not silently correct the value. Preserve the production Skill ID and both existing references.
- **Evidence:** `phase5e-skill-decisions.json#/records/25`; `prisma/data/skills/skills.json`.

### D7. `dsa` — abbreviation

- **Decision ID / production ID:** `P5E-SKILL-cmuh5483c003anikgbv0jxstw` / same; GENERAL.
- **Proposed identity:** None. Data Structures and Algorithms are separate canonical skills; no combined DSA key is documented.
- **Evidence summary:** No exact match; 1 StudentSkill and 1 professional-evidence reference.
- **Recommended action:** `DEFER_REVIEW`; confirm whether the value denotes one course concept or multiple skills; do not split automatically.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, `DEFER_REVIEW` (see Group D consequences).
- **Preservation impact:** Preserve Skill ID and both references.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** `dsa` is ambiguous because Data Structures and Algorithms are separate canonical skills and no combined DSA key is documented. Confirm whether the source denotes a course concept or multiple skills. Do not split automatically. Preserve the production Skill ID and both existing references.
- **Evidence:** `phase5e-skill-decisions.json#/records/26`; `prisma/data/skills/skills.json`.

### D8. `oops` — possible typo

- **Decision ID / production ID:** `P5E-SKILL-cmuh54934003dnikgwl2gm6fc` / same; GENERAL.
- **Proposed identity:** None. Object-Oriented Programming (`oop`) is a possible neighbor, but `oops` is not a listed alias.
- **Evidence summary:** No exact match; 1 StudentSkill and 1 professional-evidence reference.
- **Recommended action:** `DEFER_REVIEW`; confirm source value; do not rewrite as OOP.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, `DEFER_REVIEW` (see Group D consequences).
- **Preservation impact:** Preserve Skill ID and both references.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** `oops` may be a typo for OOP, but the source does not establish that interpretation and `oops` is not a listed alias. Confirm the source value before any correction. Preserve the production Skill ID and both existing references.
- **Evidence:** `phase5e-skill-decisions.json#/records/27`; `prisma/data/skills/skills.json`.

### D9. `vibe coding` — taxonomy judgment

- **Decision ID / production ID:** `P5E-SKILL-cmuh549yt003gnikgml8x48x2` / same; GENERAL.
- **Proposed identity:** None; no exact canonical key or alias found.
- **Evidence summary:** 1 StudentSkill and 1 professional-evidence reference.
- **Recommended action:** `DEFER_REVIEW`; owner must decide whether this concept belongs in the Skill taxonomy.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, `DEFER_REVIEW` (see Group D consequences).
- **Preservation impact:** Preserve Skill ID and both references.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** `vibe coding` has no exact canonical key or alias in the supplied catalog. Whether it belongs in the Skill taxonomy is an owner taxonomy decision. Preserve the production Skill ID and both existing references pending that decision.
- **Evidence:** `phase5e-skill-decisions.json#/records/28`; `prisma/data/skills/skills.json`.

### D10. `ml basics` — plausible catalog neighbor

- **Decision ID / production ID:** `P5E-SKILL-cmuh54c54003mnikgyxoluejg` / same; GENERAL.
- **Proposed identity:** None. Machine Learning Fundamentals (`ml-fundamentals`) is a plausible neighbor, not an exact match.
- **Evidence summary:** 1 StudentSkill and 1 professional-evidence reference; production category differs from the canonical AI_ML category.
- **Recommended action:** `DEFER_REVIEW`; confirm intended level and category.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, `DEFER_REVIEW` (see Group D consequences).
- **Preservation impact:** Preserve Skill ID and both references.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** `ml basics` is a plausible neighbor of Machine Learning Fundamentals, but it is not an established exact match and the production category differs from the canonical AI_ML category. Confirm intended level and category before mapping. Preserve the production Skill ID and both existing references.
- **Evidence:** `phase5e-skill-decisions.json#/records/30`; `prisma/data/skills/skills.json`.

### D11. `seaborn` — canonical catalog gap

- **Decision ID / production ID:** `P5E-SKILL-cmuh54fwt003ynikgsab5bejk` / same; GENERAL.
- **Proposed identity:** None; no Seaborn entry or alias in the current canonical catalog.
- **Evidence summary:** 1 StudentSkill and 1 professional-evidence reference.
- **Recommended action:** `DEFER_REVIEW`; decide whether to retain the production-only concept or handle a catalog addition in a separately authorized task.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, `DEFER_REVIEW` (see Group D consequences).
- **Preservation impact:** Preserve Skill ID and both references.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** Seaborn has no entry or alias in the current canonical Skill catalog. The owner must decide whether to retain this production-only concept or authorize a separate catalog-addition task. Do not invent a mapping. Preserve the production Skill ID and both existing references.
- **Evidence:** `phase5e-skill-decisions.json#/records/32`; `prisma/data/skills/skills.json`.

### D12. `sckit learn` — likely but unverified spelling correction

- **Decision ID / production ID:** `P5E-SKILL-cmuh54h7a0041nikgrujyz8z5` / same; GENERAL.
- **Proposed identity:** None. Canonical Scikit-learn has alias `scikit learn`; production value is `sckit learn` and is not an exact alias.
- **Evidence summary:** 1 StudentSkill and 1 professional-evidence reference; production category differs from canonical DATA_SCIENCE.
- **Recommended action:** `DEFER_REVIEW`; confirm source meaning and category; do not auto-correct.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, `DEFER_REVIEW` (see Group D consequences).
- **Preservation impact:** Preserve Skill ID and both references.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** `sckit learn` resembles Scikit-learn, but it is not the exact listed alias `scikit learn`, and its production category differs from the canonical DATA_SCIENCE category. Confirm source meaning and category; do not auto-correct. Preserve the production Skill ID and both existing references.
- **Evidence:** `phase5e-skill-decisions.json#/records/33`; `prisma/data/skills/skills.json`.

### D13. `arithmetic` — aptitude concept

- **Decision ID / production ID:** `P5E-SKILL-cmuiiu91400172cxncp0lb7l2` / same; CAREER.
- **Proposed identity:** None in the canonical Skill catalog. The seed separately declares this name in its aptitude-skill map.
- **Evidence summary:** 4 question links and 2 professional-evidence references.
- **Recommended action:** `DEFER_REVIEW`; confirm whether aptitude taxonomy remains separate or has an explicit relation to canonical skills.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, `DEFER_REVIEW` (see Group D consequences).
- **Preservation impact:** Preserve Skill ID, all question links, and both evidence references.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** `arithmetic` appears in the seed's aptitude-skill map but has no established identity in the canonical Skill catalog. Its question links and professional-evidence references require preservation while the owner confirms whether aptitude taxonomy is separate or explicitly related to canonical skills. Preserve the production Skill ID, all four question links, and both evidence references.
- **Evidence:** `phase5e-skill-decisions.json#/records/34`; aptitude map in `prisma/seed.mjs`.

### D14. `reasoning` — aptitude concept

- **Decision ID / production ID:** `P5E-SKILL-cmuiiucoo001a2cxnkq9ovqzd` / same; CAREER.
- **Proposed identity:** None in the canonical Skill catalog. The seed separately declares this name in its aptitude-skill map.
- **Evidence summary:** 5 question links and 1 professional-evidence reference.
- **Recommended action:** `DEFER_REVIEW`; confirm taxonomy handling.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, `DEFER_REVIEW` (see Group D consequences).
- **Preservation impact:** Preserve Skill ID, all question links, and its evidence reference.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** `reasoning` appears in the seed's aptitude-skill map but has no established identity in the canonical Skill catalog. Confirm taxonomy handling before mapping. Preserve the production Skill ID, all five question links, and its professional-evidence reference.
- **Evidence:** `phase5e-skill-decisions.json#/records/36`; aptitude map in `prisma/seed.mjs`.

### D15. `fdsfds` — potentially invalid input

- **Decision ID / production ID:** `P5E-SKILL-cmuyfro8b0003v2o1mubs6rp2` / same; PROFESSIONAL.
- **Proposed identity:** None; no recognizable canonical entry or alias.
- **Evidence summary:** 2 professional-evidence references exist, but their semantics are not included in this package.
- **Recommended action:** `DEFER_REVIEW`; ask for authorized source-context review. Do not delete or rename from the label alone.
- **Exact supported choices:** `APPROVE_MAPPING`, `REJECT_MAPPING`, `KEEP_PRODUCTION_SKILL`, `DEFER_REVIEW` (see Group D consequences).
- **Preservation impact:** Preserve Skill ID and both evidence references.
- **Owner decision:** `DEFER_REVIEW`
- **Owner rationale:** `fdsfds` is not recognizable as a canonical Skill or alias, but two professional-evidence references exist and their semantics are not included in the supplied evidence package. Obtain authorized source-context review before deciding disposition. Do not delete or rename from the label alone. Preserve the production Skill ID and both references.
- **Evidence:** `phase5e-skill-decisions.json#/records/42`; corresponding Phase 5D Skill row.

## Decision-model limitations

1. The decision model has no `ALIAS`, `MERGE`, `SPLIT`, `QUARANTINE`, or `INVALID_SOURCE` value. It cannot fully express a pair of production Skills that share one canonical identity while both IDs and all foreign keys remain in place. Do not invent values or change the schema in this phase.
2. `REJECT_MAPPING` does not say whether to keep the production row, select another candidate, or defer. When rejection would otherwise leave disposition unclear, the owner must document the intended follow-up in the rationale; the current model does not enforce this.
3. Rationale-required rules and decision lifecycle/status transitions are not implemented by the validator. This worksheet asks for a rationale for every final choice as an audit safeguard, but it has not changed enforcement.
4. `DEFER_REVIEW` is an allowed label, but the package does not define a follow-up owner, due date, or automatic state transition.

## Group trade-offs and preservation rules

- **Projects:** defer identity choices until scope/outcomes and level differences are accepted or further evidence is obtained. Preserve all 10 production Project IDs and every Project-Skill edge; preserve the 25 recommendations, original Project FKs, statuses, and timestamps (23 `RECOMMENDED`, 2 `COMPLETED`).
- **CareerRoles:** retain independent roles where the owner confirms intended scope. Preserve all 74 production CareerRole IDs and all 787 role-skill pairs; never force a nearby canonical title.
- **Excel:** defer both choices together. Preserve both Skill IDs and all seven corresponding role-skill associations. The exact canonical name/category match on one row does not settle whether both rows are aliases or distinct concepts.
- **Other Skills:** preserve all 222 production Skill IDs and all relationships, including project-skill links (39 total), question, student, professional-evidence, and other downstream references. Do not fix typos, split composite text, or delete an invalid-looking value from its label alone.

## Validation checklist

- Batch A decisions: **25**, represented once each by the original Decision ID.
- Owner decisions in this worksheet: **25 `DEFER_REVIEW` entries**; no undecided Batch A entry.
- Owner rationales: **25 present**, transferred from the owner-approved proposal table.
- Overall Phase 5E decisions: **1,133 remain `PENDING_OWNER_REVIEW`**.
- Historical Phase 5D/5E/5E.1 manifests: unchanged.
- Production database connection: none; migrations/writes: none.
- Phase 5F: not started; remains blocked.

The owner-approved Batch A decisions are recorded in this worksheet. The original Phase 5E register and Phase 5E.2 CSV workbook remain unchanged and pending, as required by the instruction not to alter historical manifests. This worksheet records review decisions only; it does not apply them to production.

## Source files inspected

- `docs/PHASE5E3_BATCH_A_OWNER_DECISION_BRIEF.md`
- `docs/PHASE5E2_BATCH_A_EVIDENCE_COMPLETION.md`
- `prisma/data/reconciliation/owner-review/batch-a-high-impact-decisions.csv`
- `prisma/data/reconciliation/phase5e-project-decisions.json`
- `prisma/data/reconciliation/phase5e-role-decisions.json`
- `prisma/data/reconciliation/phase5e-skill-decisions.json`
- `prisma/data/reconciliation/phase5e-owner-decision-register.json`
- `prisma/data/reconciliation/phase5e1-project-evidence.json`
- `prisma/data/reconciliation/phase5e1-excel-skill-analysis.json`
- `scripts/build-phase5e-owner-review.mjs`
- `scripts/validate-phase5e-owner-review.mjs`
- `prisma/seed.mjs`, `prisma/data/skills/skills.json`
