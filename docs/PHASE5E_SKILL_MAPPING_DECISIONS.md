# Phase 5E Skill mapping decisions

The complete 222-row register is [`phase5e-skill-decisions.json`](../prisma/data/reconciliation/phase5e-skill-decisions.json). It includes production/canonical names and categories, evidence, relationship counts, possible duplicate-key conflicts, suggested action, and pending owner fields.

| Phase 5D classification | Rows | Suggested owner handling |
| --- | ---: | --- |
| Exact name and category | 177 | Review for APPROVE_MAPPING; not automatic |
| Exact name, category review required | 29 | DEFER_REVIEW |
| Possible alias/key match | 1 | DEFER_REVIEW |
| Production-only | 15 | KEEP_PRODUCTION_SKILL unless owner decides otherwise |
| Ambiguous | 0 | — |

**Duplicate proposed canonical key:** two production rows point to `excel`: ID `cmuh4b9ye0002oe0wid11ubr9` named `excel` (possible match) and ID `seed-skill-4172da3f-c5b2-48f7-adf1-2dc4c195c968` named `Microsoft Excel` (exact match). The decision builder marks both `DEFER_REVIEW`; neither should be mapped automatically until the owner selects an explicit one-to-one/alias policy.

The 15 production-only values include misspellings, abbreviations, broad terms, tools, and one apparent junk value. The row-level file retains the observed values and relationship counts; it does not correct, merge, or delete them. All 222 production skill IDs and relationship references must remain intact.
