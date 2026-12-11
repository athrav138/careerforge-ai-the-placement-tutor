# Phase 5E project-skill relationship reconciliation

All **39** production Project–Skill join pairs appear individually in [`phase5e-project-skill-decisions.json`](../prisma/data/reconciliation/phase5e-project-skill-decisions.json). The 10 Project manifest rows expose the original production project and skill IDs; their per-project join counts sum to 39. Phase 5D also verified that requiredSkills arrays exactly matched the join table. There are 39 unique pairs, zero duplicate/grouped rows, and zero orphan endpoints.

| Classification | Rows | Rule |
| --- | ---: | --- |
| `EXACT_CANONICAL_MATCH` | 0 | Requires exact mappings for both Project and Skill |
| `POSSIBLE_CANONICAL_MATCH` | 0 | Requires a probable Project mapping and an exact Skill mapping |
| `PRODUCTION_ONLY` | 6 | The linked production Skill has no canonical candidate |
| `UNRESOLVED` | 33 | At least one endpoint lacks sufficient approved evidence |
| **Total** | **39** | Every original pair has one row |

There are no exact or possible pairs because none of the production Project mappings is exact, and none of the linked Skills qualifies as an exact match under the Phase 5D classification. A probable Project mapping does not convert its links into approved canonical links. Keep all 39 relationships on their original production IDs until the owner approves endpoint identities.
