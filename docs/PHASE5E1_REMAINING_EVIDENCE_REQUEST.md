# Phase 5E.1 remaining evidence request

Phase 5E.1 reviewed repository evidence only and made **zero production connections**.

## Project candidates

All three production description hashes match their legacy seed descriptions, so no additional live description query is currently needed. If an independent review later finds a hash mismatch, request the following columns from `Project` filtered to exactly:

- `project-data-analyst-sales-dashboard`
- `project-data-engineer-etl-pipeline`
- `project-data-scientist-churn-model`

Fields: `id`, `title`, `description`, `difficulty`, `domain`, `technologies`, `requiredSkills`, `estimatedDuration`, and `careerRoleId`. Expected result: exactly 3 rows. Reason: verify production text/attributes against the seed and canonical scope comparison. Privacy: these are catalog fields; exclude recommendations, profile references, repositories, user-generated summaries, and all student tables.

## Excel Skill identity

The specific production Skill IDs are `cmuh4b9ye0002oe0wid11ubr9` and `seed-skill-4172da3f-c5b2-48f7-adf1-2dc4c195c968` (see JSON as authority). Request:

| Table | Fields/aggregation | Filter | Expected rows |
| --- | --- | --- | ---: |
| `Skill` | `id`, `name`, `category`, `description`, `aliases`, `parentSkillId` | two IDs above | 2 |
| `_CareerRoleRequiredSkills` | `A` (CareerRole ID), `B` (Skill ID) | `B` in two IDs | 7 pairs, if unchanged |
| `_ProjectRequiredSkills` | `A` (Project ID), `B` (Skill ID) | `B` in two IDs | 0 pairs, if unchanged |
| `CareerRole` | `id`, `title`, `requiredSkills` (select only for the seven referenced CareerRole IDs) | exact A IDs from role join | at most 7 rows |
| `Project` | `id`, `requiredSkills` (only if project join returns a pair) | exact A IDs from project join | expected 0 |
| `StudentSkill`, `SkillGap`, `Question`, `GitHubSkillEvidence`, `LinkedInSkill`, `ProfessionalEvidence` | aggregate `COUNT(*)` by `skillId` only; do not return row IDs or content | two IDs above | at most 12 grouped counts |

Purpose: confirm the exact skill semantics and relationship footprint without retrieving student-level identities or content. For every student-related table, return only aggregate counts grouped by the two Skill IDs. Do not select `studentProfileId`, `profileId`, answer/question content, resumes, provider credentials, metadata payloads, or repository payloads.

## Required execution controls if separately authorized later

Use the existing approved endpoint/database/role identity guard, verify the endpoint and branch metadata, begin `BEGIN TRANSACTION READ ONLY`, verify `transaction_read_only=on`, run only the listed SELECTs, and roll back. Stop if identity differs. This is a proposed query specification; it was not executed in Phase 5E.1 and does not authorize a production connection.
