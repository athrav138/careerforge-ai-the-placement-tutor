# Phase 5E.1 Excel Skill identity analysis

**Result: `INSUFFICIENT_EVIDENCE`. Preserve both production IDs and defer mapping.** No merge, alias, or catalog change was made.

| Production Skill ID | Name / category | Proposed canonical | Role-skill rows | Distinct role use |
| --- | --- | --- | ---: | --- |
| `cmuh4b9ye0002oe0wid11ubr9` | `excel` / `CAREER` | `excel` / Microsoft Excel (`DATA_ANALYTICS`) | 1 | Data Analyst |
| `seed-skill-4172da3f-c5b2-48f7-adf1-2dc4c195c968` | Microsoft Excel / `DATA_ANALYTICS` | `excel` / Microsoft Excel (`DATA_ANALYTICS`) | 6 | BI Developer, Business Analyst, Business Intelligence Analyst, Data Visualization Specialist, Product Analyst, Statistical Analyst |

The first production ID’s category differs from canonical, while its name is a possible normalized key/alias match. The second has the exact canonical name and category. Canonical `excel` has aliases `ms excel`, `advanced excel`, and `spreadsheet`.

Evidence supporting a shared concept: both rows propose canonical key `excel`, the names differ only by the display form `excel` versus `Microsoft Excel`, and both connect to role requirements. Evidence complicating that conclusion: their categories differ; their role sets and counts differ; IDs have different formats and creation dates; and Phase 5D counted zero project, StudentSkill, SkillGap, Question, GitHub, LinkedIn, or professional-evidence links for both, but did not retrieve descriptions or historical meaning. The relationship pattern could reflect a duplicate, a deliberate special category, or separate modeling history; the available catalog evidence cannot decide that.

Git history contains the canonical `excel` / `Microsoft Excel` entry (including commit `14b542d`). Searching the canonical skill source and seed for the legacy production ID found no matching occurrence. The history confirms canonical source provenance, but it cannot establish why the legacy production row was created or whether it is safe to merge.

The authoritative rows, exact IDs, role IDs/titles, and missing-field list are in [`phase5e1-excel-skill-analysis.json`](../prisma/data/reconciliation/phase5e1-excel-skill-analysis.json).

### Narrow future read-only evidence request

If the owner cannot decide from current evidence, inspect only the two `Skill` rows’ `id`, `name`, `category`, `description`, `aliases`, and `parentSkillId`. For just those IDs, retrieve aggregate counts and non-student endpoint IDs from `_CareerRoleRequiredSkills` (`A`, `B`), `_ProjectRequiredSkills` (`A`, `B`), `CareerRole.requiredSkills`, and `Project.requiredSkills`. For `StudentSkill`, `SkillGap`, `Question`, `GitHubSkillEvidence`, `LinkedInSkill`, and `ProfessionalEvidence`, return only per-Skill aggregate counts—no profile IDs, names, answers, resumes, question text, provider tokens, or relationship payloads. Phase 5E.1 does not execute this request.
