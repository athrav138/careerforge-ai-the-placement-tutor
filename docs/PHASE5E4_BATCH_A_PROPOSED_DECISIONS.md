# Phase 5E.4 — Batch A proposed decision draft

**Prepared:** 2026-12-10  
**Status:** AI-prepared proposals; NOT owner-approved decisions  
**Purpose:** Provide a complete, evidence-based proposal for the owner's review. This document does not replace or alter the authoritative owner-decision worksheet.

## Important approval boundary

The source worksheet states that the project owner alone chooses decisions. Accordingly, the values below are **proposals for explicit owner review**, not owner decisions. Do not copy them into the authoritative owner-decision fields or treat them as approval until the owner confirms them.

All proposed values use the exact supported enum `DEFER_REVIEW`. This is the conservative choice where the supplied evidence does not establish identity, intended scope, or a safe disposition. It also avoids treating a recommendation as authorization. No database effect is implied.

## Proposed decisions

### Group A — Projects

| Decision ID | Proposed value | Proposed rationale |
|---|---|---|
| `P5E-PROJECT-project-data-analyst-sales-dashboard` | `DEFER_REVIEW` | The matching normalized description hash supports legacy-fixture provenance, not canonical project identity. The legacy and canonical records differ in difficulty, estimated hours, skill set, and stated outcomes, with only 25% skill overlap. Obtain owner review of learning outcomes and scope before accepting or rejecting the proposed mapping. Preserve the production Project ID, all five recommendation references and their original foreign keys/statuses/timestamps, and all four Project-Skill links. |
| `P5E-PROJECT-project-data-engineer-etl-pipeline` | `DEFER_REVIEW` | The matching normalized description hash supports legacy-fixture provenance, not canonical project identity. Although both records concern ETL and have 60% skill overlap, they differ in difficulty, estimated hours, technology coverage, and the canonical project's warehouse and scheduling outcomes. Owner review is needed to determine whether these differences are acceptable enrichment or a different learning experience. Preserve the production Project ID, both recommendation references and their original foreign keys/statuses/timestamps, and all four Project-Skill links. |
| `P5E-PROJECT-project-data-scientist-churn-model` | `DEFER_REVIEW` | The matching normalized description hash supports legacy-fixture provenance, not canonical project identity. The 80% skill overlap and similar topic are useful evidence, but the records differ in difficulty, estimated hours, and stated outcomes. Owner review is needed before concluding they represent the same learning experience. Preserve the production Project ID, all three recommendation references and their original foreign keys/statuses/timestamps, and all five Project-Skill links. |

### Group B — Production-only CareerRoles

| Decision ID | Proposed value | Proposed rationale |
|---|---|---|
| `P5E-ROLE-seed-business-intelligence-analyst` | `DEFER_REVIEW` | The role is classified as production-only and has no established canonical target. The six-skill BI bundle supports a distinct role concept, but the extracted production description is unavailable and owner confirmation of intended support is still needed. Do not map it to BI Developer or Business Analyst based on title similarity. Preserve the production CareerRole ID and all six role-skill links. |
| `P5E-ROLE-seed-cloud-security-engineer` | `DEFER_REVIEW` | The role is classified as production-only and has no established canonical target. Its Cybersecurity domain and five-skill cloud-security bundle support a distinct role concept, but the extracted production description is unavailable and owner confirmation is needed. Do not map it to Cloud Engineer or Cybersecurity Analyst based on broad similarity. Preserve the production CareerRole ID, all five role-skill links, one CareerAnalysis reference, and two resume-target references. |
| `P5E-ROLE-seed-fintech-engineer` | `DEFER_REVIEW` | The role is classified as production-only and has no established canonical target. Its FinTech domain and five-skill bundle, including payment gateways and information security, suggest a distinct specialization. Owner confirmation of intended scope is needed before retaining it as a supported independent role. Preserve the production CareerRole ID and all five role-skill links. |
| `P5E-ROLE-seed-game-developer` | `DEFER_REVIEW` | The role is classified as production-only and has no established canonical target. Its Game Development domain and C#, C++, Unity, algorithms, and test-automation skill bundle support a distinct role concept, but owner confirmation of intended scope is still needed. Preserve the production CareerRole ID and all five role-skill links. |
| `P5E-ROLE-seed-robotics-software-engineer` | `DEFER_REVIEW` | The role is classified as production-only and has no established canonical target. Its Embedded and Robotics domain and six-skill bundle suggest a distinct specialization. Owner confirmation is needed before retaining it as a supported independent role. Do not map it to Embedded Systems Engineer or IoT Engineer based on adjacent subject matter. Preserve the production CareerRole ID and all six role-skill links. |

### Group C — Conflicting Excel Skill records

**Joint treatment:** Both records receive the same proposed value. The current decision model does not express aliasing, merging, or a many-production-IDs-to-one-canonical-identity rule. These proposals do not authorize either operation.

| Decision ID | Proposed value | Proposed rationale |
|---|---|---|
| `P5E-SKILL-cmuh4b9ye0002oe0wid11ubr9` | `DEFER_REVIEW` | This CAREER-category record has a low-confidence proposed alias/key match to canonical `excel`, with one Data Analyst role-skill link. A second production Skill record proposes the same canonical key but has a different category and stronger exact-name/category evidence. The decision model cannot represent the required joint alias/duplicate-identity policy. Defer together with the second Excel record. Preserve this production Skill ID and its one role-skill link. |
| `P5E-SKILL-seed-skill-4172da3f-c5b2-48f7-adf1-2dc4c195c968` | `DEFER_REVIEW` | This DATA_ANALYTICS-category record exactly matches the canonical Microsoft Excel name/category and has six role-skill links, but another production Skill record also proposes canonical key `excel`. The stronger isolated match does not resolve whether the two production IDs are aliases or distinct concepts, and the decision model has no alias/merge operation. Defer jointly with the first Excel record. Preserve this production Skill ID and all six role-skill links. |

### Group D — Remaining fifteen Skills

| Decision ID | Proposed value | Proposed rationale |
|---|---|---|
| `P5E-SKILL-cmuh37vd90003basocg5ehkmw` | `DEFER_REVIEW` | The label appears composite, combining Python, data analysis, DSA, and OOP-like terms, with no established canonical target. Source intent is unclear. Do not split, rename, or delete it based on the label alone. Preserve the production Skill ID. |
| `P5E-SKILL-cmuh4bs8c000goe0wbife4425` | `DEFER_REVIEW` | `cloud` is too broad to identify one canonical concept among Cloud Computing, Cloud Security, and provider-specific skills. Five existing role/project links make an unsupported mapping consequential. Confirm intended meaning and category before mapping. Preserve the production Skill ID and all five links. |
| `P5E-SKILL-cmuh4c1m9000moe0wtk7dmhoc` | `DEFER_REVIEW` | `apis` is broad and the evidence does not identify which API-specific concept is intended. Existing role, project, and professional-evidence references must not be reassigned without that clarification. Preserve the production Skill ID and all three references. |
| `P5E-SKILL-cmuh4cj9i000yoe0w4dowf5qp` | `DEFER_REVIEW` | `networking` could refer to Networking Fundamentals, Computer Networks, Network Administration, or Network Security. The current evidence does not establish the intended scope. Preserve the production Skill ID and all four role/project links. |
| `P5E-SKILL-cmuh4cvw50016oe0whqq52eyl` | `DEFER_REVIEW` | `security` is broad and could refer to Information Security or a narrower API, network, application, or cloud security concept. Confirm intended scope before mapping. Preserve the production Skill ID and both existing links. |
| `P5E-SKILL-cmuh5473i0037nikgge55pexn` | `DEFER_REVIEW` | `data anlaysis` is misspelled and broad. Exploratory Data Analysis is only a possible narrower neighbor, not an established identity. Confirm source meaning and spelling; do not silently correct the value. Preserve the production Skill ID and both existing references. |
| `P5E-SKILL-cmuh5483c003anikgbv0jxstw` | `DEFER_REVIEW` | `dsa` is ambiguous because Data Structures and Algorithms are separate canonical skills and no combined DSA key is documented. Confirm whether the source denotes a course concept or multiple skills. Do not split automatically. Preserve the production Skill ID and both existing references. |
| `P5E-SKILL-cmuh54934003dnikgwl2gm6fc` | `DEFER_REVIEW` | `oops` may be a typo for OOP, but the source does not establish that interpretation and `oops` is not a listed alias. Confirm the source value before any correction. Preserve the production Skill ID and both existing references. |
| `P5E-SKILL-cmuh549yt003gnikgml8x48x2` | `DEFER_REVIEW` | `vibe coding` has no exact canonical key or alias in the supplied catalog. Whether it belongs in the Skill taxonomy is an owner taxonomy decision. Preserve the production Skill ID and both existing references pending that decision. |
| `P5E-SKILL-cmuh54c54003mnikgyxoluejg` | `DEFER_REVIEW` | `ml basics` is a plausible neighbor of Machine Learning Fundamentals, but it is not an established exact match and the production category differs from the canonical AI_ML category. Confirm intended level and category before mapping. Preserve the production Skill ID and both existing references. |
| `P5E-SKILL-cmuh54fwt003ynikgsab5bejk` | `DEFER_REVIEW` | Seaborn has no entry or alias in the current canonical Skill catalog. The owner must decide whether to retain this production-only concept or authorize a separate catalog-addition task. Do not invent a mapping. Preserve the production Skill ID and both existing references. |
| `P5E-SKILL-cmuh54h7a0041nikgrujyz8z5` | `DEFER_REVIEW` | `sckit learn` resembles Scikit-learn, but it is not the exact listed alias `scikit learn`, and its production category differs from the canonical DATA_SCIENCE category. Confirm source meaning and category; do not auto-correct. Preserve the production Skill ID and both existing references. |
| `P5E-SKILL-cmuiiu91400172cxncp0lb7l2` | `DEFER_REVIEW` | `arithmetic` appears in the seed's aptitude-skill map but has no established identity in the canonical Skill catalog. Its question links and professional-evidence references require preservation while the owner confirms whether aptitude taxonomy is separate or explicitly related to canonical skills. Preserve the production Skill ID, all four question links, and both evidence references. |
| `P5E-SKILL-cmuiiucoo001a2cxnkq9ovqzd` | `DEFER_REVIEW` | `reasoning` appears in the seed's aptitude-skill map but has no established identity in the canonical Skill catalog. Confirm taxonomy handling before mapping. Preserve the production Skill ID, all five question links, and its professional-evidence reference. |
| `P5E-SKILL-cmuyfro8b0003v2o1mubs6rp2` | `DEFER_REVIEW` | `fdsfds` is not recognizable as a canonical Skill or alias, but two professional-evidence references exist and their semantics are not included in the supplied evidence package. Obtain authorized source-context review before deciding disposition. Do not delete or rename from the label alone. Preserve the production Skill ID and both references. |

## Aggregate proposal

| Group | Count | Proposed `DEFER_REVIEW` |
|---|---:|---:|
| Projects | 3 | 3 |
| Production-only CareerRoles | 5 | 5 |
| Conflicting Excel Skills | 2 | 2 |
| Remaining Skills | 15 | 15 |
| **Total** | **25** | **25** |

## Conditions before owner approval

1. The owner must explicitly accept, change, or leave each proposed value undecided.
2. The owner must supply or approve the rationale for every final decision.
3. The two Excel records must be considered together. No merge, alias, or duplicate resolution is authorized by this draft.
4. All original production IDs and relationships must remain preserved. In particular, preserve Project recommendation foreign keys/statuses/timestamps, Project-Skill links, CareerRole IDs and role-skill links, Skill IDs, and all downstream references.
5. A `DEFER_REVIEW` label records deferral intent only. It does not implement a database effect, define a follow-up owner or due date, or authorize a migration.
6. No production connection, database write, migration, seed operation, or Phase 5F work is authorized by this document.

## Status

- Proposed decisions prepared: **25**
- Owner-approved decisions: **0**
- Owner rationales approved: **0**
- Phase 5E.5: **Awaiting explicit owner review and approval**
- Phase 5F: **BLOCKED**

**Owner confirmation:**  
I have reviewed the proposed values and rationales and explicitly approve the entries I choose to transfer into the authoritative owner-decision worksheet.

Owner name/signature: ____________________  
Date: ____________________
